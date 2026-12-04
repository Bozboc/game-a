import { describe, expect, it } from 'vitest';
import {
  adjustPrice,
  buyUpgrade,
  closeShop,
  endLease,
  hireStaff,
  leaseUnit,
  openShop,
  openShopCost,
  unlockFloor,
  unlockItem,
  unlockUnit,
  upgradeStaff,
} from '../src/core/commands';
import { eligibleCategories } from '../src/core/catalog';
import { maxLevelFor, shopContext } from '../src/core/shop';
import { formatUpgradeValue, itemPrice, staffSkillCost, upgradeCost } from '../src/core/shop';
import { createInitialState } from '../src/core/state';
import { CATALOG } from '../src/data';

const fresh = (cash?: number) => {
  const s = createInitialState(CATALOG, 1);
  if (cash !== undefined) s.cash = cash;
  return s;
};
const U = (s: ReturnType<typeof fresh>, id: string) => {
  const u = s.units[id];
  if (!u) throw new Error('missing unit ' + id);
  return u;
};

describe('lease vs own (the core trade-off)', () => {
  it('leasing pays the advance deposit now (rent × 3 months)', () => {
    const s = fresh(0);
    expect(leaseUnit(s, CATALOG, 'F1-A3', 'cafe')).toEqual({ ok: true });
    const lease = U(s, 'F1-A3').lease!;
    expect(lease.rent).toBeGreaterThan(0);
    expect(lease.deposit).toBe(lease.rent * 3);
    expect(s.cash).toBe(lease.deposit);
    expect(U(s, 'F1-A3').status).toBe('leased');
  });

  it('ending a lease early repays the deposit and costs one more month of rent', () => {
    const s = fresh(0);
    leaseUnit(s, CATALOG, 'F1-A3', 'cafe');
    const { deposit, rent } = U(s, 'F1-A3').lease!;
    expect(deposit).toBe(rent * 3);
    s.cash = deposit + rent - 1;
    const r = endLease(s, CATALOG, 'F1-A3');
    expect(r.ok).toBe(false);
    s.cash = deposit + rent + 2000;
    expect(endLease(s, CATALOG, 'F1-A3')).toEqual({ ok: true });
    expect(s.cash).toBe(2000);
    expect(U(s, 'F1-A3').status).toBe('empty');
    expect(U(s, 'F1-A3').lease).toBeUndefined();
  });

  it('owning costs build + first hire (25,000 + 1,000 for a café) and starts with one barista', () => {
    expect(openShopCost(CATALOG, 'cafe', 'S')).toBe(26000);
    const s = fresh(30000);
    expect(openShop(s, CATALOG, 'F1-A3', 'cafe')).toEqual({ ok: true });
    expect(s.cash).toBe(4000);
    expect(U(s, 'F1-A3').status).toBe('owned');
    expect(U(s, 'F1-A3').staff['barista']).toEqual({ count: 1, level: 1 });
  });

  it('refuses to build without enough cash, and leaves the state untouched', () => {
    const s = fresh(1000);
    const r = openShop(s, CATALOG, 'F1-A3', 'cafe');
    expect(r.ok).toBe(false);
    expect(s.cash).toBe(1000);
    expect(U(s, 'F1-A3').status).toBe('empty');
  });

  it('closing your own shop refunds 40% of the build cost', () => {
    const s = fresh(30000);
    openShop(s, CATALOG, 'F1-A3', 'cafe');
    const before = s.cash;
    expect(closeShop(s, CATALOG, 'F1-A3')).toEqual({ ok: true });
    expect(s.cash).toBe(before + 10000);
    expect(U(s, 'F1-A3').status).toBe('empty');
  });

  it('enforces unit size: a cinema does not fit a small unit', () => {
    const s = fresh(10_000_000);
    expect(openShop(s, CATALOG, 'F1-A3', 'cinema').ok).toBe(false);
    const small = eligibleCategories(CATALOG, 'S').map((c) => c.id);
    expect(small).toEqual(expect.arrayContaining(['clothing', 'toys', 'cafe', 'icecream', 'shoes', 'pharmacy']));
    expect(small).not.toContain('cinema');
    expect(small).not.toContain('arcade');
    expect(eligibleCategories(CATALOG, 'XL')).toHaveLength(CATALOG.categories.length);
  });

  it('only empty units can be leased or built', () => {
    const s = fresh(1_000_000);
    expect(leaseUnit(s, CATALOG, 'F1-A1', 'cafe').ok).toBe(false); // already owned
    expect(leaseUnit(s, CATALOG, 'F1-A5', 'cafe').ok).toBe(false); // locked
  });
});

describe('unlocking', () => {
  it('opens a locked unit for its price', () => {
    const s = fresh(10000);
    expect(unlockUnit(s, CATALOG, 'F1-B2')).toEqual({ ok: true });
    expect(s.cash).toBe(5000);
    expect(U(s, 'F1-B2').status).toBe('empty');
    expect(unlockUnit(s, CATALOG, 'F1-B2').ok).toBe(false);
  });

  it('opens a floor for its price, once', () => {
    const s = fresh(1000);
    expect(unlockFloor(s, CATALOG, 'floor2').ok).toBe(false);
    const price = CATALOG.floors.find((f) => f.id === 'floor2')!.unlockCost;
    s.cash = price + 50000;
    expect(unlockFloor(s, CATALOG, 'floor2')).toEqual({ ok: true });
    expect(s.cash).toBe(50000);
    expect(s.floors['floor2']).toBe(true);
    expect(unlockFloor(s, CATALOG, 'floor2').ok).toBe(false);
  });
});

describe('shop upgrades, staff and menu', () => {
  const ownedCafe = (cash = 1_000_000) => {
    const s = fresh(cash);
    return s; // F1-A1 is an owned café from the start
  };

  it('upgrade cost grows 15% per level and the stat improves', () => {
    const def = CATALOG.shops.cafe.upgrades.find((u) => u.id === 'tables')!;
    expect(upgradeCost(def, 0, CATALOG.balance)).toBe(4000);
    expect(upgradeCost(def, 1, CATALOG.balance)).toBe(4600);
    expect(formatUpgradeValue(def, 0)).toBe('8');
    expect(formatUpgradeValue(def, 1)).toBe('12');
    const machine = CATALOG.shops.cafe.upgrades.find((u) => u.id === 'machine')!;
    expect(formatUpgradeValue(machine, 0)).toBe('3.00s');
    expect(formatUpgradeValue(machine, 1)).toBe('2.82s');
  });

  it('buys upgrades up to the max level', () => {
    const s = ownedCafe();
    const def = CATALOG.shops.cafe.upgrades.find((u) => u.id === 'tables')!;
    // the number of levels depends on how much room the shop has left to fill (never more than the upgrade's own cap)
    const levels = maxLevelFor(def, shopContext(CATALOG, U(s, 'F1-A1')));
    expect(levels).toBeGreaterThan(0);
    expect(levels).toBeLessThanOrEqual(def.maxLevel);
    for (let i = 0; i < levels; i++) expect(buyUpgrade(s, CATALOG, 'F1-A1', 'tables')).toEqual({ ok: true });
    expect(buyUpgrade(s, CATALOG, 'F1-A1', 'tables').ok).toBe(false);
    expect(U(s, 'F1-A1').upgrades['tables']).toBe(levels);
  });

  it('refuses upgrades without cash or on shops you do not own', () => {
    expect(buyUpgrade(ownedCafe(10), CATALOG, 'F1-A1', 'tables').ok).toBe(false);
    expect(buyUpgrade(ownedCafe(), CATALOG, 'F1-A2', 'racks').ok).toBe(false); // leased, not owned
  });

  it('hires staff up to the role maximum', () => {
    const s = ownedCafe();
    expect(hireStaff(s, CATALOG, 'F1-A1', 'barista')).toEqual({ ok: true }); // 1 → 2
    expect(hireStaff(s, CATALOG, 'F1-A1', 'barista')).toEqual({ ok: true }); // 2 → 3
    expect(hireStaff(s, CATALOG, 'F1-A1', 'barista').ok).toBe(false);
    expect(U(s, 'F1-A1').staff['barista']?.count).toBe(3);
  });

  it('upgrades staff skill (needs a hire first), cost rising per star', () => {
    const s = ownedCafe();
    expect(upgradeStaff(s, CATALOG, 'F1-A1', 'cashier').ok).toBe(false); // no cashier yet
    const role = CATALOG.shops.cafe.staff.find((r) => r.id === 'barista')!;
    expect(staffSkillCost(role, 1, CATALOG.balance)).toBe(1500);
    expect(staffSkillCost(role, 2, CATALOG.balance)).toBe(1800);
    expect(upgradeStaff(s, CATALOG, 'F1-A1', 'barista')).toEqual({ ok: true });
    expect(U(s, 'F1-A1').staff['barista']?.level).toBe(2);
    for (let i = 0; i < 10; i++) upgradeStaff(s, CATALOG, 'F1-A1', 'barista');
    expect(U(s, 'F1-A1').staff['barista']?.level).toBe(CATALOG.balance.staffMaxSkill);
  });

  it('prices move in 10% steps within 50%–200% and show the real price', () => {
    const s = ownedCafe();
    const def = CATALOG.shops.cafe.items.find((i) => i.id === 'cappuccino')!;
    expect(itemPrice(def, U(s, 'F1-A1').items['cappuccino'])).toBe(4.5);
    expect(adjustPrice(s, CATALOG, 'F1-A1', 'cappuccino', 1)).toEqual({ ok: true });
    expect(itemPrice(def, U(s, 'F1-A1').items['cappuccino'])).toBe(4.95);
    for (let i = 0; i < 30; i++) adjustPrice(s, CATALOG, 'F1-A1', 'cappuccino', 1);
    expect(U(s, 'F1-A1').items['cappuccino']?.mult).toBe(2);
    for (let i = 0; i < 40; i++) adjustPrice(s, CATALOG, 'F1-A1', 'cappuccino', -1);
    expect(U(s, 'F1-A1').items['cappuccino']?.mult).toBe(0.5);
  });

  it('unlocks extra menu items for a price, and locked items cannot be repriced', () => {
    const s = ownedCafe(100000);
    expect(adjustPrice(s, CATALOG, 'F1-A1', 'mocha', 1).ok).toBe(false);
    expect(unlockItem(s, CATALOG, 'F1-A1', 'mocha')).toEqual({ ok: true });
    expect(s.cash).toBe(97000);
    expect(adjustPrice(s, CATALOG, 'F1-A1', 'mocha', 1)).toEqual({ ok: true });
    expect(unlockItem(s, CATALOG, 'F1-A1', 'mocha').ok).toBe(false);
  });
});
