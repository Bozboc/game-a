import { Rng } from './rng';
import type { Balance, Catalog, GameState, Lease, UnitState } from './types';

/**
 * Rental agreements. The player is the landlord: a tenant pays an advance deposit (3 months of rent) and rent each
 * month for the length of the agreement (2, 3, 6, 11, 12, 24 months…).
 *  - When the term ends the tenant leaves and the deposit is repaid in full.
 *  - If you end it early you repay the deposit and lose one more month of rent (the exit penalty).
 *  - A tenant may cancel early: they give two months' notice (and keep paying rent), then leave and forfeit one
 *    month of rent out of their deposit.
 * Pure TypeScript.
 */
export type LeaseEvent =
  | { kind: 'expired'; unitId: string; name: string; refund: number }
  | { kind: 'notice'; unitId: string; name: string; months: number }
  | { kind: 'left'; unitId: string; name: string; refund: number; kept: number };

/** Agreements saved before terms existed count as a year, with the full year to run. */
const LEGACY_MONTHS = 12;

/** The length a new tenant asks for: fixed for a seed. */
export function pickTerm(balance: Balance, seed: number): number {
  const options = balance.leaseTermOptions;
  const rng = new Rng((seed ^ 0x9e3779b1) >>> 0);
  return options[rng.int(0, options.length - 1)] ?? LEGACY_MONTHS;
}

export function newLease(balance: Balance, terms: { rent: number; deposit: number }, seed: number): Lease {
  const months = pickTerm(balance, seed);
  return { rent: terms.rent, deposit: terms.deposit, months, left: months };
}

export function monthsOf(lease: Lease): { months: number; left: number } {
  const months = lease.months ?? LEGACY_MONTHS;
  return { months, left: lease.left ?? months };
}

/** What it costs you to end the agreement now: the deposit back plus the exit penalty. */
export function quitCost(balance: Balance, lease: Lease): number {
  return lease.deposit + lease.rent * balance.quitPenaltyMonths;
}

/** The rent a cancelling tenant forfeits, and what is left of their deposit for them. */
export function tenantPenalty(balance: Balance, lease: Lease): number {
  return Math.min(lease.deposit, lease.rent * balance.tenantPenaltyMonths);
}

/** Empty the unit: the tenant (or owner's shop) is gone. */
export function vacate(unit: UnitState): void {
  unit.status = 'empty';
  unit.category = null;
  unit.cuisine = undefined;
  unit.name = undefined;
  unit.items = {};
  unit.upgrades = {};
  unit.staff = {};
  unit.lease = undefined;
}

/** End of a month, after the rent is collected: count the term down and let agreements end or tenants give notice. */
export function settleLeases(state: GameState, catalog: Catalog, rng: Rng): LeaseEvent[] {
  const b = catalog.balance;
  const events: LeaseEvent[] = [];
  for (const unit of Object.values(state.units)) {
    const lease = unit.lease;
    if (unit.status !== 'leased' || !lease) continue;
    const name = unit.name ?? 'The tenant';
    const left = monthsOf(lease).left - 1;
    lease.months = monthsOf(lease).months;
    lease.left = left;
    if (lease.notice !== undefined) lease.notice -= 1;

    if (left <= 0) {
      state.cash -= lease.deposit;
      events.push({ kind: 'expired', unitId: unit.id, name, refund: lease.deposit });
      vacate(unit);
    } else if (lease.notice !== undefined && lease.notice <= 0) {
      const kept = tenantPenalty(b, lease);
      state.cash -= lease.deposit - kept;
      events.push({ kind: 'left', unitId: unit.id, name, refund: lease.deposit - kept, kept });
      vacate(unit);
    } else if (lease.notice === undefined && left > b.noticeMonths && rng.chance(b.tenantCancelChance)) {
      lease.notice = b.noticeMonths;
      events.push({ kind: 'notice', unitId: unit.id, name, months: b.noticeMonths });
    }
  }
  return events;
}
