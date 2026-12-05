import { buildEconomy, incomePerMinute } from './economy';
import { SIM_MINUTES_PER_MONTH } from './time';
import type { BankState, Balance, Catalog, GameState, Loan } from './types';

/**
 * The bank: loans for building and upgrading. The player borrows an amount over 6, 12 or 24 months and pays a fixed
 * amount every payday. How much the bank lends depends on how much the mall earns and on the credit score, which
 * rises with on-time payments and falls when a payment is missed. There is no game over: a missed payment costs a late
 * fee and credit, and negative cash is an overdraft with higher interest. Pure TypeScript.
 */
export type BankEvent =
  | { kind: 'missed'; loan: number; fee: number }
  | { kind: 'cleared'; loan: number }
  | { kind: 'overdraft'; interest: number };

/** The bank record, or a fresh one for a game that has never borrowed (does not change the state). */
export function bankOf(state: GameState, balance: Balance): BankState {
  return state.bank ?? { loans: [], credit: balance.creditStart, nextId: 1 };
}

/** The bank record, created on first use. */
export function ensureBank(state: GameState, balance: Balance): BankState {
  state.bank ??= { loans: [], credit: balance.creditStart, nextId: 1 };
  return state.bank;
}

export function creditLabel(credit: number): string {
  return credit >= 80 ? 'Excellent' : credit >= 60 ? 'Good' : credit >= 40 ? 'Fair' : 'Poor';
}

export function totalDebt(bank: BankState): number {
  return bank.loans.reduce((sum, l) => sum + l.balance, 0);
}

/** Payments the bank takes at the next payday (a loan's last payment may be smaller). */
export function monthlyDue(bank: BankState | undefined): number {
  if (!bank) return 0;
  return bank.loans.reduce((sum, l) => sum + Math.min(l.payment, Math.ceil(l.balance * (1 + l.rate))), 0);
}

/** Interest per month for a loan of `termIndex` (credit makes it cheaper). */
export function loanRate(balance: Balance, credit: number, term: number): number {
  const i = Math.max(0, balance.bankTermOptions.indexOf(term));
  return balance.bankRate + (balance.bankTermExtra[i] ?? 0) + (1 - credit / 100) * balance.bankCreditRate;
}

/** Fixed payment that clears `amount` in `term` months at monthly interest `rate`. */
export function paymentFor(amount: number, rate: number, term: number): number {
  if (rate <= 0) return Math.ceil(amount / term);
  return Math.ceil((amount * rate) / (1 - Math.pow(1 + rate, -term)));
}

export interface LoanOffer {
  term: number;
  rate: number;
  payment: number;
  fee: number;
  /** All the interest and the fee over the life of the loan. */
  cost: number;
}

export function offerFor(balance: Balance, credit: number, amount: number, term: number): LoanOffer {
  const rate = loanRate(balance, credit, term);
  const payment = paymentFor(amount, rate, term);
  const fee = Math.round(amount * balance.bankFee);
  return { term, rate, payment, fee, cost: payment * term - amount + fee };
}

/** Net income per month before loan payments (sales profit + rent − wages − upkeep), from the money model. */
export function monthlyIncome(state: GameState, catalog: Catalog): number {
  return incomePerMinute(state, catalog, buildEconomy(state, catalog)) * SIM_MINUTES_PER_MONTH;
}

/** The most the bank would have outstanding with you: earnings × months × a credit factor, never under the minimum. */
export function borrowLimit(state: GameState, catalog: Catalog): number {
  const b = catalog.balance;
  const credit = bankOf(state, b).credit;
  const base = Math.max(b.bankMinLimit, monthlyIncome(state, catalog) * b.bankLimitMonths);
  return Math.floor((base * (0.6 + 0.8 * (credit / 100))) / 1000) * 1000;
}

/** How much more you can borrow right now. */
export function availableCredit(state: GameState, catalog: Catalog): number {
  const debt = totalDebt(bankOf(state, catalog.balance));
  return Math.max(0, Math.floor((borrowLimit(state, catalog) - debt) / 1000) * 1000);
}

/** Take out a loan: the money arrives now (minus the fee). Returns a reason if it is refused. */
export function borrow(state: GameState, catalog: Catalog, amount: number, term: number): string | null {
  const b = catalog.balance;
  const bank = ensureBank(state, b);
  if (!b.bankTermOptions.includes(term)) return 'The bank does not offer that length';
  if (bank.loans.length >= b.bankMaxLoans) return `You can have at most ${b.bankMaxLoans} loans`;
  if (amount < b.bankMinLoan) return `The smallest loan is ${b.bankMinLoan.toLocaleString('en-US')}`;
  if (amount > availableCredit(state, catalog)) return 'That is more than the bank will lend you';
  const offer = offerFor(b, bank.credit, amount, term);
  const loan: Loan = {
    id: bank.nextId++,
    principal: amount,
    balance: amount,
    rate: offer.rate,
    payment: offer.payment,
    left: term,
    term,
  };
  bank.loans.push(loan);
  state.cash += amount - offer.fee;
  return null;
}

/** Pay a loan off now: you owe only the balance (the interest is paid month by month). */
export function repay(state: GameState, catalog: Catalog, loanId: number): string | null {
  const bank = state.bank;
  const loan = bank?.loans.find((l) => l.id === loanId);
  if (!bank || !loan) return 'Unknown loan';
  if (state.cash < loan.balance) return `Need ${loan.balance.toLocaleString('en-US')} to pay this loan off`;
  state.cash -= loan.balance;
  bank.loans = bank.loans.filter((l) => l.id !== loanId);
  bank.credit = Math.min(100, bank.credit + catalog.balance.creditPayoff);
  return null;
}

/**
 * Payday for the bank, after rent and wages: take each loan's payment, or add a late fee and unpaid interest to the
 * loan if there is not enough cash; then charge overdraft interest on negative cash. Returns the events and the total paid.
 */
export function settleBank(state: GameState, catalog: Catalog): { events: BankEvent[]; paid: number } {
  const b = catalog.balance;
  const events: BankEvent[] = [];
  let paid = 0;
  const bank = state.bank;
  if (bank) {
    for (const loan of [...bank.loans]) {
      const interest = Math.round(loan.balance * loan.rate);
      const last = loan.left <= 1;
      const due = last ? loan.balance + interest : Math.min(loan.payment, loan.balance + interest);
      if (state.cash >= due) {
        state.cash -= due;
        paid += due;
        loan.balance = Math.max(0, loan.balance + interest - due);
        loan.left -= 1;
        bank.credit = Math.min(100, bank.credit + b.creditOnTime);
        if (loan.balance <= 0 || loan.left <= 0) {
          bank.loans = bank.loans.filter((l) => l.id !== loan.id);
          events.push({ kind: 'cleared', loan: loan.id });
        }
      } else {
        const fee = Math.round(due * b.bankLateFee);
        loan.balance += interest + fee;
        loan.late = (loan.late ?? 0) + 1;
        bank.credit = Math.max(0, bank.credit - b.creditMissed);
        events.push({ kind: 'missed', loan: loan.id, fee });
      }
    }
  }
  if (state.cash < 0) {
    const interest = Math.ceil(-state.cash * b.overdraftRate);
    state.cash -= interest;
    paid += interest;
    events.push({ kind: 'overdraft', interest });
  }
  return { events, paid };
}
