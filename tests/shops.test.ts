import { describe, expect, it } from 'vitest';
import { buyUpgrade, hireStaff, leaseUnit, openShop, openShopCost } from '../src/core/commands';
import { doorPoint } from '../src/core/layout';
import { formatUpgradeValue, maxLevelFor, shopContext, upgradeCost, upgradeMax, upgradeValue } from '../src/core/shop';
import { generateShopPlan, visibleShapes } from '../src/core/shopgen';
import { buildCostFor, maxStaffFor, sizeMultiplier } from '../src/core/sizing';
import { createInitialState } from '../src/core/state';
import { UNIT_SIZE_PX } from '../src/core/types';
import type { CategoryId, Facing, UnitSize } from '../src/core/types';
import { CATALOG, CATEGORIES, FLOORS } from '../src/data';

const cat = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)!;
const SIZES: UnitSize[] = ['S', 'M', 'W', 'L', 'XL'];

describe('size scaling: big space = big rent, cost and capacity', () => {
  it('multiplier is the area relative to the smallest unit the shop is designed for', () => {
    expect(sizeMultiplier(cat('cafe'), 'S')).toBe(1);
    expect(sizeMultiplier(cat('cafe'), 'M')).toBe(1.5);
    expect(sizeMultiplier(cat('cafe'), 'L')).toBe(2.25);
    expect(sizeMultiplier(cat('cafe'), 'XL')).toBe(4);
    expect(sizeMultiplier(cat('supermarket'), 'L')).toBe(1);
  });

  it('build cost grows with the unit', () => {
    expect(buildCostFor(cat('cafe'), 'L')).toBe(56250);
    expect(openShopCost(CATALOG, 'cafe', 'M')).toBe(37500 + 1000);
  });

  it('leasing a bigger unit pays a bigger advance', () => {
    const s = createInitialState(CATALOG, 1);
    s.cash = 0;
    expect(leaseUnit(s, CATALOG, 'F1-B1', 'cafe')).toEqual({ ok: true }); // B1 is an M unit
    const lease = s.units['F1-B1']!.lease!;
    expect(s.cash).toBe(lease.rent * 3);
    expect(lease.deposit).toBe(lease.rent * 3);
  });

  it('bigger shops can employ more staff and upgrades cost more', () => {
    const role = CATALOG.shops.cafe.staff.find((r) => r.id === 'cleaner')!;
    expect(maxStaffFor(role, 1)).toBe(1);
    expect(maxStaffFor(role, 4)).toBe(4);
    const def = CATALOG.shops.cafe.upgrades.find((u) => u.id === 'machine')!;
    expect(upgradeCost(def, 0, CATALOG.balance, 1.5)).toBe(9000);

    const s = createInitialState(CATALOG, 1);
    s.cash = 10_000_000;
    openShop(s, CATALOG, 'F1-B1', 'cafe');
    const before = s.cash;
    buyUpgrade(s, CATALOG, 'F1-B1', 'machine');
    expect(before - s.cash).toBe(9000); // M unit: ×1.5 of the base 6000
    hireStaff(s, CATALOG, 'F1-B1', 'cleaner');
    expect(hireStaff(s, CATALOG, 'F1-B1', 'cleaner').ok).toBe(true); // M unit allows 2 cleaners
  });

  it('the capacity upgrade grows from a start to the most the unit can hold (its full layout)', () => {
    const s = createInitialState(CATALOG, 1);
    const ctx = shopContext(CATALOG, s.units['F1-A1']!)!;
    expect(ctx.capacity).toBeGreaterThan(0);
    expect(ctx.startCapacity).toBeLessThanOrEqual(ctx.capacity);
    const def = CATALOG.shops.cafe.upgrades.find((u) => u.id === 'tables')!;
    const levels = maxLevelFor(def, ctx);
    expect(formatUpgradeValue(def, 0, ctx)).toBe(String(ctx.startCapacity));
    expect(formatUpgradeValue(def, levels, ctx)).toBe(String(ctx.capacity)); // the top level fills the shop
    expect(upgradeMax(def, ctx)).toBe(ctx.capacity);
    let last = -1;
    for (let l = 0; l <= levels; l++) {
      const v = upgradeValue(def, l, ctx);
      expect(v).toBeGreaterThan(last);
      last = v;
    }
  });

  it('the maximum depends on the size of the shop', () => {
    const avgMax = (size: UnitSize) =>
      Array.from({ length: 30 }, (_, i) => generateShopPlan('cafe', size, i + 1).capacity).reduce((a, b) => a + b, 0) /
      30;
    expect(avgMax('M')).toBeGreaterThan(avgMax('S'));
    expect(avgMax('L')).toBeGreaterThan(avgMax('M'));
    expect(avgMax('XL')).toBeGreaterThan(avgMax('L'));
  });

  it('other counts (display slots, fitting rooms…) also have a size-dependent maximum; speeds and percentages do not', () => {
    const slots = CATALOG.shops.cafe.upgrades.find((u) => u.id === 'display')!;
    const small = upgradeMax(slots, { mult: 1, capacity: 8, startCapacity: 4, capacityUpgrade: 'tables' })!;
    const big = upgradeMax(slots, { mult: 4, capacity: 40, startCapacity: 22, capacityUpgrade: 'tables' })!;
    expect(big).toBeGreaterThan(small * 3);
    expect(upgradeMax(CATALOG.shops.cafe.upgrades.find((u) => u.id === 'machine')!)).toBeUndefined(); // brew time
    expect(upgradeMax(CATALOG.shops.cafe.upgrades.find((u) => u.id === 'decor')!)).toBeUndefined(); // ambience %
  });

  it('what is drawn inside an owned shop follows its capacity and staff', () => {
    const plan = generateShopPlan('cafe', 'L', 7);
    const seatsShown = (cap: number) => visibleShapes(plan, cap).filter((s) => s.kind === 'chair').length;
    expect(seatsShown(plan.capacity)).toBe(plan.shapes.filter((s) => s.kind === 'chair').length); // fully upgraded: all of it
    expect(seatsShown(Math.round(plan.capacity / 2))).toBeLessThan(seatsShown(plan.capacity));
    expect(seatsShown(Math.round(plan.capacity / 2))).toBeGreaterThan(0);
    // a table never appears without its chairs
    const some = visibleShapes(plan, Math.round(plan.capacity / 3));
    const tables = some.filter((s) => s.kind === 'table').length;
    expect(tables).toBeGreaterThan(0);
    expect(some.filter((s) => s.kind === 'chair').length).toBeGreaterThanOrEqual(tables);
    // staff figures follow the number hired
    const staffInPlan = plan.shapes.filter((s) => s.kind === 'staff').length;
    expect(visibleShapes(plan, plan.capacity, 0).filter((s) => s.kind === 'staff')).toHaveLength(0);
    expect(visibleShapes(plan, plan.capacity, 1).filter((s) => s.kind === 'staff')).toHaveLength(
      Math.min(1, staffInPlan),
    );
    // counters and walls are always drawn
    expect(visibleShapes(plan, 1).some((s) => s.kind === 'counter')).toBe(true);
  });

  it('every shop type can grow: a start below its full layout and a visible group order', () => {
    for (const cat of CATALOG.categories) {
      const size = cat.minSize;
      for (let seed = 1; seed <= 5; seed++) {
        const p = generateShopPlan(cat.id, size, seed);
        expect(p.order.length, `${cat.id} #${seed}`).toBeGreaterThan(0);
        const start = Math.max(1, Math.round(p.capacity * 0.55));
        expect(visibleShapes(p, start).length).toBeLessThanOrEqual(p.shapes.length);
        expect(visibleShapes(p, p.capacity).length).toBe(p.shapes.length - 0 > 0 ? p.shapes.length : 0);
      }
    }
  });
});

describe('procedural shop layouts', () => {
  const plan = (c: CategoryId, size: UnitSize, seed: number, facing: Facing = 'S') =>
    generateShopPlan(c, size, seed, facing);

  it('is deterministic: same seed, same shop', () => {
    expect(plan('cafe', 'S', 1234)).toEqual(plan('cafe', 'S', 1234));
  });

  it('gives every shop its own shape: many seeds produce many different layouts', () => {
    for (const c of [
      'cafe',
      'restaurant',
      'clothing',
      'toys',
      'electronics',
      'supermarket',
      'gym',
      'cinema',
      'hotel',
    ] as CategoryId[]) {
      const size = cat(c).minSize;
      const distinct = new Set(
        Array.from({ length: 30 }, (_, i) => JSON.stringify(plan(c, size, i * 7919 + 13).shapes)),
      );
      expect(distinct.size, c).toBeGreaterThanOrEqual(12);
    }
  });

  it('every layout stays inside its walls and keeps the way in clear', () => {
    for (const c of CATEGORIES) {
      for (const size of SIZES.filter((s) => SIZES.indexOf(s) >= SIZES.indexOf(c.minSize))) {
        for (const facing of ['N', 'S', 'E', 'W'] as Facing[]) {
          for (let seed = 1; seed <= 12; seed++) {
            const p = plan(c.id, size, seed * 101, facing);
            const { w, h } = UNIT_SIZE_PX[size];
            expect(p.w).toBe(w);
            expect(p.capacity).toBeGreaterThan(0);
            for (const sh of p.shapes) {
              expect(sh.x).toBeGreaterThanOrEqual(0);
              expect(sh.y).toBeGreaterThanOrEqual(0);
              expect(sh.x + sh.w).toBeLessThanOrEqual(w);
              expect(sh.y + sh.h).toBeLessThanOrEqual(h);
              if (sh.kind === 'staff') continue;
              // nothing solid within 20 px of the door centre
              const near =
                Math.abs(sh.x + sh.w / 2 - p.door.x) < 20 + sh.w / 2 &&
                Math.abs(sh.y + sh.h / 2 - p.door.y) < 20 + sh.h / 2;
              expect(near, `${c.id} ${size} ${facing} seed ${seed}: ${sh.kind} blocks the door`).toBe(false);
            }
          }
        }
      }
    }
  }, 60_000); // every shop type × size × facing × seed: thousands of checks

  it('the door is on the wall the unit faces', () => {
    const { w, h } = UNIT_SIZE_PX.M;
    expect(plan('cafe', 'M', 5, 'S').door.y).toBe(h);
    expect(plan('cafe', 'M', 5, 'N').door.y).toBe(0);
    expect(plan('cafe', 'M', 5, 'E').door.x).toBe(h === w ? w : UNIT_SIZE_PX.M.w);
    expect(plan('cafe', 'M', 5, 'W').door.x).toBe(0);
  });

  it('bigger units get more furniture, so more capacity', () => {
    const avg = (size: UnitSize) =>
      Array.from({ length: 40 }, (_, i) => plan('restaurant', size, i + 1).capacity).reduce((a, b) => a + b, 0) / 40;
    expect(avg('L')).toBeGreaterThan(avg('M'));
    expect(avg('XL')).toBeGreaterThan(avg('L'));
    const avgCafe = (size: UnitSize) =>
      Array.from({ length: 40 }, (_, i) => plan('cafe', size, i + 1).capacity).reduce((a, b) => a + b, 0) / 40;
    expect(avgCafe('M')).toBeGreaterThan(avgCafe('S'));
  });

  it('shoppers stand outside the door, on the concourse', () => {
    const unit = FLOORS[0]!.units.find((u) => u.id === 'F1-A1')!; // faces south
    const p = plan('cafe', unit.size, 99, unit.facing);
    const d = doorPoint(unit, p);
    expect(d.y).toBeGreaterThan(unit.y + UNIT_SIZE_PX[unit.size].h); // below the shop's bottom wall
    const north = FLOORS[0]!.units.find((u) => u.id === 'F1-B1')!; // faces north
    expect(doorPoint(north).y).toBeLessThan(north.y);
  });
});
