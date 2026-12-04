import type { GameState } from './types';

/** A cheap summary of the game, to tell what a player action did (used to choose sounds and effects). */
export interface Snapshot {
  cash: number;
  owned: number;
  leased: number;
  /** Units that are not locked, and floors that are open. */
  open: number;
  floors: number;
}

export type Change = 'build' | 'lease' | 'unlock' | 'spend' | 'cash' | 'none';

export function snapshot(state: GameState): Snapshot {
  let owned = 0;
  let leased = 0;
  let open = 0;
  for (const u of Object.values(state.units)) {
    if (u.status === 'owned') owned++;
    if (u.status === 'leased') leased++;
    if (u.status !== 'locked') open++;
  }
  return { cash: state.cash, owned, leased, open, floors: Object.values(state.floors).filter(Boolean).length };
}

/** What happened between two snapshots, most notable first. */
export function classify(before: Snapshot, after: Snapshot): Change {
  if (after.owned > before.owned) return 'build';
  if (after.leased > before.leased) return 'lease';
  if (after.open > before.open || after.floors > before.floors) return 'unlock';
  if (after.cash < before.cash - 0.5) return 'spend';
  if (after.cash > before.cash + 0.5) return 'cash';
  return 'none';
}
