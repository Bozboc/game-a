import { MANAGER_ROLE } from './roles';
import type { Catalog, GameState, GoalDef } from './types';

/** How far the player is towards a goal: `value` out of `goal.target`. */
export function goalValue(state: GameState, goal: GoalDef): number {
  const units = Object.values(state.units);
  switch (goal.kind) {
    case 'shops':
      return units.filter((u) => u.status === 'owned' || u.status === 'leased').length;
    case 'owned':
      return units.filter((u) => u.status === 'owned').length;
    case 'staff':
      return units
        .filter((u) => u.status === 'owned')
        .reduce(
          (n, u) => n + Object.entries(u.staff).reduce((m, [role, s]) => (role === MANAGER_ROLE ? m : m + s.count), 0),
          0,
        );
    case 'manager':
      return units.filter((u) => u.status === 'owned' && (u.staff[MANAGER_ROLE]?.count ?? 0) > 0).length;
    case 'cash':
      return Math.max(0, Math.floor(state.cash));
    case 'floors':
      return Object.values(state.floors).filter(Boolean).length;
    case 'rating':
      return state.rating;
  }
}

export interface TaskStatus {
  goal: GoalDef;
  value: number;
  /** Target reached. */
  done: boolean;
  /** Reward already collected. */
  claimed: boolean;
}

/** Every task in order, with progress and whether its reward was collected. */
export function taskList(state: GameState, catalog: Catalog): TaskStatus[] {
  const claimed = new Set(state.claimed ?? []);
  return catalog.guide.goals.map((goal) => {
    const value = goalValue(state, goal);
    return { goal, value, done: value >= goal.target, claimed: claimed.has(goal.id) };
  });
}

/** How many tasks are finished and waiting for the player to collect the reward. */
export function claimableCount(state: GameState, catalog: Catalog): number {
  return taskList(state, catalog).filter((t) => t.done && !t.claimed).length;
}

/** What the strip under the cash shows: a reward to collect first, otherwise the first task not yet done (null = all collected). */
export function currentGoal(state: GameState, catalog: Catalog): TaskStatus | null {
  const list = taskList(state, catalog);
  return list.find((t) => t.done && !t.claimed) ?? list.find((t) => !t.done) ?? null;
}

/** True while the first-play tutorial should show (new games only; saves without the field never show it). */
export function tutorialRunning(state: GameState): boolean {
  return state.tutorial !== undefined && !state.tutorial.done;
}
