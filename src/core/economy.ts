import { findCategory, findCuisine, findUnit } from './catalog';
import type { Rng } from './rng';
import { marketOf, shopCostRatio } from './market';
import type { Market } from './market';
import { MANAGER_ROLE } from './roles';
import { monthlySalaries, priceFactor, shopContext, upgradeValue } from './shop';
import { driftRating, ratingPull, reviewParts, START_RATING, tenantRating } from './reviews';
import { buildCostFor } from './sizing';
import { SIM_MINUTES_PER_MONTH, TICKS_PER_SECOND } from './time';
import type { Catalog, CategoryId, GameState, Ledger, UnitState } from './types';

/**
 * Money model (docs/02-economy.md §3, §5). Shoppers arrive at a footfall rate and pick a shop by attractiveness;
 * each simulated shopper stands for `balance.groupSize` real customers. An owned shop sells to as many of them as
 * its conversion, price, staff and capacity allow; a leased shop only attracts shoppers (its tenant pays rent).
 * Rent, wages and upkeep settle at the end of each game-month.
 */

/** Everything the money model needs to know about one shop, derived from its state. */
export interface ShopEco {
  unitId: string;
  floorId: string;
  owned: boolean;
  /** Relative chance a shopper picks this shop. */
  weight: number;
  /** Share of a visiting group that buys (after price demand), 0..1. */
  buyShare: number;
  /** Profit before wages per customer who buys: what they pay minus the goods' cost. */
  ticket: number;
  /** What a buying customer pays, and what the goods cost (fixed per customer, so a higher price widens the margin). */
  grossPerCustomer: number;
  cogsPerCustomer: number;
  /** Customer rating now (owned shops earn theirs; a tenant's is fixed). */
  rating: number;
  /** Customers per second the shop can serve (capacity, service speed, staffing). 0 = closed. */
  capPerSecond: number;
  heads: number;
  capacity: number;
  mult: number;
}

export interface EconomySnapshot {
  shops: ShopEco[];
  totalWeight: number;
  /** Shoppers entering the mall per minute. */
  footfallPerMin: number;
}

export function emptyLedger(month: number): Ledger {
  return { month, sales: 0, cogs: 0, rent: 0, salaries: 0, maintenance: 0, visits: 0, buyers: 0, turnedAway: 0 };
}

function staffTotals(unit: UnitState): { heads: number; avgSkill: number } {
  let heads = 0;
  let skill = 0;
  for (const [role, s] of Object.entries(unit.staff)) {
    if (role === MANAGER_ROLE) continue; // the manager works the books, not the floor
    heads += s.count;
    skill += s.count * s.level;
  }
  return { heads, avgSkill: heads > 0 ? skill / heads : 1 };
}

/** Work out how one shop earns, from its state and upgrades. Undefined for units that hold no shop. */
export function shopEco(catalog: Catalog, unit: UnitState, market?: Market): ShopEco | undefined {
  if ((unit.status !== 'owned' && unit.status !== 'leased') || !unit.category) return undefined;
  const found = findUnit(catalog, unit.id);
  const cat = findCategory(catalog, unit.category);
  const ctx = shopContext(catalog, unit);
  if (!found || !cat || !ctx) return undefined;
  const b = catalog.balance;
  const shop = catalog.shops[unit.category];
  const owned = unit.status === 'owned';
  const { heads, avgSkill } = staffTotals(unit);

  // Upgrade effects by kind: seconds-based upgrades speed service up, "%" upgrades (ambience, window…) draw crowds.
  let speed = 1;
  let appeal = 0;
  let capacity = ctx.capacity;
  for (const up of shop.upgrades) {
    const level = unit.upgrades[up.id] ?? 0;
    if (up.id === shop.capacityUpgrade) capacity = upgradeValue(up, level, ctx);
    else if (up.unit === 's' && up.mode === 'mul') speed *= up.base / upgradeValue(up, level);
    else if (up.unit === '%' && up.mode === 'add') appeal += upgradeValue(up, level) / 100;
  }
  const unlockedItems = Object.values(unit.items).filter((i) => i.unlocked).length;
  const staffed = heads > 0;
  const crew = Math.min(1, heads / Math.max(1, Math.round(ctx.mult))); // big shops need more people
  const price = priceFactor(unit);
  const cuisine = findCuisine(catalog, unit.cuisine);
  const rating = owned ? (unit.rating ?? START_RATING) : tenantRating(unit.seed);

  let weight = Math.sqrt(ctx.mult) * ratingPull(rating, b);
  if (owned) {
    weight *=
      (cuisine?.appeal ?? 1) * (1 + appeal) * (1 + b.itemAppeal * Math.max(0, unlockedItems - 1)) * (staffed ? 1 : 0.3);
  }
  const basket = cat.avgTicket * (cuisine?.ticketMult ?? 1) * (1 + b.skillTicketBonus * (avgSkill - 1));
  const grossPerCustomer = basket * price;
  // goods cost per customer: the shop's own mix of products at today's ingredient prices (waste included)
  const cogsPerCustomer = basket * (market ? shopCostRatio(catalog, market, unit).now : cat.cogs);
  return {
    unitId: unit.id,
    floorId: found.floor.id,
    owned,
    weight,
    buyShare: Math.min(1, cat.conversion * Math.pow(price, -(cat.elasticity ?? b.priceElasticity))),
    ticket: grossPerCustomer - cogsPerCustomer,
    grossPerCustomer,
    cogsPerCustomer,
    rating,
    capPerSecond: owned && staffed ? (capacity / cat.visitSeconds) * speed * crew * b.serviceRate : 0,
    heads,
    capacity,
    mult: ctx.mult,
  };
}

/** Snapshot of every open shop and the footfall they share. Cheap enough to refresh once a second. */
export function buildEconomy(state: GameState, catalog: Catalog): EconomySnapshot {
  const b = catalog.balance;
  const shops: ShopEco[] = [];
  const market = marketOf(state, catalog);
  for (const unit of Object.values(state.units)) {
    const eco = shopEco(catalog, unit, market);
    if (eco && state.floors[eco.floorId]) shops.push(eco);
  }
  const anchors = shops.filter((s) => {
    const cat = state.units[s.unitId]?.category;
    return cat !== null && cat !== undefined && b.anchors.includes(cat);
  }).length;
  const rating = Math.min(Math.max(Math.round(state.rating), 1), b.ratingFootfall.length);
  const footfallPerMin =
    shops.length === 0
      ? 0
      : b.baseFootfall *
        (b.ratingFootfall[rating - 1] ?? 1) *
        (1 + b.anchorBonus * anchors) *
        (1 + b.shopCountBonus * shops.length);
  return { shops, totalWeight: shops.reduce((s, x) => s + x.weight, 0), footfallPerMin };
}

/** Expected profit per minute of one shop (steady state): customers it can serve × profit per customer. */
export function expectedShopPerMin(eco: ShopEco, snap: EconomySnapshot, groupSize: number): number {
  if (!eco.owned || snap.totalWeight <= 0) return 0;
  const visitsPerMin = (snap.footfallPerMin * eco.weight) / snap.totalWeight;
  const demand = visitsPerMin * groupSize * eco.buyShare;
  const served = Math.min(demand, eco.capPerSecond * 60);
  return served * eco.ticket;
}

/** Monthly rent in, wages and upkeep out, for the HUD and for settling the month. */
export function monthlyFixed(
  state: GameState,
  catalog: Catalog,
): { rent: number; salaries: number; maintenance: number } {
  let rent = 0;
  let salaries = 0;
  let maintenance = 0;
  for (const unit of Object.values(state.units)) {
    const found = findUnit(catalog, unit.id);
    const cat = findCategory(catalog, unit.category);
    if (!found || !cat) continue;
    if (unit.status === 'leased' && unit.lease) rent += unit.lease.rent;
    if (unit.status === 'owned') {
      salaries += monthlySalaries(catalog.shops[unit.category as CategoryId], unit);
      maintenance += buildCostFor(cat, found.unit.size) * catalog.balance.maintenanceRate;
    }
  }
  return { rent, salaries, maintenance };
}

/** Steady-state income per minute: expected sales profit plus rent minus wages and upkeep (a month = 5 simulation minutes). */
export function incomePerMinute(state: GameState, catalog: Catalog, snap: EconomySnapshot): number {
  let sales = 0;
  for (const s of snap.shops) sales += expectedShopPerMin(s, snap, catalog.balance.groupSize);
  const fixed = monthlyFixed(state, catalog);
  return sales + (fixed.rent - fixed.salaries - fixed.maintenance) / SIM_MINUTES_PER_MONTH;
}

// ------------------------------------------------------------------ runtime

/** Number of events in a Poisson process with mean `lambda` (Knuth; lambda is small per tick). */
export function poisson(rng: Rng, lambda: number): number {
  if (lambda <= 0) return 0;
  const limit = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng.next();
  } while (p > limit && k < 50);
  return k - 1;
}

export interface VisitInfo {
  unitId: string;
  floorId: string;
  /** Owned shop (pays you per sale) or a tenant's shop (only pays rent). */
  owned: boolean;
  /** Profit credited to the owner by this visit (0 for leased shops, closed shops or no purchase). */
  amount: number;
}

/** Per-shop service capacity left (customers). Runtime only; not saved. */
export type Tokens = Record<string, number>;

/**
 * One simulation tick of shopping: arrivals pick shops, owned shops sell what their capacity allows.
 * Credits cash and the ledger, and returns the visits so the renderer can walk shoppers to the doors.
 */
export function shopTick(
  state: GameState,
  catalog: Catalog,
  snap: EconomySnapshot,
  tokens: Tokens,
  rng: Rng,
  service: Record<string, number> = {},
): VisitInfo[] {
  const visits: VisitInfo[] = [];
  const { groupSize } = catalog.balance;
  for (const s of snap.shops) {
    const max = s.capPerSecond > 0 ? Math.max(groupSize, s.capPerSecond * 3) : 0; // a closed shop serves no one
    tokens[s.unitId] = Math.min(max, (tokens[s.unitId] ?? max) + s.capPerSecond / TICKS_PER_SECOND);
  }
  if (snap.totalWeight <= 0) return visits;

  const arrivals = poisson(rng, snap.footfallPerMin / (60 * TICKS_PER_SECOND));
  for (let i = 0; i < arrivals; i++) {
    let pick = rng.next() * snap.totalWeight;
    let shop = snap.shops[snap.shops.length - 1] as ShopEco;
    for (const s of snap.shops) {
      pick -= s.weight;
      if (pick <= 0) {
        shop = s;
        break;
      }
    }
    let amount = 0;
    if (shop.owned) {
      const wanted = groupSize * shop.buyShare;
      const served = Math.min(wanted, tokens[shop.unitId] ?? 0);
      tokens[shop.unitId] = (tokens[shop.unitId] ?? 0) - served;
      state.ledger.visits += 1;
      if (served > 0) state.ledger.buyers += served;
      state.ledger.turnedAway += wanted - served;
      // how well the shop coped with this crowd feeds its next reviews (queues and turned-away customers hurt)
      const sample = wanted > 0 ? served / wanted : 1;
      service[shop.unitId] = (service[shop.unitId] ?? 1) + (sample - (service[shop.unitId] ?? 1)) * 0.2;
      const gross = served * shop.grossPerCustomer;
      amount = gross - served * shop.cogsPerCustomer;
      state.ledger.sales += gross;
      state.ledger.cogs += gross - amount;
      state.cash += amount;
    }
    visits.push({ unitId: shop.unitId, floorId: shop.floorId, owned: shop.owned, amount });
  }
  return visits;
}

/**
 * Once a second: owned shops' ratings drift toward what customers think (price against quality, queues), and the
 * mall's star rating follows the average of all shop ratings. `service` is each shop's recent share of customers served.
 */
export function updateRatings(state: GameState, catalog: Catalog, service: Record<string, number>): void {
  let sum = 0;
  let n = 0;
  for (const unit of Object.values(state.units)) {
    if (!unit.category) continue;
    if (unit.status === 'owned') {
      const parts = reviewParts(catalog, unit, service[unit.id] ?? 1);
      unit.rating = driftRating(unit.rating ?? START_RATING, parts.target, catalog.balance.ratingDrift);
      sum += unit.rating;
      n++;
    } else if (unit.status === 'leased') {
      sum += tenantRating(unit.seed);
      n++;
    }
  }
  if (n > 0) state.rating = Math.min(5, Math.max(1, Math.round(sum / n)));
}

/** End of a game-month: collect rent, pay wages and upkeep, archive the month's ledger and start a new one. */
export function settleMonth(state: GameState, catalog: Catalog): Ledger {
  const fixed = monthlyFixed(state, catalog);
  const l = state.ledger;
  l.rent = fixed.rent;
  l.salaries = fixed.salaries;
  l.maintenance = fixed.maintenance;
  state.cash += fixed.rent - fixed.salaries - fixed.maintenance;
  state.lastReport = { ...l };
  state.ledger = emptyLedger(l.month + 1);
  return state.lastReport;
}
