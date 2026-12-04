import { describe, expect, it } from 'vitest';
import { adjustPrice, buyUpgrade, hireStaff, leaseUnit, openShop } from '../src/core/commands';
import { buildEconomy, expectedShopPerMin, incomePerMinute, poisson } from '../src/core/economy';
import { doorPoint } from '../src/core/layout';
import { buildNavGrid, findPath, spawnPoint } from '../src/core/pathfinding';
import { Rng } from '../src/core/rng';
import { createSave, parseSave, serializeSave } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import type { SimEvent } from '../src/core/simulation';
import { createInitialState, reconcileState } from '../src/core/state';
import { eligibleCategories } from '../src/core/catalog';
import { TICKS_PER_MONTH } from '../src/core/time';
import { UNIT_SIZE_PX } from '../src/core/types';
import { CATALOG, FLOORS } from '../src/data';

/** A fresh game with a staffed café in F1-A3 and nothing else changed. */
function cafeGame(seed = 1) {
  const state = createInitialState(CATALOG, seed);
  state.cash = 1e7;
  expect(openShop(state, CATALOG, 'F1-A3', 'cafe').ok).toBe(true); // opens with its first hire
  return state;
}

function runMonths(sim: Simulation, months: number): SimEvent[] {
  const events: SimEvent[] = [];
  sim.on((e) => events.push(e));
  for (let i = 0; i < months * TICKS_PER_MONTH; i++) sim.tick();
  return events;
}

describe('shopping and income', () => {
  it('an owned, staffed shop earns money and records it in the ledger', () => {
    const state = cafeGame();
    const sim = new Simulation(state, CATALOG);
    const before = state.cash;
    sim.tick(); // keep the clock running through the first month boundary below
    runMonths(sim, 1);
    const report = state.lastReport!;
    expect(report.sales).toBeGreaterThan(0);
    expect(report.buyers).toBeGreaterThan(0);
    expect(state.cash).toBeGreaterThan(before - 1e6); // sanity: nothing exploded
    expect(report.month).toBe(1);
    expect(state.ledger.month).toBe(2);
  });

  it('settles rent in and wages and upkeep out at month end', () => {
    const state = createInitialState(CATALOG, 5);
    const sim = new Simulation(state, CATALOG);
    const cash0 = state.cash;
    // starting mall: leased clothing (rent in) + owned staffed café (wages and upkeep out)
    const events = runMonths(sim, 1).filter((e) => e.type === 'MonthEnded');
    expect(events).toHaveLength(1);
    const r = state.lastReport!;
    expect(r.rent).toBeGreaterThan(0);
    expect(r.salaries).toBeGreaterThan(0);
    expect(r.maintenance).toBeGreaterThan(0);
    const net = r.sales - r.cogs + r.rent - r.salaries - r.maintenance;
    expect(state.cash - cash0).toBeCloseTo(net, 4);
  });

  it('an unstaffed owned shop turns shoppers away and earns nothing', () => {
    const state = cafeGame();
    for (const role of Object.keys(state.units['F1-A3']!.staff)) delete state.units['F1-A3']!.staff[role];
    state.units['F1-A1']!.staff = {}; // and the starting café too
    const sim = new Simulation(state, CATALOG);
    runMonths(sim, 1);
    expect(state.lastReport!.sales).toBe(0);
  });

  it('a tenant shop draws visitors but pays only rent', () => {
    const state = createInitialState(CATALOG, 3);
    state.units['F1-A1']!.status = 'empty';
    state.units['F1-A1']!.staff = {};
    const sim = new Simulation(state, CATALOG);
    const events = runMonths(sim, 1);
    const visits = events.filter((e) => e.type === 'Visit');
    expect(visits.length).toBeGreaterThan(0);
    expect(visits.every((v) => v.type === 'Visit' && v.amount === 0 && !v.owned)).toBe(true);
    expect(state.lastReport!.sales).toBe(0);
    expect(state.lastReport!.rent).toBeGreaterThan(0);
  });

  it('capacity upgrades lift expected income when the shop is the bottleneck', () => {
    const state = cafeGame();
    const perMin = () => {
      const snap = buildEconomy(state, CATALOG);
      const eco = snap.shops.find((s) => s.unitId === 'F1-A3')!;
      return expectedShopPerMin(eco, snap, CATALOG.balance.groupSize);
    };
    const base = perMin();
    expect(buyUpgrade(state, CATALOG, 'F1-A3', 'tables').ok).toBe(true);
    expect(buyUpgrade(state, CATALOG, 'F1-A3', 'tables').ok).toBe(true);
    expect(perMin()).toBeGreaterThan(base);
  });

  it('a big shop needs more staff to use its full capacity', () => {
    const state = createInitialState(CATALOG, 2);
    state.cash = 1e8;
    for (const f of CATALOG.floors) state.floors[f.id] = true;
    state.units['F1-B1']!.status = 'empty';
    expect(openShop(state, CATALOG, 'F1-B1', 'cafe').ok).toBe(true);
    const serves = () => buildEconomy(state, CATALOG).shops.find((s) => s.unitId === 'F1-B1')!.capPerSecond;
    const one = serves();
    hireStaff(state, CATALOG, 'F1-B1', 'barista');
    expect(serves()).toBeGreaterThan(one);
  });

  it('raising prices cuts the share of shoppers who buy', () => {
    const state = cafeGame();
    const buyShare = () => buildEconomy(state, CATALOG).shops.find((s) => s.unitId === 'F1-A3')!.buyShare;
    const base = buyShare();
    const first = Object.keys(state.units['F1-A3']!.items)[0]!;
    adjustPrice(state, CATALOG, 'F1-A3', first, 1);
    adjustPrice(state, CATALOG, 'F1-A3', first, 1);
    expect(buyShare()).toBeLessThan(base);
  });

  it('is deterministic for a seed and reports a steady income per minute', () => {
    const run = () => {
      const state = cafeGame(11);
      const sim = new Simulation(state, CATALOG);
      runMonths(sim, 2);
      return state.cash;
    };
    expect(run()).toBe(run());
    const state = cafeGame();
    const snap = buildEconomy(state, CATALOG);
    expect(incomePerMinute(state, CATALOG, snap)).toBeGreaterThan(0);
  });

  it('leasing adds rent to income per minute', () => {
    const state = createInitialState(CATALOG, 1);
    state.cash = 1e6;
    const income = () => incomePerMinute(state, CATALOG, buildEconomy(state, CATALOG));
    const base = income();
    expect(leaseUnit(state, CATALOG, 'F1-A3', 'toys').ok).toBe(true);
    expect(income()).toBeGreaterThan(base);
  });

  it('draws poisson counts around the mean', () => {
    const rng = new Rng(9);
    let total = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) total += poisson(rng, 0.2);
    expect(total / n).toBeGreaterThan(0.18);
    expect(total / n).toBeLessThan(0.22);
  });

  it('upgrades a v3 save and keeps playing', () => {
    const state = createInitialState(CATALOG, 1);
    const save = JSON.parse(serializeSave(createSave(state, 1))) as Record<string, unknown>;
    const old = save.state as Record<string, unknown>;
    delete old.ledger;
    delete old.lastReport;
    save.v = 3;
    const loaded = parseSave(JSON.stringify(save));
    expect(loaded).not.toBeNull();
    expect(loaded!.v).toBe(4);
    expect(loaded!.state.ledger.month).toBe(1);
    expect(loaded!.state.lastReport).toBeNull();
  });
});

describe('pathfinding', () => {
  it('connects the entrance to every door of every floor without entering a shop', () => {
    for (const floor of FLOORS) {
      const grid = buildNavGrid(floor);
      const start = spawnPoint(floor);
      for (const u of floor.units) {
        const path = findPath(grid, start, doorPoint(u));
        expect(path.length, `${u.id} on ${floor.id}`).toBeGreaterThan(0);
        let prev = start;
        for (const p of path) {
          for (let t = 0; t <= 1; t += 0.1) {
            const x = prev.x + (p.x - prev.x) * t;
            const y = prev.y + (p.y - prev.y) * t;
            for (const v of floor.units) {
              const s = UNIT_SIZE_PX[v.size];
              const inside = x > v.x + 2 && x < v.x + s.w - 2 && y > v.y + 2 && y < v.y + s.h - 2;
              expect(inside, `${u.id}: path enters ${v.id}`).toBe(false);
            }
          }
          prev = p;
        }
      }
    }
  });
});

describe('food court and cuisines', () => {
  const rich = () => {
    const s = createInitialState(CATALOG, 4);
    s.cash = 1e8;
    for (const f of CATALOG.floors) s.floors[f.id] = true;
    for (const u of Object.values(s.units)) if (u.status === 'locked') u.status = 'empty';
    return s;
  };

  it('restaurants only open in the food court, cafés anywhere', () => {
    const s = rich();
    expect(openShop(s, CATALOG, 'F1-A3', 'restaurant', 'pizza').ok).toBe(false);
    expect(openShop(s, CATALOG, 'F2-E1', 'restaurant', 'pizza').ok).toBe(false);
    expect(openShop(s, CATALOG, 'F1-A3', 'cafe').ok).toBe(true);
    expect(openShop(s, CATALOG, 'F3-R1', 'cafe').ok).toBe(true);
    expect(openShop(s, CATALOG, 'F3-R3', 'restaurant', 'pizza').ok).toBe(true);
  });

  it('a restaurant must choose a cuisine and sells that cuisine’s menu', () => {
    const s = rich();
    expect(openShop(s, CATALOG, 'F3-R3', 'restaurant').ok).toBe(false);
    expect(openShop(s, CATALOG, 'F3-R3', 'restaurant', 'nonsense').ok).toBe(false);
    expect(openShop(s, CATALOG, 'F3-R3', 'restaurant', 'biryani').ok).toBe(true);
    const u = s.units['F3-R3']!;
    expect(u.cuisine).toBe('biryani');
    expect(Object.keys(u.items)).toContain('chickenbiryani');
    expect(Object.keys(u.items)).not.toContain('pizza');
  });

  it('food court stalls reject non-food shops, other units reject nothing but restaurants', () => {
    const s = rich();
    expect(openShop(s, CATALOG, 'F3-R4', 'clothing').ok).toBe(false);
    expect(
      eligibleCategories(
        CATALOG,
        'M',
        FLOORS[2],
        FLOORS[2]!.units.find((u) => u.id === 'F3-R4'),
      ).map((c) => c.id),
    ).toEqual(['cafe', 'restaurant']);
    expect(eligibleCategories(CATALOG, 'M', FLOORS[0], FLOORS[0]!.units[0]).map((c) => c.id)).not.toContain(
      'restaurant',
    );
  });

  it('cuisines change how well a restaurant earns', () => {
    const earn = (cuisine: string) => {
      const s = rich();
      openShop(s, CATALOG, 'F3-R3', 'restaurant', cuisine);
      const snap = buildEconomy(s, CATALOG);
      return snap.shops.find((x) => x.unitId === 'F3-R3')!.ticket;
    };
    expect(earn('sushi')).toBeGreaterThan(earn('dosa'));
  });

  it('moves a restaurant out of a unit where it is no longer allowed, with a refund', () => {
    const s = createInitialState(CATALOG, 8);
    const u = s.units['F1-A3']!;
    u.status = 'owned';
    u.category = 'restaurant';
    const cash = s.cash;
    reconcileState(s, CATALOG);
    expect(u.status).toBe('empty');
    expect(u.category).toBeNull();
    expect(s.cash).toBeGreaterThan(cash);
  });
});

import { leaseTerms } from '../src/core/location';
import { renameShop, shuffleName } from '../src/core/commands';
import { UNIT_SIZE_PX as SIZES } from '../src/core/types';

describe('location rent, random tenants and names', () => {
  const unit = (id: string) => {
    for (const f of FLOORS) {
      const u = f.units.find((x) => x.id === id);
      if (u) return { floor: f, unit: u };
    }
    throw new Error(id);
  };
  const terms = (id: string) => leaseTerms(CATALOG, unit(id).floor, unit(id).unit);

  it('rent depends on closeness to the entrance and visibility, not on the shop type', () => {
    // E2 sits right by the entrance lobby; A1 is a same-size unit in the far back corner
    expect(unit('F1-E2').unit.size).toBe(unit('F1-A1').unit.size);
    expect(terms('F1-E2').rent).toBeGreaterThan(terms('F1-A1').rent);
    expect(terms('F1-E2').tier).toBe('Prime');
    // upper floors are cheaper than the ground floor for a similar unit
    expect(terms('F2-D3').rent).toBeLessThan(terms('F1-A3').rent);
  });

  it('bigger units pay more rent in the same spot', () => {
    const a = unit('F1-B1');
    const small = leaseTerms(CATALOG, a.floor, { ...a.unit, size: 'S' });
    const big = leaseTerms(CATALOG, a.floor, { ...a.unit, size: 'M' });
    expect(big.rent).toBeGreaterThan(small.rent);
  });

  it('has several unit sizes on the map', () => {
    const sizes = new Set(FLOORS.flatMap((f) => f.units.map((u) => u.size)));
    expect(sizes.size).toBeGreaterThanOrEqual(5);
    expect(SIZES.W.w).toBe(256);
  });

  it('a lease brings in a random tenant with a name; the rent is the location rent', () => {
    const kinds = new Set<string>();
    const names = new Set<string>();
    for (let seed = 1; seed <= 25; seed++) {
      const s = createInitialState(CATALOG, seed);
      expect(leaseUnit(s, CATALOG, 'F1-A3').ok).toBe(true);
      const u = s.units['F1-A3']!;
      expect(u.status).toBe('leased');
      expect(u.name).toBeTruthy();
      expect(u.lease!.rent).toBe(terms('F1-A3').rent);
      kinds.add(u.category!);
      names.add(u.name!);
    }
    expect(kinds.size).toBeGreaterThan(1);
    expect(names.size).toBeGreaterThan(5);
  });

  it('a tenant in the food court is a food shop; restaurants get a cuisine', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = createInitialState(CATALOG, seed);
      for (const f of CATALOG.floors) s.floors[f.id] = true;
      s.units['F3-R3']!.status = 'empty';
      expect(leaseUnit(s, CATALOG, 'F3-R3').ok).toBe(true);
      const u = s.units['F3-R3']!;
      expect(['cafe', 'restaurant']).toContain(u.category);
      if (u.category === 'restaurant') expect(u.cuisine).toBeTruthy();
    }
  });

  it('owners can rename or shuffle their shop name; tenants cannot be renamed', () => {
    const s = cafeGame();
    expect(renameShop(s, CATALOG, 'F1-A3', '  My   Shop  ').ok).toBe(true);
    expect(s.units['F1-A3']!.name).toBe('My Shop');
    expect(renameShop(s, CATALOG, 'F1-A3', '   ').ok).toBe(false);
    expect(renameShop(s, CATALOG, 'F1-A3', 'x'.repeat(60)).ok).toBe(true);
    expect(s.units['F1-A3']!.name!.length).toBeLessThanOrEqual(22);
    expect(shuffleName(s, CATALOG, 'F1-A3').ok).toBe(true);
    expect(renameShop(s, CATALOG, 'F1-A2', 'Mine now').ok).toBe(false); // leased to a tenant
  });

  it('has no gems and no road any more', () => {
    const s = createInitialState(CATALOG, 1) as unknown as Record<string, unknown>;
    expect(s.gems).toBeUndefined();
    expect(FLOORS.every((f) => !('road' in f))).toBe(true);
  });
});

import { classify, snapshot } from '../src/core/changes';
import { unlockUnit } from '../src/core/commands';

describe('what an action did (sounds and effects)', () => {
  const act = (s: ReturnType<typeof createInitialState>, run: () => unknown) => {
    const before = snapshot(s);
    run();
    return classify(before, snapshot(s));
  };

  it('tells building, leasing, unlocking, spending and earning apart', () => {
    const s = createInitialState(CATALOG, 3);
    s.cash = 1e7;
    expect(act(s, () => openShop(s, CATALOG, 'F1-A3', 'cafe'))).toBe('build');
    expect(act(s, () => leaseUnit(s, CATALOG, 'F1-A4'))).toBe('lease');
    expect(act(s, () => unlockUnit(s, CATALOG, 'F1-A5'))).toBe('unlock');
    expect(act(s, () => buyUpgrade(s, CATALOG, 'F1-A3', 'tables'))).toBe('spend');
    expect(
      act(s, () => {
        s.cash += 500;
      }),
    ).toBe('cash');
    expect(act(s, () => undefined)).toBe('none');
  });
});
