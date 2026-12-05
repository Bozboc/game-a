import { buildEconomy, incomePerMinute, settleMonth, shopTick, updateRatings } from './economy';
import type { EconomySnapshot, Tokens, VisitInfo } from './economy';
import { monthlyDue, settleBank } from './bank';
import type { BankEvent } from './bank';
import { settleLeases } from './leases';
import type { LeaseEvent } from './leases';
import { reviewPrices } from './manager';
import type { PriceChange } from './manager';
import { lossAlerts, stepMarket } from './market';
import type { PriceMove } from './market';
import { Rng } from './rng';
import { dayOf, monthOf, SIM_MINUTES_PER_MONTH, TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_SECOND } from './time';
import type { Catalog, GameState, Ledger } from './types';

export type SimEvent =
  | { type: 'DayEnded'; day: number; month: number }
  | { type: 'MonthEnded'; month: number; report: Ledger }
  | { type: 'MarketUpdated'; moves: PriceMove[]; newLosses: number }
  | { type: 'Leases'; events: LeaseEvent[] }
  | { type: 'Bank'; events: BankEvent[] }
  | { type: 'Prices'; changes: PriceChange[] }
  | ({ type: 'Visit' } & VisitInfo);
export type SimListener = (event: SimEvent) => void;

/** If the app was frozen (tab hidden, debugger), drop the backlog instead of fast-forwarding thousands of ticks. */
const MAX_TICKS_PER_ADVANCE = 20;
const EPSILON = 1e-6;

/**
 * Fixed-timestep simulation: the renderer calls advance(dt) every frame; the world only changes in whole ticks
 * (10 per second), so behaviour does not depend on frame rate. Pure TypeScript — no engine, no DOM.
 */
export class Simulation {
  readonly rng: Rng;
  private accumulator = 0;
  private listeners: SimListener[] = [];

  private snap: EconomySnapshot | null = null;
  private tokens: Tokens = {};
  /** Each owned shop's recent share of customers served (1 = nobody turned away). Runtime only. */
  readonly service: Record<string, number> = {};
  /** Steady-state income per minute (sales profit + rent − wages − upkeep), refreshed once a second. */
  incomePerMin = 0;

  /** Without a catalog the clock still runs but no money moves (used by the clock tests). */
  constructor(
    readonly state: GameState,
    private readonly catalog?: Catalog,
  ) {
    this.rng = new Rng(state.rngState);
    this.refreshEconomy();
  }

  /** Recompute who earns what; call after anything that changes shops (commands do this via the store). */
  refreshEconomy(): void {
    if (!this.catalog) return;
    this.snap = buildEconomy(this.state, this.catalog);
    this.incomePerMin =
      incomePerMinute(this.state, this.catalog, this.snap) - monthlyDue(this.state.bank) / SIM_MINUTES_PER_MONTH; // loan payments too
  }

  on(listener: SimListener): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  /** Advance by real seconds. Returns how many ticks ran. */
  advance(dtSeconds: number): number {
    this.accumulator += Math.max(0, dtSeconds) * TICKS_PER_SECOND;
    let ran = 0;
    // EPSILON: 600 frames of 1/60 s must make exactly 100 ticks despite floating-point rounding.
    while (this.accumulator >= 1 - EPSILON && ran < MAX_TICKS_PER_ADVANCE) {
      this.accumulator = Math.max(0, this.accumulator - 1);
      this.tick();
      ran++;
    }
    if (ran === MAX_TICKS_PER_ADVANCE) this.accumulator = 0;
    return ran;
  }

  /** Fraction (0..1) of the way to the next tick; lets the renderer interpolate movement. */
  get alpha(): number {
    return this.accumulator;
  }

  tick(): void {
    const s = this.state;
    s.tick += 1;

    if (this.catalog && s.tick % (TICKS_PER_DAY * this.catalog.balance.marketDays) === 0)
      this.updateMarket(this.catalog);
    if (this.catalog && this.snap) {
      if (s.tick % TICKS_PER_SECOND === 0) {
        updateRatings(s, this.catalog, this.service);
        this.refreshEconomy();
      }
      for (const v of shopTick(s, this.catalog, this.snap, this.tokens, this.rng, this.service))
        this.emit({ type: 'Visit', ...v });
    }
    s.rngState = this.rng.state;

    if (s.tick % TICKS_PER_DAY === 0) {
      this.emit({ type: 'DayEnded', day: dayOf(s.tick - 1), month: monthOf(s.tick - 1) });
    }
    if (s.tick % TICKS_PER_MONTH === 0) {
      const report = this.catalog ? settleMonth(s, this.catalog) : undefined;
      const leaseEvents = this.catalog ? settleLeases(s, this.catalog, this.rng) : [];
      const bank = this.catalog ? settleBank(s, this.catalog) : undefined;
      if (report && bank) report.bank = bank.paid;
      if (report) this.refreshEconomy();
      if (leaseEvents.length > 0) this.emit({ type: 'Leases', events: leaseEvents });
      if (bank && bank.events.length > 0) this.emit({ type: 'Bank', events: bank.events });
      this.emit({ type: 'MonthEnded', month: monthOf(s.tick - 1), report: report ?? s.ledger });
    }
  }

  /** A new market period: ingredient prices move, and the player hears about products that now sell at a loss. */
  private updateMarket(catalog: Catalog): void {
    const before = new Set(lossAlerts(catalog, this.state).map((a) => `${a.unitId}/${a.itemId}`));
    const moves = stepMarket(this.state, catalog, this.rng);
    const repriced = reviewPrices(this.state, catalog, this.service); // managers answer the new costs first
    this.refreshEconomy();
    if (repriced.length > 0) this.emit({ type: 'Prices', changes: repriced });
    const newLosses = lossAlerts(catalog, this.state).filter((a) => !before.has(`${a.unitId}/${a.itemId}`)).length;
    this.emit({ type: 'MarketUpdated', moves, newLosses });
  }

  private emit(event: SimEvent): void {
    for (const l of this.listeners) l(event);
  }
}
