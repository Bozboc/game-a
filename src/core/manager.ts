import { buildEconomy, expectedShopPerMin, shopEco } from './economy';
import type { EconomySnapshot } from './economy';
import { itemCost, marketOf } from './market';
import { reviewParts, START_RATING } from './reviews';
import { MANAGER_ROLE } from './roles';
import { itemsOf, managerOf, priceFactor, roundPrice } from './shop';
import { SIM_MINUTES_PER_MONTH } from './time';
import type { Catalog, GameState, ItemState, UnitState } from './types';

/**
 * The Manager sets a shop's prices for the best profit that does not cost the shop its rating.
 *
 * For every price level between `priceMin` and `priceMax` (in `managerStep` steps) it asks the money model what the
 * shop would earn per minute (buyers fall as price rises, margin per sale grows) and what customers would then think
 * of it (the rating's target: quality, value for money, service). A level is allowed only if the rating's target stays
 * at or above today's rating, so the stars never fall because of a price he chose. Among the allowed levels he picks
 * the most profitable one. Every product is also kept above cost plus the thin-margin limit, so none sells at a loss.
 * A better manager keeps a smaller safety buffer below the highest allowed price (`managerBuffer`).
 */

export interface PricePlan {
  /** New price multiplier of each unlocked product. */
  mults: Record<string, number>;
  /** Average multiplier before and after. */
  before: number;
  after: number;
  /** Expected sales profit per simulation minute before and after (wages not included). */
  profitBefore: number;
  profitAfter: number;
}

export interface PriceChange {
  unitId: string;
  name: string;
  before: number;
  after: number;
  /** Extra profit per simulation minute the new prices are expected to bring. */
  gain: number;
}

/** The unit with its unlocked products at the given multipliers. */
function withPrices(unit: UnitState, mults: Record<string, number>): UnitState {
  const items: Record<string, ItemState> = { ...unit.items };
  for (const [id, mult] of Object.entries(mults)) items[id] = { unlocked: true, mult };
  return { ...unit, items };
}

/** What the manager would set for a shop he runs, or undefined if the shop has no manager or nothing to sell. */
export function planPrices(
  catalog: Catalog,
  state: GameState,
  unit: UnitState,
  service: number,
  snap: EconomySnapshot,
): PricePlan | undefined {
  const manager = managerOf(unit);
  if (!manager || unit.status !== 'owned' || !unit.category) return undefined;
  const b = catalog.balance;
  const market = marketOf(state, catalog);
  const menu = itemsOf(catalog, unit).filter((i) => unit.items[i.id]?.unlocked);
  if (menu.length === 0) return undefined;

  // the lowest multiplier at which each product still earns more than the thin-margin limit
  const floors: Record<string, number> = {};
  for (const item of menu) {
    const need = itemCost(catalog, state, unit, item) / (item.price * (1 - b.thinMargin));
    floors[item.id] = Math.ceil(need * 100) / 100;
  }
  const clamp = (x: number): number => Math.min(b.priceMax, Math.max(b.priceMin, x));
  const pricesAt = (level: number): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const item of menu) out[item.id] = roundPrice(clamp(Math.max(level, floors[item.id] ?? 0)));
    return out;
  };
  const profitOf = (u: UnitState): number => {
    const eco = shopEco(catalog, u, market);
    return eco ? expectedShopPerMin(eco, snap, b.groupSize) : 0;
  };

  const steps = Math.max(1, Math.round((b.priceMax - b.priceMin) / b.managerStep));
  const candidates: { level: number; mults: Record<string, number>; target: number; profit: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const level = roundPrice(b.priceMin + i * b.managerStep);
    const mults = pricesAt(level);
    const shadow = withPrices(unit, mults);
    candidates.push({ level, mults, target: reviewParts(catalog, shadow, service).target, profit: profitOf(shadow) });
  }

  // the rating must not fall: its target has to stay at today's rating, or at the best any price could reach
  const bestTarget = Math.max(...candidates.map((c) => c.target));
  const required = Math.min(unit.rating ?? START_RATING, bestTarget) - 1e-6;
  let best = candidates[0];
  let bestProfit = -Infinity;
  for (const c of candidates) {
    if (c.target >= required && c.profit > bestProfit + 1e-9) {
      best = c;
      bestProfit = c.profit;
    }
  }
  if (!best) return undefined;

  // a less skilled manager stays a little below the limit
  const skill = Math.max(0, Math.min(1, (manager.level - 1) / Math.max(1, b.staffMaxSkill - 1)));
  const level = clamp(best.level * (1 - b.managerBuffer * (1 - skill)));
  const mults = pricesAt(roundPrice(level));
  return {
    mults,
    before: priceFactor(unit),
    after: priceFactor(withPrices(unit, mults)),
    profitBefore: profitOf(unit),
    profitAfter: profitOf(withPrices(unit, mults)),
  };
}

export interface ManagerValue {
  /** Extra sales profit per game-month at skill 1 and at top skill, against today's prices (can be 0). */
  gainLow: number;
  gainHigh: number;
}

/** What a manager would add to this shop each month, so the player can weigh it against his wage. */
export function managerValue(
  catalog: Catalog,
  state: GameState,
  unit: UnitState,
  service: number,
  snap: EconomySnapshot,
): ManagerValue {
  const at = (level: number): number => {
    const hired: UnitState = { ...unit, staff: { ...unit.staff, [MANAGER_ROLE]: { count: 1, level } } };
    const plan = planPrices(catalog, state, hired, service, snap);
    return plan ? Math.max(0, plan.profitAfter - plan.profitBefore) * SIM_MINUTES_PER_MONTH : 0;
  };
  return { gainLow: at(1), gainHigh: at(catalog.balance.staffMaxSkill) };
}

/**
 * Let every manager (or just the one in `onlyUnit`) set his shop's prices. Mutates the products' multipliers and
 * returns what changed. `service` is each shop's recent share of customers served (the simulation keeps it).
 */
export function reviewPrices(
  state: GameState,
  catalog: Catalog,
  service: Record<string, number>,
  onlyUnit?: string,
): PriceChange[] {
  const managed = Object.values(state.units).filter(
    (u) => u.status === 'owned' && managerOf(u) && (!onlyUnit || u.id === onlyUnit),
  );
  if (managed.length === 0) return [];
  const snap = buildEconomy(state, catalog);
  const changes: PriceChange[] = [];
  for (const unit of managed) {
    const plan = planPrices(catalog, state, unit, service[unit.id] ?? 1, snap);
    if (!plan) continue;
    let changed = false;
    for (const [id, mult] of Object.entries(plan.mults)) {
      const item = unit.items[id];
      if (item && Math.abs(item.mult - mult) > 0.004) {
        item.mult = mult;
        changed = true;
      }
    }
    if (changed) {
      changes.push({
        unitId: unit.id,
        name: unit.name ?? unit.category ?? unit.id,
        before: plan.before,
        after: plan.after,
        gain: plan.profitAfter - plan.profitBefore,
      });
    }
  }
  return changes;
}
