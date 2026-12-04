import { describe, expect, it } from 'vitest';
import { formatShort } from '../src/core/format';
import { Rng } from '../src/core/rng';
import { createSave, parseSave, SAVE_VERSION, serializeSave } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import type { SimEvent } from '../src/core/simulation';
import { createInitialState, reconcileState } from '../src/core/state';
import { dayOf, monthOf, TICKS_PER_DAY, TICKS_PER_MONTH } from '../src/core/time';
import { rectsOverlap, unitRect } from '../src/core/layout';
import { BALANCE, CATALOG, CATEGORIES, FLOORS } from '../src/data';

describe('Rng', () => {
  it('is deterministic for a seed', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    expect(Array.from({ length: 5 }, () => a.next())).toEqual(Array.from({ length: 5 }, () => b.next()));
  });

  it('stays inside its ranges', () => {
    const r = new Rng(7);
    for (let i = 0; i < 1000; i++) {
      const f = r.next();
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      const n = r.int(3, 5);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(5);
    }
  });

  it('continues the same sequence after its state is restored', () => {
    const a = new Rng(99);
    a.next();
    a.next();
    const b = new Rng(0);
    b.state = a.state;
    expect(b.next()).toBe(a.next());
  });
});

describe('clock', () => {
  it('derives day and month from ticks', () => {
    expect(dayOf(0)).toBe(1);
    expect(monthOf(0)).toBe(1);
    expect(dayOf(TICKS_PER_DAY)).toBe(2);
    expect(dayOf(TICKS_PER_MONTH - 1)).toBe(30);
    expect(monthOf(TICKS_PER_MONTH)).toBe(2);
  });
});

describe('Simulation', () => {
  const fresh = () => new Simulation(createInitialState(CATALOG, 1));

  it('runs whole ticks only (10 per second)', () => {
    const sim = fresh();
    expect(sim.advance(0.05)).toBe(0);
    expect(sim.advance(0.05)).toBe(1);
    expect(sim.state.tick).toBe(1);
    expect(sim.advance(1)).toBe(10);
  });

  it('is independent of frame rate', () => {
    const a = fresh();
    const b = fresh();
    for (let i = 0; i < 600; i++) a.advance(1 / 60);
    for (let i = 0; i < 300; i++) b.advance(1 / 30);
    expect(a.state.tick).toBe(b.state.tick);
  });

  it('emits day and month events', () => {
    const sim = fresh();
    const events: SimEvent[] = [];
    sim.on((e) => events.push(e));
    for (let i = 0; i < TICKS_PER_MONTH; i++) sim.tick();
    expect(events.filter((e) => e.type === 'DayEnded')).toHaveLength(30);
    expect(events.filter((e) => e.type === 'MonthEnded')).toMatchObject([{ type: 'MonthEnded', month: 1 }]);
  });

  it('drops the backlog after a long freeze instead of fast-forwarding', () => {
    const sim = fresh();
    expect(sim.advance(3600)).toBe(20);
    expect(sim.advance(0)).toBe(0);
  });
});

describe('initial state', () => {
  it('is built from the floor layout and balance data', () => {
    const s = createInitialState(CATALOG, 5);
    expect(Object.keys(s.units)).toHaveLength(FLOORS.reduce((n, f) => n + f.units.length, 0));
    expect(s.cash).toBe(BALANCE.startCash);
    expect(s.floors).toEqual({ floor1: true, floor2: false, floor3: false });
  });

  it('only references categories that exist, and units fit inside the building without overlapping', () => {
    const ids = new Set(CATEGORIES.map((c) => c.id));
    for (const floor of FLOORS) {
      const rects = floor.units.map((u) => ({ u, r: unitRect(u) }));
      for (const { u, r } of rects) {
        if (u.initial.category) expect(ids.has(u.initial.category)).toBe(true);
        expect(r.x).toBeGreaterThanOrEqual(0);
        expect(r.y).toBeGreaterThanOrEqual(0);
        expect(r.x + r.w).toBeLessThanOrEqual(floor.building.w);
        expect(r.y + r.h).toBeLessThanOrEqual(floor.building.h);
      }
      for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++) {
          expect(rectsOverlap(rects[i]!.r, rects[j]!.r), `${rects[i]!.u.id} overlaps ${rects[j]!.u.id}`).toBe(false);
        }
      }
    }
  });

  it('has unique unit ids and a shop definition for every category', () => {
    const all = FLOORS.flatMap((f) => f.units.map((u) => u.id));
    expect(new Set(all).size).toBe(all.length);
    for (const c of CATEGORIES) {
      const shop = CATALOG.shops[c.id];
      expect(shop.items.length).toBeGreaterThanOrEqual(5);
      expect(shop.upgrades.length).toBeGreaterThanOrEqual(3);
      expect(shop.staff.length).toBeGreaterThanOrEqual(2);
      expect(shop.items.some((i) => i.unlockCost === 0)).toBe(true);
    }
  });
});

describe('save', () => {
  it('round-trips', () => {
    const state = createInitialState(CATALOG, 3);
    state.cash = 12345;
    const parsed = parseSave(serializeSave(createSave(state, 1000)));
    expect(parsed?.state.cash).toBe(12345);
    expect(parsed?.v).toBe(SAVE_VERSION);
    expect(parsed?.savedAt).toBe(1000);
  });

  it('migrates a version-1 save, keeping cash and time and restoring the units from content', () => {
    const v1 = JSON.stringify({
      v: 1,
      savedAt: 5,
      state: { mallName: 'OLD', cash: 777, gems: 3, rating: 4, tick: 123, rngState: 9, units: { A1: { id: 'A1' } } },
    });
    const parsed = parseSave(v1);
    expect(parsed).not.toBeNull();
    const state = parsed!.state;
    expect(state.cash).toBe(777);
    expect(state.tick).toBe(123);
    reconcileState(state, CATALOG);
    expect(state.units['F1-A1']?.status).toBe('owned');
    expect(state.floors['floor1']).toBe(true);
  });

  it('reconcile adds new content without touching what the player already has', () => {
    const state = createInitialState(CATALOG, 1);
    state.units['F1-A3'] = { ...state.units['F1-A3']!, status: 'leased', category: 'toys' };
    delete state.units['F1-A4'];
    reconcileState(state, CATALOG);
    expect(state.units['F1-A3']?.status).toBe('leased');
    expect(state.units['F1-A4']?.status).toBe('empty');
  });

  it('rejects corrupt, empty, wrong-shape and future-version data', () => {
    expect(parseSave(null)).toBeNull();
    expect(parseSave('')).toBeNull();
    expect(parseSave('{not json')).toBeNull();
    expect(parseSave('{"v":1}')).toBeNull();
    const future = createSave(createInitialState(CATALOG, 1), 0);
    expect(parseSave(JSON.stringify({ ...future, v: SAVE_VERSION + 1 }))).toBeNull();
  });
});

describe('formatShort', () => {
  it('abbreviates large numbers', () => {
    expect(formatShort(0)).toBe('0');
    expect(formatShort(999)).toBe('999');
    expect(formatShort(1234)).toBe('1.23K');
    expect(formatShort(14600)).toBe('14.6K');
    expect(formatShort(1_240_000)).toBe('1.24M');
    expect(formatShort(80_000)).toBe('80K');
    expect(formatShort(-5000)).toBe('-5K');
    expect(formatShort(3.4e9)).toBe('3.4B');
  });
});
