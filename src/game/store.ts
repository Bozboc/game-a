import Phaser from 'phaser';
import type { CommandResult } from '../core/commands';
import type { Simulation } from '../core/simulation';
import type { Catalog, CategoryId, FloorLayout, GameState } from '../core/types';

/** What the bottom sheet is showing. null = the home overview. */
export type Sheet = { type: 'unit'; id: string } | { type: 'floor'; id: string } | null;
export type UnitTab = 'menu' | 'upgrades' | 'staff';

/** Heights (CSS px) of the footer area; the map camera fills the space between the HUD and the footer. */
export const FOOTER_HOME = 288;
export const FOOTER_UNIT = 372;
export const FOOTER_FLOOR = 250;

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
  pendingCuisine: { unitId: string; category: CategoryId; mode: 'lease' | 'own' } | null = null;

  constructor(
    readonly sim: Simulation,
    readonly catalog: Catalog,
    private readonly persist: () => void,
  ) {
    super();
  }

  get state(): GameState {
    return this.sim.state;
  }

  get floor(): FloorLayout {
    return this.catalog.floors.find((f) => f.id === this.floorId) ?? (this.catalog.floors[0] as FloorLayout);
  }

  get footerHeight(): number {
    if (!this.sheet) return FOOTER_HOME;
    return this.sheet.type === 'unit' ? FOOTER_UNIT : FOOTER_FLOOR;
  }

  /** Run a player command; saves and notifies on success, reports the reason on failure. */
  run(command: (state: GameState, catalog: Catalog) => CommandResult): CommandResult {
    const result = command(this.state, this.catalog);
    if (result.ok) {
      this.sim.rng.state = this.state.rngState; // commands may draw seeds; keep the simulation's stream in step
      this.sim.refreshEconomy();
      this.persist();
      this.emit('state');
    } else {
      this.emit('error', result.reason);
    }
    return result;
  }

  /** Ask which cuisine a new restaurant serves (or cancel with null). */
  pickCuisine(pending: GameStore['pendingCuisine']): void {
    this.pendingCuisine = pending;
    this.emit('tab');
  }

  setTab(tab: UnitTab): void {
    this.tab = tab;
    this.emit('tab');
  }

  /** Show a short message to the player (toast). */
  notify(message: string): void {
    this.emit('toast', message);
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
