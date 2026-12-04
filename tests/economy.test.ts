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

  it('capacity upgrades raise what a shop can serve and never lower income', () => {
    const state = cafeGame();
    const eco = () => {
      const snap = buildEconomy(state, CATALOG);
      const e = snap.shops.find((s) => s.unitId === 'F1-A3')!;
      return { serve: e.capPerSecond, perMin: expectedShopPerMin(e, snap, CATALOG.balance.groupSize) };
    };
    const base = eco();
    expect(buyUpgrade(state, CATALOG, 'F1-A3', 'tables').ok).toBe(true);
    expect(buyUpgrade(state, CATALOG, 'F1-A3', 'tables').ok).toBe(true);
    expect(eco().serve).toBeGreaterThan(base.serve);
    expect(eco().perMin).toBeGreaterThanOrEqual(base.perMin - 1e-6);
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
    ).toEqual(['cafe', 'restaurant', 'icecream', 'bakery']);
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
      expect(['cafe', 'restaurant', 'icecream', 'bakery']).toContain(u.category);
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

import { driftRating, fairPrice, reviewParts, tenantRating } from '../src/core/reviews';
import { Simulation as Sim2 } from '../src/core/simulation';

describe('customer ratings', () => {
  const setPrice = (s: ReturnType<typeof createInitialState>, id: string, mult: number) => {
    for (const it of Object.values(s.units[id]!.items)) if (it.unlocked) it.mult = mult;
  };

  it('pricing far above what the quality justifies lowers the target rating; fair or cheap raises it', () => {
    const s = cafeGame();
    const u = s.units['F1-A3']!;
    const at = (m: number) => {
      setPrice(s, 'F1-A3', m);
      return reviewParts(CATALOG, u, 1).target;
    };
    const cheap = at(0.8);
    const base = at(1);
    const high = at(1.5);
    const gouge = at(2);
    expect(cheap).toBeGreaterThan(base);
    expect(base).toBeGreaterThan(high);
    expect(high).toBeGreaterThan(gouge);
    expect(gouge).toBeGreaterThanOrEqual(1);
    expect(cheap).toBeLessThanOrEqual(5);
  });

  it('better quality (upgrades, skilled staff) supports a higher fair price and rating', () => {
    const s = cafeGame();
    const u = s.units['F1-A3']!;
    const before = reviewParts(CATALOG, u, 1);
    for (const up of CATALOG.shops.cafe.upgrades) u.upgrades[up.id] = up.maxLevel;
    for (const role of Object.values(u.staff)) role.level = 5;
    const after = reviewParts(CATALOG, u, 1);
    expect(after.quality).toBeGreaterThan(before.quality);
    expect(fairPrice(after.quality, CATALOG.balance)).toBeGreaterThan(fairPrice(before.quality, CATALOG.balance));
    expect(after.target).toBeGreaterThan(before.target);
  });

  it('turning customers away (queues) lowers the rating target', () => {
    const s = cafeGame();
    const u = s.units['F1-A3']!;
    expect(reviewParts(CATALOG, u, 0.3).target).toBeLessThan(reviewParts(CATALOG, u, 1).target);
  });

  it('a better-rated shop draws more visitors', () => {
    const s = cafeGame();
    const share = () => {
      const snap = buildEconomy(s, CATALOG);
      return snap.shops.find((x) => x.unitId === 'F1-A3')!.weight;
    };
    s.units['F1-A3']!.rating = 2;
    const low = share();
    s.units['F1-A3']!.rating = 4.8;
    expect(share()).toBeGreaterThan(low * 1.4);
  });

  it('ratings drift slowly toward the target while the game runs, and the mall rating follows the average', () => {
    const s = cafeGame();
    setPrice(s, 'F1-A3', 2);
    const sim = new Sim2(s, CATALOG);
    const r0 = s.units['F1-A3']!.rating ?? 3.2;
    for (let i = 0; i < 600; i++) sim.tick(); // one minute
    const r1 = s.units['F1-A3']!.rating!;
    expect(r1).toBeLessThan(r0);
    expect(r1).toBeGreaterThan(reviewParts(CATALOG, s.units['F1-A3']!, 1).target); // it has not jumped all the way
    expect(s.rating).toBeGreaterThanOrEqual(1);
    expect(s.rating).toBeLessThanOrEqual(5);
    expect(driftRating(5, 1, 0.5)).toBe(3);
  });

  it('tenants keep a steady rating between 3.0 and 4.4', () => {
    for (let seed = 1; seed < 200; seed += 7) {
      const r = tenantRating(seed);
      expect(r).toBeGreaterThanOrEqual(3);
      expect(r).toBeLessThanOrEqual(4.4);
    }
  });

  it('raising the price does not always raise income: profit has a best price near what the quality justifies', () => {
    // run each price long enough for the rating to settle at its target, then compare expected profit per minute
    const profitAt = (mult: number, upgraded: boolean) => {
      const s = cafeGame();
      const u = s.units['F1-A3']!;
      if (upgraded) {
        for (const up of CATALOG.shops.cafe.upgrades) u.upgrades[up.id] = up.maxLevel;
        for (const role of Object.values(u.staff)) role.level = 5;
      }
      setPrice(s, 'F1-A3', mult);
      u.rating = reviewParts(CATALOG, u, 1).target; // settled
      const snap = buildEconomy(s, CATALOG);
      return expectedShopPerMin(
        snap.shops.find((x) => x.unitId === 'F1-A3')!,
        snap,
        CATALOG.balance.groupSize,
      );
    };
    const prices = [0.6, 0.8, 1, 1.2, 1.5, 2];
    for (const upgraded of [false, true]) {
      const curve = prices.map((p) => profitAt(p, upgraded));
      const best = Math.max(...curve);
      const bestPrice = prices[curve.indexOf(best)]!;
      expect(profitAt(2, upgraded)).toBeLessThan(best); // gouging is never the best
      expect(profitAt(0.6, upgraded)).toBeLessThan(best); // neither is giving it away
      expect(bestPrice).toBeLessThanOrEqual(1.5);
    }
  });
});

import { itemCost, itemMargins, lossAlerts, marketOf, mixOf, shopCostLevel, stepMarket } from '../src/core/market';
import { TICKS_PER_DAY } from '../src/core/time';

describe('supply market', () => {
  const week = TICKS_PER_DAY * CATALOG.balance.marketDays;
  const cafe = () => {
    const s = cafeGame(5);
    return { s, u: s.units['F1-A3']! };
  };

  it('every recipe uses known ingredients and adds up to 100 %', () => {
    const ids = new Set(CATALOG.ingredients.map((i) => i.id));
    const check = (mix: Record<string, number>) => {
      expect(Object.keys(mix).every((k) => ids.has(k))).toBe(true);
      expect(Object.values(mix).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
    };
    for (const shop of Object.values(CATALOG.shops)) {
      check(shop.mix);
      for (const it of shop.items) if (it.mix) check(it.mix);
    }
    for (const c of CATALOG.cuisines) check(c.mix);
  });

  it('prices move only once a week, deterministically, and stay in bounds', () => {
    const run = () => {
      const s = createInitialState(CATALOG, 21);
      const sim = new Simulation(s, CATALOG);
      const seen: number[] = [];
      let last = JSON.stringify(marketOf(s, CATALOG).mult);
      for (let t = 0; t < week * 6; t++) {
        sim.tick();
        const now = JSON.stringify(marketOf(s, CATALOG).mult);
        if (now !== last) {
          seen.push(s.tick);
          last = now;
        }
      }
      return { seen, mult: { ...marketOf(s, CATALOG).mult } };
    };
    const a = run();
    expect(a.seen).toEqual([1, 2, 3, 4, 5, 6].map((n) => n * week));
    expect(run()).toEqual(a);
    for (const m of Object.values(a.mult)) {
      expect(m).toBeGreaterThanOrEqual(0.55);
      expect(m).toBeLessThanOrEqual(2.6);
    }
  });

  it('a product costs more to make when its main ingredient gets dearer', () => {
    const { s, u } = cafe();
    const espresso = CATALOG.shops.cafe.items.find((i) => i.id === 'espresso')!;
    const milkTea = CATALOG.shops.cafe.items.find((i) => i.id === 'latte')!;
    const m = marketOf(s, CATALOG);
    const base = itemCost(CATALOG, s, u, espresso);
    const baseLatte = itemCost(CATALOG, s, u, milkTea);
    m.mult['beans'] = 2;
    expect(itemCost(CATALOG, s, u, espresso)).toBeGreaterThan(base * 1.4); // espresso is mostly beans
    expect(itemCost(CATALOG, s, u, milkTea)).toBeGreaterThan(baseLatte); // latte too, less so
    expect(itemCost(CATALOG, s, u, espresso) / base).toBeGreaterThan(itemCost(CATALOG, s, u, milkTea) / baseLatte);
    m.mult['beans'] = 1;
    m.mult['milk'] = 2;
    expect(itemCost(CATALOG, s, u, milkTea) / baseLatte).toBeGreaterThan(itemCost(CATALOG, s, u, espresso) / base);
    expect(mixOf(CATALOG, u, espresso)['beans']).toBeGreaterThan(0.5);
  });

  it('at normal prices nothing sells at a loss, but low prices plus a shortage do', () => {
    const { s, u } = cafe();
    expect(lossAlerts(CATALOG, s)).toHaveLength(0);
    for (const it of Object.values(u.items)) it.mult = 0.5;
    marketOf(s, CATALOG).mult['beans'] = 2.6;
    marketOf(s, CATALOG).mult['milk'] = 2.6;
    marketOf(s, CATALOG).mult['cups'] = 2.6;
    const alerts = lossAlerts(CATALOG, s);
    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts[0]!.loss).toBeGreaterThan(0);
    expect(itemMargins(CATALOG, s, u).some((m) => m.status === 'loss')).toBe(true);
    // raising the price fixes it
    for (const it of Object.values(u.items)) it.mult = 2;
    expect(lossAlerts(CATALOG, s)).toHaveLength(0);
  });

  it('heavy-cost shops (supermarket) go thin or negative sooner than cafés', () => {
    const s = createInitialState(CATALOG, 9);
    s.cash = 1e9;
    for (const f of CATALOG.floors) s.floors[f.id] = true;
    s.units['F1-E1']!.status = 'empty';
    expect(openShop(s, CATALOG, 'F1-E1', 'supermarket').ok).toBe(true);
    for (const it of Object.values(s.units['F1-E1']!.items)) it.mult = 1;
    for (const k of ['goods', 'fresh', 'freight', 'power', 'pack']) marketOf(s, CATALOG).mult[k] = 2.4;
    expect(lossAlerts(CATALOG, s).some((a) => a.unitId === 'F1-E1')).toBe(true);
  });

  it('dearer ingredients cut the shop’s income, cheaper ones raise it', () => {
    const { s, u } = cafe();
    const perMin = () => {
      const snap = buildEconomy(s, CATALOG);
      const e = snap.shops.find((x) => x.unitId === u.id)!;
      return expectedShopPerMin(e, snap, CATALOG.balance.groupSize);
    };
    const base = perMin();
    const m = marketOf(s, CATALOG);
    for (const k of Object.keys(m.mult)) m.mult[k] = 1.5;
    expect(perMin()).toBeLessThan(base);
    for (const k of Object.keys(m.mult)) m.mult[k] = 0.7;
    expect(perMin()).toBeGreaterThan(base);
    // only part of a raw-price move reaches the product (pass-through), so costs fall by less than 30 %
    expect(shopCostLevel(CATALOG, m, u)).toBeLessThan(1);
    expect(shopCostLevel(CATALOG, m, u)).toBeGreaterThan(0.7);
  });

  it('the simulation announces each market update with its biggest moves and any new losses', () => {
    const { s, u } = cafe();
    for (const it of Object.values(u.items)) it.mult = 0.5;
    const sim = new Simulation(s, CATALOG);
    const events: SimEvent[] = [];
    sim.on((e) => events.push(e));
    for (let t = 0; t < week; t++) sim.tick();
    const upd = events.filter((e) => e.type === 'MarketUpdated');
    expect(upd).toHaveLength(1);
    const e = upd[0]!;
    if (e.type === 'MarketUpdated') {
      expect(e.moves.length).toBe(CATALOG.ingredients.length);
      expect(Math.abs(e.moves[0]!.change)).toBeGreaterThanOrEqual(Math.abs(e.moves[e.moves.length - 1]!.change));
    }
    void stepMarket;
  });

  it('old saves without a market get a normal one', () => {
    const s = createInitialState(CATALOG, 2);
    delete (s as { market?: unknown }).market;
    const m = marketOf(s, CATALOG);
    expect(Object.values(m.mult).every((v) => v === 1)).toBe(true);
  });
});

import { normalCost, normalCogs, costLevel } from '../src/core/market';
import { itemsOf } from '../src/core/shop';
import type { CategoryId } from '../src/core/types';

describe('supplies in every shop (researched cost structures)', () => {
  /** An owned shop of this type in the first unit that fits it. */
  const shopOf = (category: CategoryId, cuisine?: string) => {
    const s = createInitialState(CATALOG, 12);
    s.cash = 1e9;
    for (const f of CATALOG.floors) s.floors[f.id] = true;
    for (const u of Object.values(s.units)) if (u.status === 'locked') u.status = 'empty';
    const spot = CATALOG.floors
      .flatMap((f) => f.units.map((u) => ({ f, u })))
      .find(({ f, u }) => s.units[u.id]!.status === 'empty' && openShopFits(s, f.id, u.id, category));
    expect(spot, category).toBeDefined();
    const r = openShop(s, CATALOG, spot!.u.id, category, cuisine ?? (category === 'restaurant' ? 'pizza' : undefined));
    expect(r.ok, `${category}: ${JSON.stringify(r)}`).toBe(true);
    return { s, u: s.units[spot!.u.id]! };
  };
  const openShopFits = (
    s: ReturnType<typeof createInitialState>,
    floorId: string,
    unitId: string,
    category: CategoryId,
  ) => {
    const copy = structuredClone(s);
    return (
      openShop(copy, CATALOG, unitId, category, category === 'restaurant' ? 'pizza' : undefined).ok &&
      floorId.length > 0
    );
  };

  it('every shop type has a believable overall cost of goods (share of price)', () => {
    const bands: Record<string, [number, number]> = {
      cafe: [0.2, 0.3],
      clothing: [0.45, 0.55],
      toys: [0.5, 0.6],
      electronics: [0.65, 0.78],
      restaurant: [0.25, 0.4],
      supermarket: [0.65, 0.76],
      cinema: [0.3, 0.5],
      gym: [0.08, 0.35],
      hotel: [0.25, 0.4],
    };
    for (const cat of CATALOG.categories) {
      const { s, u } = shopOf(cat.id);
      const items = itemsOf(CATALOG, u).filter((i) => u.items[i.id]?.unlocked);
      const base = items.reduce((a, i) => a + i.price, 0);
      const cost = items.reduce((a, i) => a + normalCost(CATALOG, u, i), 0);
      const [lo, hi] = bands[cat.id] ?? [cat.cogs - 0.08, cat.cogs + 0.08];
      expect(cost / base, cat.id).toBeGreaterThanOrEqual(lo);
      expect(cost / base, cat.id).toBeLessThanOrEqual(hi);
      void s;
    }
  });

  it('every product of every shop and cuisine can be costed and makes a profit at normal prices', () => {
    for (const cat of CATALOG.categories) {
      const { s, u } = shopOf(cat.id);
      for (const m of itemMargins(CATALOG, s, u)) expect(m.profit, `${cat.id}/${m.item.id}`).toBeGreaterThan(0);
    }
    for (const c of CATALOG.cuisines) {
      const { s, u } = shopOf('restaurant', c.id);
      const rows = itemMargins(CATALOG, s, u);
      expect(rows.length).toBeGreaterThan(0);
      for (const m of rows) {
        expect(m.profit, `${c.id}/${m.item.id}`).toBeGreaterThan(0);
        expect(Object.keys(mixOf(CATALOG, u, m.item)).length).toBeGreaterThan(2);
      }
    }
  });

  it('every shop type feels the market: its main ingredient getting dearer raises its costs', () => {
    for (const cat of CATALOG.categories) {
      const { s, u } = shopOf(cat.id);
      const level = () => shopCostLevel(CATALOG, marketOf(s, CATALOG), u);
      expect(level()).toBeCloseTo(1, 9);
      const main = Object.entries(CATALOG.shops[cat.id].mix).sort((a, b) => b[1] - a[1])[0]![0];
      marketOf(s, CATALOG).mult[main] = 2;
      expect(level(), `${cat.id} via ${main}`).toBeGreaterThan(1.02);
    }
  });

  it('clothing: raw cotton moves only trim a garment’s cost slightly (a 30 % fall ≈ 5–7 %)', () => {
    const { s, u } = shopOf('clothing');
    const tshirt = CATALOG.shops.clothing.items.find((i) => i.id === 'tshirt')!;
    const base = itemCost(CATALOG, s, u, tshirt);
    marketOf(s, CATALOG).mult['fabric'] = 0.7;
    const fall = 1 - itemCost(CATALOG, s, u, tshirt) / base;
    expect(fall).toBeGreaterThan(0.03);
    expect(fall).toBeLessThan(0.1);
  });

  it('toys: resin is only a modest share next to labour, other materials and freight', () => {
    const { u } = shopOf('toys');
    const mix = mixOf(CATALOG, u, CATALOG.shops.toys.items[0]!);
    const toys = CATALOG.shops.toys.mix;
    expect(toys['plastic']!).toBeLessThan(0.2);
    expect(toys['labor']!).toBeGreaterThanOrEqual(toys['plastic']!);
    expect((toys['freight'] ?? 0) + (toys['labor'] ?? 0)).toBeGreaterThan(0.3);
    expect(Object.keys(mix).length).toBeGreaterThan(3);
  });

  it('electronics: a phone is mostly chipset, display, camera, memory and casing (S23 Ultra BOM)', () => {
    const phone = CATALOG.shops.electronics.items.find((i) => i.id === 'phone')!;
    const m = phone.mix!;
    expect(m['chips']).toBeGreaterThan(0.3);
    expect(m['screens']).toBeGreaterThan(0.15);
    const big = (m['chips'] ?? 0) + (m['screens'] ?? 0) + (m['camera'] ?? 0) + (m['memory'] ?? 0) + (m['metal'] ?? 0);
    expect(big).toBeGreaterThan(0.8);
  });

  it('restaurants: food cost differs by cuisine (sushi dearest, pizza and dosa cheap), all near the 28–35 % norm', () => {
    const cost = (id: string) => CATALOG.cuisines.find((c) => c.id === id)!.cogs;
    expect(cost('sushi')).toBeGreaterThan(cost('pizza'));
    expect(cost('sushi')).toBeGreaterThan(cost('dosa'));
    for (const c of CATALOG.cuisines) {
      expect(c.cogs).toBeGreaterThanOrEqual(0.25);
      expect(c.cogs).toBeLessThanOrEqual(0.4);
    }
    const { u } = shopOf('restaurant', 'sushi');
    expect(normalCogs(CATALOG, u, itemsOf(CATALOG, u)[0]!)).toBe(cost('sushi'));
  });

  it('supermarket: fresh produce loses stock to waste and tracks the fresh-produce price closely', () => {
    const produce = CATALOG.shops.supermarket.items.find((i) => i.id === 'produce')!;
    const frozen = CATALOG.shops.supermarket.items.find((i) => i.id === 'frozen')!;
    expect(produce.shrink!).toBeGreaterThanOrEqual(0.03);
    expect(produce.shrink!).toBeGreaterThan(frozen.shrink ?? 0);
    expect(produce.mix!['fresh']).toBeGreaterThan(0.8);
    const { s } = shopOf('supermarket');
    marketOf(s, CATALOG).mult['fresh'] = 1.5;
    const m = marketOf(s, CATALOG);
    expect(costLevel(CATALOG, m, produce.mix!)).toBeGreaterThan(1.4);
  });

  it('cinema: tickets carry the film rental, popcorn and soda are the high-margin side', () => {
    const items = CATALOG.shops.cinema.items;
    const get = (id: string) => items.find((i) => i.id === id)!;
    expect(get('standard').cogs!).toBeGreaterThanOrEqual(0.4);
    expect(get('popcorn').cogs!).toBeLessThanOrEqual(0.2);
    expect(get('soda').cogs!).toBeLessThanOrEqual(0.2);
    expect(get('standard').mix!['film']).toBeGreaterThan(0.7);
  });

  it('hotel: rooms cost mostly housekeeping, laundry, amenities and utilities; breakfast is a food cost', () => {
    const items = CATALOG.shops.hotel.items;
    const room = items.find((i) => i.id === 'standard')!.mix!;
    expect(
      (room['labor'] ?? 0) + (room['linen'] ?? 0) + (room['toiletries'] ?? 0) + (room['power'] ?? 0),
    ).toBeGreaterThan(0.75);
    expect(items.find((i) => i.id === 'breakfast')!.mix!['hfood']).toBeGreaterThanOrEqual(0.6);
  });

  it('gym: variable costs are small; a personal trainer is mostly wages', () => {
    const items = CATALOG.shops.gym.items;
    expect(items.find((i) => i.id === 'monthly')!.cogs!).toBeLessThan(0.15);
    expect(items.find((i) => i.id === 'trainer')!.mix!['labor']).toBeGreaterThan(0.7);
    expect(CATALOG.shops.gym.mix['power']).toBeGreaterThan(0.3);
  });
});
