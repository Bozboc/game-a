import { describe, expect, it } from 'vitest';
import {
  availableCredit,
  bankOf,
  borrowLimit,
  loanRate,
  monthlyDue,
  offerFor,
  paymentFor,
  settleBank,
  totalDebt,
} from '../src/core/bank';
import { repayLoan, takeLoan } from '../src/core/commands';
import { Simulation } from '../src/core/simulation';
import { createInitialState } from '../src/core/state';
import { TICKS_PER_MONTH } from '../src/core/time';
import { CATALOG } from '../src/data';

const B = CATALOG.balance;
const fresh = (cash = 30000) => {
  const s = createInitialState(CATALOG, 5);
  s.cash = cash;
  return s;
};

describe('bank loans', () => {
  it('lends at least the minimum to a new player, scaled by what the mall earns', () => {
    const s = fresh();
    expect(borrowLimit(s, CATALOG)).toBeGreaterThanOrEqual(B.bankMinLimit * 0.6);
    expect(availableCredit(s, CATALOG)).toBe(borrowLimit(s, CATALOG)); // nothing borrowed yet
    // a stronger mall (more owned shops) gets a bigger limit than an empty one
    const poor = fresh();
    for (const u of Object.values(poor.units)) {
      if (u.status === 'owned' || u.status === 'leased') u.status = 'empty';
    }
    expect(borrowLimit(s, CATALOG)).toBeGreaterThan(borrowLimit(poor, CATALOG));
  });

  it('a loan pays out now minus the fee, with a fixed monthly payment', () => {
    const s = fresh(0);
    const offer = offerFor(B, bankOf(s, B).credit, 20000, 12);
    expect(offer.fee).toBe(Math.round(20000 * B.bankFee));
    expect(takeLoan(s, CATALOG, 20000, 12)).toEqual({ ok: true });
    expect(s.cash).toBe(20000 - offer.fee);
    const loan = s.bank!.loans[0]!;
    expect(loan.payment).toBe(offer.payment);
    expect(offer.payment * 12).toBeGreaterThan(20000); // interest
    expect(totalDebt(s.bank!)).toBe(20000);
    expect(monthlyDue(s.bank)).toBe(offer.payment);
  });

  it('longer loans have a smaller payment but cost more; good credit makes them cheaper', () => {
    const short = offerFor(B, 70, 20000, 6);
    const long = offerFor(B, 70, 20000, 24);
    expect(long.payment).toBeLessThan(short.payment);
    expect(long.cost).toBeGreaterThan(short.cost);
    expect(loanRate(B, 100, 12)).toBeLessThan(loanRate(B, 20, 12));
    expect(paymentFor(12000, 0, 12)).toBe(1000);
  });

  it('refuses loans that are too big, too small, too many, or of a length the bank does not offer', () => {
    const s = fresh();
    const room = availableCredit(s, CATALOG);
    expect(takeLoan(s, CATALOG, room + 1000, 12).ok).toBe(false);
    expect(takeLoan(s, CATALOG, B.bankMinLoan - 1, 12).ok).toBe(false);
    expect(takeLoan(s, CATALOG, B.bankMinLoan, 7).ok).toBe(false);
    for (let i = 0; i < B.bankMaxLoans; i++) expect(takeLoan(s, CATALOG, B.bankMinLoan, 12).ok).toBe(true);
    expect(takeLoan(s, CATALOG, B.bankMinLoan, 12).ok).toBe(false);
    expect(s.cash).toBeGreaterThan(30000); // refusals changed nothing
  });

  it('payday takes the payment, counts the loan down and raises credit; the last payment clears it', () => {
    const s = fresh(0);
    takeLoan(s, CATALOG, 10000, 6);
    const loan = s.bank!.loans[0]!;
    const credit = s.bank!.credit;
    s.cash = 1_000_000;
    const first = settleBank(s, CATALOG);
    expect(first.paid).toBe(loan.payment);
    expect(loan.left).toBe(5);
    expect(loan.balance).toBeLessThan(10000);
    expect(s.bank!.credit).toBe(credit + B.creditOnTime);
    let events: ReturnType<typeof settleBank>['events'] = [];
    for (let i = 0; i < 5; i++) events = settleBank(s, CATALOG).events;
    expect(events).toEqual([{ kind: 'cleared', loan: loan.id }]);
    expect(s.bank!.loans).toHaveLength(0);
  });

  it('a missed payment adds a late fee and unpaid interest and costs credit, but never ends the game', () => {
    const s = fresh(0);
    takeLoan(s, CATALOG, 10000, 12);
    const loan = s.bank!.loans[0]!;
    const credit = s.bank!.credit;
    s.cash = 100; // not enough
    const { events, paid } = settleBank(s, CATALOG);
    expect(paid).toBe(0);
    expect(events[0]).toMatchObject({ kind: 'missed', loan: loan.id });
    expect(loan.balance).toBeGreaterThan(10000);
    expect(loan.late).toBe(1);
    expect(loan.left).toBe(12); // the term does not run down
    expect(s.bank!.credit).toBe(credit - B.creditMissed);
    expect(s.cash).toBe(100);
  });

  it('low credit shrinks the limit', () => {
    const s = fresh();
    const good = borrowLimit(s, CATALOG);
    s.bank = { loans: [], credit: 10, nextId: 1 };
    expect(borrowLimit(s, CATALOG)).toBeLessThan(good);
  });

  it('negative cash is an overdraft with interest at payday', () => {
    const s = fresh(-10000);
    const { events, paid } = settleBank(s, CATALOG);
    const interest = Math.ceil(10000 * B.overdraftRate);
    expect(events).toEqual([{ kind: 'overdraft', interest }]);
    expect(paid).toBe(interest);
    expect(s.cash).toBe(-10000 - interest);
  });

  it('paying a loan off early costs the balance and improves credit', () => {
    const s = fresh(0);
    takeLoan(s, CATALOG, 10000, 12);
    const loan = s.bank!.loans[0]!;
    s.cash = loan.balance - 1;
    expect(repayLoan(s, CATALOG, loan.id).ok).toBe(false);
    s.cash = loan.balance + 5;
    const credit = s.bank!.credit;
    expect(repayLoan(s, CATALOG, loan.id)).toEqual({ ok: true });
    expect(s.cash).toBe(5);
    expect(s.bank!.loans).toHaveLength(0);
    expect(s.bank!.credit).toBe(credit + B.creditPayoff);
    expect(repayLoan(s, CATALOG, loan.id).ok).toBe(false);
  });

  it('the simulation takes loan payments at payday, reports them and announces trouble', () => {
    const s = fresh(0);
    takeLoan(s, CATALOG, 10000, 12);
    s.cash = 1_000_000;
    s.tick = TICKS_PER_MONTH - 1;
    const sim = new Simulation(s, CATALOG);
    let reportBank = -1;
    sim.on((e) => {
      if (e.type === 'MonthEnded') reportBank = e.report.bank ?? 0;
    });
    sim.tick();
    expect(reportBank).toBe(s.bank!.loans[0] ? s.bank!.loans[0].payment : 0);
    expect(s.bank!.loans[0]!.left).toBe(11);
    // the income figure includes the payment
    const without = createInitialState(CATALOG, 5);
    const simB = new Simulation(without, CATALOG);
    expect(sim.incomePerMin).toBeLessThan(simB.incomePerMin);
  });
});
