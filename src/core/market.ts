import { findCategory, findCuisine } from './catalog';
import type { Rng } from './rng';
import { itemsOf } from './shop';
import type { Catalog, GameState, ItemDef, Mix, UnitState } from './types';

/**
 * The supply market. Shops buy ingredients (coffee beans, milk, rice, chips…) and their prices move every week
 * (`balance.marketDays` game-days), not every day: each period a price drifts back toward normal and is hit by a
 * random change, and now and then by a shortage spike. A product's cost is its normal cost (COGS share of its
 * base price) split across its ingredients, each scaled by today's market level. When the cost climbs above what
 * the shop charges, the product sells at a loss and the player gets an alert to raise its price.
 */

export interface Market {
  period: number;
  /** Price level of each ingredient now (1 = normal). */
  mult: Record<string, number>;
  /** Price level in the period before, for the up/down arrows. */
  prev: Record<string, number>;
}

const MIN_LEVEL = 0.55;
const MAX_LEVEL = 2.6;

export function freshMarket(catalog: Catalog): Market {
  const mult: Record<string, number> = {};
  for (const i of catalog.ingredients) mult[i.id] = 1;
  return { period: 0, mult, prev: { ...mult } };
}

/** The market of a game, created on first use (older saves have none). */
export function marketOf(state: GameState, catalog: Catalog): Market {
  if (!state.market) state.market = freshMarket(catalog);
  for (const i of catalog.ingredients) {
    if (state.market.mult[i.id] === undefined) state.market.mult[i.id] = 1;
    if (state.market.prev[i.id] === undefined) state.market.prev[i.id] = state.market.mult[i.id] as number;
  }
  return state.market;
}

/** Standard normal random number (Box–Muller) from the game's seeded generator. */
function normal(rng: Rng): number {
  const u = Math.max(1e-9, rng.next());
  const v = rng.next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export interface PriceMove {
  id: string;
  name: string;
  /** Change since last period as a fraction (+0.18 = 18 % dearer). */
  change: number;
}

/** Re-set every ingredient's price for a new period. Returns the moves, biggest first. */
export function stepMarket(state: GameState, catalog: Catalog, rng: Rng): PriceMove[] {
  const market = marketOf(state, catalog);
  const revert = catalog.balance.marketRevert;
  const moves: PriceMove[] = [];
  for (const ing of catalog.ingredients) {
    const old = market.mult[ing.id] as number;
    let level = Math.exp(Math.log(old) * (1 - revert) + ing.volatility * normal(rng));
    if (rng.next() < catalog.balance.marketShockChance) {
      // shortage (dearer) most of the time, now and then a glut (cheaper)
      level *= rng.next() < 0.8 ? 1 + ing.shock : 1 / (1 + ing.shock * 0.5);
    }
    level = Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, level));
    market.prev[ing.id] = old;
    market.mult[ing.id] = level;
    moves.push({ id: ing.id, name: ing.name, change: level / old - 1 });
  }
  market.period += 1;
  return moves.sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
}

/** The ingredient mix a product is made from: its own, else its cuisine's, else the shop type's. */
export function mixOf(catalog: Catalog, unit: Pick<UnitState, 'category' | 'cuisine'>, item: ItemDef): Mix {
  if (item.mix) return item.mix;
  const cuisine = findCuisine(catalog, unit.cuisine);
  if (cuisine) return cuisine.mix;
  return unit.category ? catalog.shops[unit.category].mix : {};
}

const passCache = new WeakMap<Catalog, Map<string, number>>();

function passThrough(catalog: Catalog, id: string): number {
  let map = passCache.get(catalog);
  if (!map) {
    map = new Map(catalog.ingredients.map((i) => [i.id, i.passThrough ?? 1]));
    passCache.set(catalog, map);
  }
  return map.get(id) ?? 1;
}

/**
 * Today's cost level of a product against normal (1 = normal, 1.3 = 30 % dearer to make). Only part of a raw-price
 * move reaches the product (`passThrough`): a 30 % fall in raw cotton trims a garment's cost by only ~5-7 %.
 */
export function costLevel(catalog: Catalog, market: Market, mix: Mix): number {
  let level = 0;
  for (const [id, share] of Object.entries(mix)) {
    level += share * (1 + passThrough(catalog, id) * ((market.mult[id] ?? 1) - 1));
  }
  return level;
}

/** Share of a product's price that goes on goods at normal prices: its own, else its cuisine's, else the shop type's. */
export function normalCogs(catalog: Catalog, unit: Pick<UnitState, 'category' | 'cuisine'>, item: ItemDef): number {
  if (item.cogs !== undefined) return item.cogs;
  const cuisine = findCuisine(catalog, unit.cuisine);
  if (cuisine) return cuisine.cogs;
  return findCategory(catalog, unit.category)?.cogs ?? 0;
}

/** Cost of one unit of a product at normal ingredient prices (including waste). */
export function normalCost(catalog: Catalog, unit: Pick<UnitState, 'category' | 'cuisine'>, item: ItemDef): number {
  return item.price * normalCogs(catalog, unit, item) * (1 + (item.shrink ?? 0));
}

/** What one unit of a product costs the shop to make today, in the product's price units. */
export function itemCost(catalog: Catalog, state: GameState, unit: UnitState, item: ItemDef): number {
  if (!unit.category) return 0;
  return normalCost(catalog, unit, item) * costLevel(catalog, marketOf(state, catalog), mixOf(catalog, unit, item));
}

export interface ItemMargin {
  item: ItemDef;
  /** Selling price now (base price × the player's multiplier). */
  price: number;
  cost: number;
  /** Profit per sale: negative = loss. */
  profit: number;
  status: 'loss' | 'thin' | 'ok';
}

export function itemMargins(catalog: Catalog, state: GameState, unit: UnitState): ItemMargin[] {
  const out: ItemMargin[] = [];
  for (const item of itemsOf(catalog, unit)) {
    const st = unit.items[item.id];
    if (!st?.unlocked) continue;
    const price = item.price * st.mult;
    const cost = itemCost(catalog, state, unit, item);
    const profit = price - cost;
    const status = profit < 0 ? 'loss' : profit < price * catalog.balance.thinMargin ? 'thin' : 'ok';
    out.push({ item, price, cost, profit, status });
  }
  return out;
}

/**
 * What a shop spends on goods per unit of base price across everything it sells (today and at normal prices).
 * `now / normal` is how much dearer or cheaper the shop's costs are than usual.
 */
export function shopCostRatio(catalog: Catalog, market: Market, unit: UnitState): { now: number; normal: number } {
  let base = 0;
  let normal = 0;
  let now = 0;
  for (const item of itemsOf(catalog, unit)) {
    if (!unit.items[item.id]?.unlocked) continue;
    const n = normalCost(catalog, unit, item);
    base += item.price;
    normal += n;
    now += n * costLevel(catalog, market, mixOf(catalog, unit, item));
  }
  return base > 0 ? { now: now / base, normal: normal / base } : { now: 0, normal: 0 };
}

/** How much dearer (>1) or cheaper (<1) than normal the shop's goods are today. */
export function shopCostLevel(catalog: Catalog, market: Market, unit: UnitState): number {
  const r = shopCostRatio(catalog, market, unit);
  return r.normal > 0 ? r.now / r.normal : 1;
}

export interface LossAlert {
  unitId: string;
  itemId: string;
  shop: string;
  item: string;
  price: number;
  cost: number;
  /** Positive number: how much is lost on each sale. */
  loss: number;
}

/** Every product of a shop you own that currently sells below its cost. */
export function lossAlerts(catalog: Catalog, state: GameState): LossAlert[] {
  const out: LossAlert[] = [];
  for (const unit of Object.values(state.units)) {
    if (unit.status !== 'owned' || !unit.category) continue;
    for (const m of itemMargins(catalog, state, unit)) {
      if (m.status === 'loss') {
        out.push({
          unitId: unit.id,
          itemId: m.item.id,
          shop: unit.name ?? unit.category,
          item: m.item.name,
          price: m.price,
          cost: m.cost,
          loss: -m.profit,
        });
      }
    }
  }
  return out.sort((a, b) => b.loss / b.cost - a.loss / a.cost);
}
