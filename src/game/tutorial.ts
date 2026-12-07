import { MANAGER_ROLE } from '../core/roles';
import { tutorialRunning } from '../core/guide';
import type { TutorialStepDef } from '../core/types';
import type { GameStore } from './store';

/** Steps that wait for the player to press "Got it"; every other step finishes when the player does the real thing. */
const MANUAL = new Set(['welcome', 'prices', 'speed']);

const shopCount = (store: GameStore): number =>
  Object.values(store.state.units).filter((u) => u.status === 'owned' || u.status === 'leased').length;

const crewCount = (store: GameStore): number =>
  Object.values(store.state.units)
    .filter((u) => u.status === 'owned')
    .reduce(
      (n, u) => n + Object.entries(u.staff).reduce((m, [role, s]) => (role === MANAGER_ROLE ? m : m + s.count), 0),
      0,
    );

/**
 * The first-play tutorial: a coach card plus a pulsing ring, one step at a time. A step ends when the player does
 * what it asks (open the café, hire someone, lease a unit…), so it never blocks the game and cannot get stuck.
 * Progress lives in the save (`state.tutorial`), so closing the app resumes where the player left off.
 * Text and order are data (src/data/guide.json); only the conditions are here.
 */
export class Tutorial {
  private entry = { shops: 0, crew: 0 };
  private enteredStep = -1;

  constructor(private readonly store: GameStore) {}

  get running(): boolean {
    return tutorialRunning(this.store.state);
  }

  get index(): number {
    return this.store.state.tutorial?.step ?? 0;
  }

  get total(): number {
    return this.store.catalog.guide.tutorial.length;
  }

  get step(): TutorialStepDef | null {
    return this.running ? (this.store.catalog.guide.tutorial[this.index] ?? null) : null;
  }

  /** The current step only needs a tap on "Got it". */
  get manual(): boolean {
    return !!this.step && MANUAL.has(this.step.id);
  }

  /** Label of the card's button. */
  get nextLabel(): string {
    return this.index >= this.total - 1 ? "Let's play!" : 'Got it';
  }

  private ownedUnit(): string | null {
    const f = this.store.floor.units.find((u) => this.store.state.units[u.id]?.status === 'owned');
    return f?.id ?? null;
  }

  private emptyUnit(): string | null {
    const f = this.store.floor.units.find((u) => this.store.state.units[u.id]?.status === 'empty');
    return f?.id ?? null;
  }

  /** The unit on the map the step points at (a ring is drawn around it), if any. */
  get hintUnit(): string | null {
    const { sheet } = this.store;
    switch (this.step?.id) {
      case 'tapShop':
        return this.ownedUnit();
      case 'staff':
      case 'hire':
        return sheet?.type === 'unit' ? null : this.ownedUnit();
      case 'tapEmpty':
        return this.emptyUnit();
      case 'expand':
        return sheet?.type === 'unit' ? null : this.emptyUnit();
      default:
        return null;
    }
  }

  /** The button (see Ui.tags) the step points at, if any. */
  get hintTag(): string | null {
    const { sheet, tab } = this.store;
    switch (this.step?.id) {
      case 'staff':
        return sheet?.type === 'unit' ? 'tab-staff' : null;
      case 'hire':
        return sheet?.type === 'unit' ? (tab === 'staff' ? 'hire' : 'tab-staff') : null;
      case 'expand':
        return 'lease';
      case 'speed':
        return 'speed';
      default:
        return null;
    }
  }

  /** Called every frame: notice when the player has done what the step asks, and move on. */
  update(): void {
    const step = this.step;
    if (!step) return;
    if (this.enteredStep !== this.index) {
      this.enteredStep = this.index;
      this.entry = { shops: shopCount(this.store), crew: crewCount(this.store) };
    }
    const { sheet, tab, state } = this.store;
    const unit = sheet?.type === 'unit' ? state.units[sheet.id] : undefined;
    let done = false;
    switch (step.id) {
      case 'tapShop':
        done = unit?.status === 'owned';
        break;
      case 'staff':
        done = unit?.status === 'owned' && tab === 'staff';
        break;
      case 'hire':
        done = crewCount(this.store) > this.entry.crew;
        break;
      case 'tapEmpty':
        done = unit?.status === 'empty';
        break;
      case 'expand':
        done = shopCount(this.store) > this.entry.shops;
        break;
      default:
        break; // manual steps wait for next()
    }
    if (done) this.next();
  }

  /** Move to the next step (or finish after the last). */
  next(): void {
    const t = this.store.state.tutorial;
    if (!t || t.done) return;
    if (t.step + 1 >= this.total) {
      this.finish();
      return;
    }
    t.step += 1;
    this.store.saveNow();
    this.store.emit('tutorial');
  }

  /** Close the tutorial for good (finished or skipped). */
  finish(): void {
    const t = this.store.state.tutorial;
    if (!t || t.done) return;
    t.done = true;
    this.store.saveNow();
    this.store.emit('tutorial');
  }
}
