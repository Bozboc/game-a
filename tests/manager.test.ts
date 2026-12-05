import { describe, expect, it } from 'vitest';
import { adjustPrice, hireStaff } from '../src/core/commands';
import { buildEconomy, shopEco } from '../src/core/economy';
import { managerValue, planPrices, reviewPrices } from '../src/core/manager';
import { itemMargins, marketOf } from '../src/core/market';
import { reviewParts } from '../src/core/reviews';
import { MANAGER_ROLE } from '../src/core/roles';
import { priceFactor } from '../src/core/shop';
import { createInitialState } from '../src/core/state';
import { CATALOG } from '../src/data';

const B = CATALOG.balance;
const SHOP = 'F1-A1'; // the starting café

/** A fresh game whose café has a manager of the given skill, and a rating that matches today's prices. */
function withManager(level = 3, cash = 100000) {
  const s = createInitialState(CATALOG, 7);
  s.cash = cash;
  const unit = s.units[SHOP]!;
  unit.staff[MANAGER_ROLE] = { count: 1, level };
  unit.rating = reviewParts(CATALOG, unit, 1).target; // steady: customers already think what the prices say
  return { s, unit };
}

describe('manager role', () => {
  it('every shop type can hire exactly one manager', () => {
    for (const [id, shop] of Object.entries(CATALOG.shops)) {
      const roles = shop.staff.filter((r) => r.id === MANAGER_ROLE);
      expect(roles, id).toHaveLength(1);
      const m = roles[0]!;
      expect(m.maxCount).toBe(1);
      expect(m.hireCost).toBeGreaterThan(0);
      expect(m.salary).toBeGreaterThan(0);
      expect(shop.staff[0]!.id).not.toBe(MANAGER_ROLE); // a new shop still hires its first real worker, never a manager
    }
  });

  it('can be hired once, and does not count as shop-floor crew', () => {
    const s = createInitialState(CATALOG, 7);
    s.cash = 100000;
    const before = shopEco(CATALOG, s.units[SHOP]!)!;
    expect(hireStaff(s, CATALOG, SHOP, MANAGER_ROLE)).toEqual({ ok: true });
    expect(hireStaff(s, CATALOG, SHOP, MANAGER_ROLE).ok).toBe(false); // one per shop
    const after = shopEco(CATALOG, s.units[SHOP]!)!;
    expect(after.heads).toBe(before.heads);
    expect(after.capPerSecond).toBe(before.capPerSecond);
  });

  it('takes over the prices: the player can no longer change them', () => {
    const { s } = withManager();
    const first = Object.keys(s.units[SHOP]!.items)[0]!;
    const r = adjustPrice(s, CATALOG, SHOP, first, 1);
    expect(r.ok).toBe(false);
  });
});

describe('manager pricing', () => {
  it('earns at least as much as the current prices without letting the rating fall', () => {
    const { s, unit } = withManager(5);
    const snap = buildEconomy(s, CATALOG);
    const plan = planPrices(CATALOG, s, unit, 1, snap)!;
    expect(plan.profitAfter).toBeGreaterThanOrEqual(plan.profitBefore - 1e-6);

    const rating = unit.rating!;
    reviewPrices(s, CATALOG, {});
    expect(reviewParts(CATALOG, unit, 1).target).toBeGreaterThanOrEqual(rating - 1e-3);
  });

  it('finds real headroom when the shop is cheap for its quality', () => {
    const { s, unit } = withManager(5);
    for (const it of Object.values(unit.items)) it.mult = B.priceMin; // far too cheap
    unit.rating = reviewParts(CATALOG, unit, 1).target;
    const changes = reviewPrices(s, CATALOG, {});
    expect(changes).toHaveLength(1);
    expect(changes[0]!.after).toBeGreaterThan(changes[0]!.before);
    expect(changes[0]!.gain).toBeGreaterThan(0);
  });

  it('never sets a product at a loss, even when ingredients spike', () => {
    const { s, unit } = withManager(3);
    const market = marketOf(s, CATALOG);
    for (const id of Object.keys(market.mult)) market.mult[id] = 2.4; // a severe shortage
    for (const it of Object.values(unit.items)) it.mult = B.priceMin;
    reviewPrices(s, CATALOG, {});
    for (const m of itemMargins(CATALOG, s, unit)) expect(m.status, m.item.id).not.toBe('loss');
  });

  it('a better manager prices closer to the limit and earns more', () => {
    const profit = (level: number) => {
      const { s, unit } = withManager(level);
      for (const it of Object.values(unit.items)) it.mult = B.priceMin;
      unit.rating = reviewParts(CATALOG, unit, 1).target;
      const plan = planPrices(CATALOG, s, unit, 1, buildEconomy(s, CATALOG))!;
      return plan.profitAfter;
    };
    expect(profit(5)).toBeGreaterThanOrEqual(profit(1));
  });

  it('is stable: a second review changes nothing', () => {
    const { s } = withManager(4);
    reviewPrices(s, CATALOG, {});
    expect(reviewPrices(s, CATALOG, {})).toEqual([]);
  });

  it('tells the player what a manager would add before he is hired', () => {
    const s = createInitialState(CATALOG, 7);
    const unit = s.units[SHOP]!;
    const value = managerValue(CATALOG, s, unit, 1, buildEconomy(s, CATALOG));
    expect(value.gainLow).toBeGreaterThanOrEqual(0);
    expect(value.gainHigh).toBeGreaterThanOrEqual(value.gainLow);
    expect(value.gainHigh).toBeGreaterThan(0);
    expect(unit.staff[MANAGER_ROLE]).toBeUndefined(); // looking costs nothing and changes nothing
  });

  it('leaves shops without a manager alone', () => {
    const s = createInitialState(CATALOG, 7);
    const snapshot = JSON.stringify(s.units);
    expect(reviewPrices(s, CATALOG, {})).toEqual([]);
    expect(JSON.stringify(s.units)).toBe(snapshot);
    expect(priceFactor(s.units[SHOP]!)).toBe(1);
  });
});
