import Phaser from 'phaser';
import { classify, snapshot } from '../core/changes';
import type { Change } from '../core/changes';
import type { CommandResult } from '../core/commands';
import { formatShort } from '../core/format';
import { availableCredit } from '../core/bank';
import type { BankEvent } from '../core/bank';
import type { LeaseEvent } from '../core/leases';
import { lossAlerts } from '../core/market';
import type { LossAlert } from '../core/market';
import type { Simulation } from '../core/simulation';
import { audio } from './audio';
import type { Catalog, CategoryId, FloorLayout, GameState } from '../core/types';

/** What the bottom sheet is showing. null = the home overview. */
export type Sheet = { type: 'unit'; id: string } | { type: 'floor'; id: string } | { type: 'bank' } | null;
export type UnitTab = 'menu' | 'supply' | 'upgrades' | 'staff';

/** Heights (CSS px) of the footer area; the map camera fills the space between the HUD and the footer. */
export const FOOTER_HOME = 226;
export const FOOTER_UNIT = 404;
export const FOOTER_FLOOR = 250;
export const FOOTER_BANK = 470;

/**
 * Shared view state + command runner for the map scene and the UI scene.
 * Events: 'state' (game data changed), 'sheet' (bottom sheet opened/closed), 'floor' (floor switched),
 * 'error' (a command was refused; payload = reason).
 */
export class GameStore extends Phaser.Events.EventEmitter {
  floorId = 'floor1';
  sheet: Sheet = null;
  tab: UnitTab = 'menu';
  /** Remembered scroll offsets so lists keep their place when the sheet redraws after a purchase. */
  scroll: Record<string, number> = {};
  /** A restaurant is being set up: the player has chosen lease/build and now picks the cuisine. */
  pendingCuisine: { unitId: string; category: CategoryId; mode: 'own' } | null = null;

  /** How much the player is about to borrow (bank sheet). */
  bankAmount = 0;

  constructor(
    readonly sim: Simulation,
    readonly catalog: Catalog,
    private readonly persist: () => void,
  ) {
    super();
    sim.on((e) => {
      if (e.type === 'Leases') this.onLeaseEvents(e.events);
      if (e.type === 'Bank') this.onBankEvents(e.events);
    });
  }

  /** The bank took a payment, a payment was missed, or negative cash was charged interest. */
  private onBankEvents(events: BankEvent[]): void {
    for (const ev of events) {
      if (ev.kind === 'missed') {
        audio.sfx('alert');
        this.notify(`Missed a loan payment: late fee ${formatShort(ev.fee)}, credit down`);
      } else if (ev.kind === 'overdraft') {
        audio.sfx('alert');
        this.notify(`Overdraft: ${formatShort(ev.interest)} interest on negative cash`);
      } else {
        this.notify('Loan paid off');
      }
    }
    this.sim.refreshEconomy();
    this.persist();
    this.emit('state');
  }

  /** A tenant's agreement ended, or they gave notice or left early: tell the player and refresh the map and sheets. */
  private onLeaseEvents(events: LeaseEvent[]): void {
    for (const ev of events) {
      if (ev.kind === 'notice') {
        audio.sfx('alert');
        this.notify(`${ev.name} will leave in ${ev.months} months`);
      } else if (ev.kind === 'left') {
        audio.sfx('spend');
        this.notify(`${ev.name} left early: you kept ${formatShort(ev.kept)}, deposit back ${formatShort(ev.refund)}`);
      } else {
        audio.sfx('spend');
        this.notify(`${ev.name}'s agreement ended: deposit ${formatShort(ev.refund)} repaid`);
      }
    }
    this.sim.refreshEconomy();
    this.persist();
    this.emit('state');
  }

  get state(): GameState {
    return this.sim.state;
  }

  get floor(): FloorLayout {
    return this.catalog.floors.find((f) => f.id === this.floorId) ?? (this.catalog.floors[0] as FloorLayout);
  }

  get footerHeight(): number {
    if (!this.sheet) return FOOTER_HOME;
    if (this.sheet.type === 'bank') return FOOTER_BANK;
    return this.sheet.type === 'unit' ? FOOTER_UNIT : FOOTER_FLOOR;
  }

  /** Run a player command; saves and notifies on success, reports the reason on failure. */
  run(command: (state: GameState, catalog: Catalog) => CommandResult): CommandResult {
    const before = snapshot(this.state);
    const result = command(this.state, this.catalog);
    if (result.ok) {
      const change = classify(before, snapshot(this.state));
      this.playChange(change);
      if (change !== 'none') this.emit('fx', change);
      this.sim.rng.state = this.state.rngState; // commands may draw seeds; keep the simulation's stream in step
      this.sim.refreshEconomy();
      this.persist();
      this.emit('state');
    } else {
      audio.sfx('error');
      this.emit('error', result.reason);
    }
    return result;
  }

  private playChange(change: Change): void {
    if (change !== 'none') audio.sfx(change);
  }

  /** Switch music or effects on/off; remembered in the save. */
  setSound(kind: 'music' | 'sfx', on: boolean): void {
    this.state.settings = { music: true, sfx: true, ...this.state.settings, [kind]: on };
    audio.setEnabled(this.state.settings.music, this.state.settings.sfx);
    this.persist();
    this.emit('settings');
  }

  /** Ask which cuisine a new restaurant serves (or cancel with null). */
  pickCuisine(pending: GameStore['pendingCuisine']): void {
    this.pendingCuisine = pending;
    this.emit('tab');
  }

  /** Products of your shops that currently sell below cost. */
  alerts(): LossAlert[] {
    return lossAlerts(this.catalog, this.state);
  }

  /** Open a shop's menu tab (used by the alert list). */
  openMenu(unitId: string): void {
    const found = this.catalog.floors.find((f) => f.units.some((u) => u.id === unitId));
    if (found && found.id !== this.floorId) this.selectFloor(found.id);
    this.openUnit(unitId);
  }

  setTab(tab: UnitTab): void {
    this.tab = tab;
    this.emit('tab');
  }

  /** Show a short message to the player (toast). */
  notify(message: string): void {
    this.emit('toast', message);
  }

  /** Open the bank, starting with half of what it would lend. */
  openBank(): void {
    const room = availableCredit(this.state, this.catalog);
    this.bankAmount = Math.max(this.catalog.balance.bankMinLoan, Math.round(room / 2 / 1000) * 1000);
    this.sheet = { type: 'bank' };
    this.pendingCuisine = null;
    this.emit('sheet');
  }

  setBankAmount(amount: number): void {
    this.bankAmount = amount;
    this.emit('state');
  }

  openUnit(id: string): void {
    this.sheet = { type: 'unit', id };
    this.pendingCuisine = null;
    this.tab = 'menu';
    this.emit('sheet');
  }

  closeSheet(): void {
    this.pendingCuisine = null;
    if (!this.sheet) return;
    this.sheet = null;
    this.emit('sheet');
  }

  /** Switch floor; a floor that is still closed opens its purchase sheet instead. */
  selectFloor(id: string): void {
    if (!this.state.floors[id]) {
      this.sheet = { type: 'floor', id };
      this.emit('sheet');
      return;
    }
    if (id === this.floorId && !this.sheet) return;
    this.floorId = id;
    this.sheet = null;
    this.emit('floor');
    this.emit('sheet');
  }
}
