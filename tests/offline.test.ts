import { describe, expect, it } from 'vitest';
import { offlineEarnings } from '../src/core/offline';
import { createInitialState } from '../src/core/state';
import { SIM_MINUTES_PER_MONTH, timeScale } from '../src/core/time';
import { CATALOG } from '../src/data';

const B = CATALOG.balance;
const fresh = () => createInitialState(CATALOG, 5);

describe('month length', () => {
  it('a month is balance.monthMinutes of real time at normal speed', () => {
    expect(SIM_MINUTES_PER_MONTH).toBe(5);
    expect(B.monthMinutes).toBe(3);
    // 5 simulation minutes pass in 3 real minutes
    expect(timeScale(B.monthMinutes) * B.monthMinutes).toBeCloseTo(SIM_MINUTES_PER_MONTH, 9);
    expect(timeScale(0)).toBe(1); // a broken value never freezes or explodes the clock
  });
});

describe('offline earnings', () => {
  it('pays nothing for a short break', () => {
    expect(offlineEarnings(fresh(), CATALOG, B.offlineMinSeconds - 1)).toEqual({ seconds: 0, amount: 0 });
    expect(offlineEarnings(fresh(), CATALOG, -500).amount).toBe(0);
    expect(offlineEarnings(fresh(), CATALOG, Number.NaN).amount).toBe(0);
  });

  it('pays in proportion to the time away, up to the cap', () => {
    const s = fresh();
    const hour = offlineEarnings(s, CATALOG, 3600);
    const half = offlineEarnings(s, CATALOG, 1800);
    expect(hour.amount).toBeGreaterThan(0);
    expect(hour.amount / half.amount).toBeCloseTo(2, 1);

    const cap = offlineEarnings(s, CATALOG, B.offlineCapHours * 3600);
    const week = offlineEarnings(s, CATALOG, 7 * 24 * 3600);
    expect(week.seconds).toBe(B.offlineCapHours * 3600);
    expect(week.amount).toBe(cap.amount); // away time past the cap earns nothing more
  });

  it('pays nothing when there is no shop, and never negative', () => {
    const s = fresh();
    for (const u of Object.values(s.units)) if (u.status === 'owned' || u.status === 'leased') u.status = 'empty';
    expect(offlineEarnings(s, CATALOG, 3600).amount).toBe(0);
  });

  it('does not pay anything itself (the caller adds the cash)', () => {
    const s = fresh();
    const cash = s.cash;
    const units = JSON.stringify(s.units);
    offlineEarnings(s, CATALOG, 3600);
    expect(s.cash).toBe(cash);
    expect(JSON.stringify(s.units)).toBe(units);
  });
});
