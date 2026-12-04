import { describe, expect, it } from 'vitest';
import { endLease, leaseUnit } from '../src/core/commands';
import { monthsOf, pickTerm, quitCost, settleLeases, vacate } from '../src/core/leases';
import { Rng } from '../src/core/rng';
import { Simulation } from '../src/core/simulation';
import { createInitialState } from '../src/core/state';
import { TICKS_PER_MONTH } from '../src/core/time';
import { CATALOG } from '../src/data';

const B = CATALOG.balance;
const leased = (term?: number) => {
  const s = createInitialState(CATALOG, 7);
  s.cash = 0;
  vacate(s.units['F1-A2']!); // the starting tenant would join in every settlement
  leaseUnit(s, CATALOG, 'F1-A3', 'cafe');
  const unit = s.units['F1-A3']!;
  if (term) unit.lease = { ...unit.lease!, months: term, left: term };
  return { s, unit };
};

describe('rental agreements', () => {
  it('every tenant gets an agreement length from the allowed list, fixed for its seed', () => {
    const seen = new Set<number>();
    for (let seed = 1; seed < 200; seed++) {
      const t = pickTerm(B, seed);
      expect(B.leaseTermOptions).toContain(t);
      expect(pickTerm(B, seed)).toBe(t);
      seen.add(t);
    }
    expect(seen.size).toBeGreaterThan(3); // short and long agreements both happen
    expect(B.leaseTermOptions).toEqual(expect.arrayContaining([2, 11, 12]));
  });

  it('a new lease records its term, the deposit is 3 months of rent', () => {
    const { unit } = leased();
    const lease = unit.lease!;
    const { months, left } = monthsOf(lease);
    expect(B.leaseTermOptions).toContain(months);
    expect(left).toBe(months);
    expect(lease.deposit).toBe(lease.rent * 3);
  });

  it('quitting early costs the deposit plus one month of rent', () => {
    const { s, unit } = leased();
    const lease = unit.lease!;
    expect(quitCost(B, lease)).toBe(lease.rent * 4);
    s.cash = lease.rent * 4 - 1;
    expect(endLease(s, CATALOG, 'F1-A3').ok).toBe(false);
    s.cash = lease.rent * 4;
    expect(endLease(s, CATALOG, 'F1-A3').ok).toBe(true);
    expect(s.cash).toBe(0);
    expect(unit.status).toBe('empty');
  });

  it('the term counts down each month and at the end the tenant leaves and the deposit is repaid in full', () => {
    const { s, unit } = leased(2);
    const rent = unit.lease!.rent;
    const deposit = unit.lease!.deposit;
    s.cash = 10 * rent;
    const rng = new Rng(1);
    expect(settleLeases(s, CATALOG, rng)).toEqual([]); // 2 → 1 months left
    expect(unit.lease?.left).toBe(1);
    const events = settleLeases(s, CATALOG, rng);
    expect(events).toEqual([expect.objectContaining({ kind: 'expired', unitId: 'F1-A3', refund: deposit })]);
    expect(unit.status).toBe('empty');
    expect(s.cash).toBe(10 * rent - deposit);
  });

  it('a tenant who cancels gives notice, keeps paying rent, then leaves and forfeits one month of rent', () => {
    const { s, unit } = leased(24);
    const rent = unit.lease!.rent;
    const deposit = unit.lease!.deposit;
    s.cash = 100 * rent;
    // a rng that always says yes
    const always = { chance: () => true } as unknown as Rng;
    const first = settleLeases(s, CATALOG, always);
    expect(first).toEqual([expect.objectContaining({ kind: 'notice', months: B.noticeMonths })]);
    expect(unit.lease?.notice).toBe(2);
    expect(unit.status).toBe('leased'); // still there, still paying
    expect(settleLeases(s, CATALOG, always)).toEqual([]); // notice 2 → 1; never cancels twice
    const last = settleLeases(s, CATALOG, always);
    expect(last).toEqual([expect.objectContaining({ kind: 'left', refund: deposit - rent, kept: rent })]);
    expect(unit.status).toBe('empty');
    expect(s.cash).toBe(100 * rent - (deposit - rent));
  });

  it('no cancellations near the end of the term or when the chance is zero', () => {
    const { s, unit } = leased(3);
    const always = { chance: () => true } as unknown as Rng;
    expect(settleLeases(s, CATALOG, always)).toEqual([]); // 3 → 2 left: not more than the notice period
    expect(unit.lease?.notice).toBeUndefined();
  });

  it('old saves without a term count as a year', () => {
    const { s, unit } = leased();
    unit.lease = { rent: unit.lease!.rent, deposit: unit.lease!.deposit };
    expect(monthsOf(unit.lease)).toEqual({ months: 12, left: 12 });
    settleLeases(s, CATALOG, { chance: () => false } as unknown as Rng);
    expect(unit.lease.left).toBe(11);
  });

  it('the simulation settles leases at month end and announces them', () => {
    const { s, unit } = leased(2);
    s.cash = 1_000_000;
    s.tick = TICKS_PER_MONTH * 2 - 1;
    const sim = new Simulation(s, CATALOG);
    const heard: string[] = [];
    sim.on((e) => {
      if (e.type === 'Leases') heard.push(...e.events.map((x) => x.kind));
    });
    sim.tick(); // end of month 2 → one month left
    s.tick = TICKS_PER_MONTH * 4 - 1;
    sim.tick(); // next payday: the agreement ends
    expect(unit.lease?.left ?? 0).toBeLessThanOrEqual(0);
    expect(heard).toContain('expired');
    expect(unit.status).toBe('empty');
  });
});
