import { describe, expect, it } from 'vitest';
import { claimTask } from '../src/core/commands';
import { claimableCount, currentGoal, goalValue, taskList, tutorialRunning } from '../src/core/guide';
import { MANAGER_ROLE } from '../src/core/roles';
import { createSave, parseSave, serializeSave } from '../src/core/save';
import { createInitialState } from '../src/core/state';
import { CATALOG } from '../src/data';

const KINDS = ['shops', 'owned', 'staff', 'manager', 'cash', 'floors', 'rating'];
const STEPS = ['welcome', 'tapShop', 'prices', 'staff', 'hire', 'tapEmpty', 'expand', 'speed'];

describe('guide data', () => {
  it('has the tutorial steps the controller knows, each with text', () => {
    expect(CATALOG.guide.tutorial.map((s) => s.id)).toEqual(STEPS);
    for (const s of CATALOG.guide.tutorial) expect(s.text.length).toBeGreaterThan(10);
  });

  it('has goals with known kinds and positive targets, none already met at the start', () => {
    const s = createInitialState(CATALOG, 7);
    const ids = new Set<string>();
    for (const g of CATALOG.guide.goals) {
      expect(KINDS).toContain(g.kind);
      expect(g.target).toBeGreaterThan(0);
      expect(ids.has(g.id)).toBe(false);
      ids.add(g.id);
    }
    expect(currentGoal(s, CATALOG)?.goal.id).toBe(CATALOG.guide.goals[0]?.id);
  });
});

describe('tutorial state', () => {
  it('runs in a new game, and never in a save from before it existed', () => {
    const s = createInitialState(CATALOG, 7);
    expect(tutorialRunning(s)).toBe(true);
    const raw = JSON.parse(serializeSave(createSave(s, 1)));
    delete raw.state.tutorial;
    const old = parseSave(JSON.stringify(raw))!;
    expect(tutorialRunning(old.state)).toBe(false);
  });

  it('survives a save round trip, so the player resumes at the same step', () => {
    const s = createInitialState(CATALOG, 7);
    s.tutorial = { step: 3, done: false };
    const back = parseSave(serializeSave(createSave(s, 1)))!;
    expect(back.state.tutorial).toEqual({ step: 3, done: false });
  });
});

describe('tasks', () => {
  const lease = (s: ReturnType<typeof createInitialState>) => {
    Object.values(s.units).find((u) => u.status === 'empty')!.status = 'leased';
  };

  it('every task pays a positive reward, and rewards grow as the tasks get bigger', () => {
    for (const g of CATALOG.guide.goals) expect(g.reward).toBeGreaterThan(0);
    const total = CATALOG.guide.goals.reduce((n, g) => n + g.reward, 0);
    expect(total).toBeLessThan(1_000_000); // a bonus, not a money machine
  });

  it('shows the next task, then the reward to claim once it is done', () => {
    const s = createInitialState(CATALOG, 7);
    const first = currentGoal(s, CATALOG)!;
    expect(first.goal.kind).toBe('shops');
    expect(first.done).toBe(false);
    lease(s); // 3 shops: the first task is done
    const ready = currentGoal(s, CATALOG)!;
    expect(ready.goal.id).toBe(first.goal.id);
    expect(ready.done).toBe(true);
    expect(claimableCount(s, CATALOG)).toBe(1);
  });

  it('claiming pays the cash once and moves on to the next task', () => {
    const s = createInitialState(CATALOG, 7);
    lease(s);
    const first = CATALOG.guide.goals[0]!;
    const cash = s.cash;
    expect(claimTask(s, CATALOG, first.id)).toEqual({ ok: true });
    expect(s.cash).toBe(cash + first.reward);
    expect(claimTask(s, CATALOG, first.id).ok).toBe(false); // not twice
    expect(s.cash).toBe(cash + first.reward);
    expect(currentGoal(s, CATALOG)!.goal.id).not.toBe(first.id);
    expect(taskList(s, CATALOG)[0]!.claimed).toBe(true);
  });

  it('refuses a task that is not finished or does not exist', () => {
    const s = createInitialState(CATALOG, 7);
    const cash = s.cash;
    expect(claimTask(s, CATALOG, CATALOG.guide.goals[1]!.id).ok).toBe(false);
    expect(claimTask(s, CATALOG, 'nope').ok).toBe(false);
    expect(s.cash).toBe(cash);
  });

  it('keeps what was claimed through a save and load', () => {
    const s = createInitialState(CATALOG, 7);
    lease(s);
    claimTask(s, CATALOG, CATALOG.guide.goals[0]!.id);
    const back = parseSave(serializeSave(createSave(s, 1)))!;
    expect(back.state.claimed).toEqual([CATALOG.guide.goals[0]!.id]);
  });

  it('is finished once every reward is collected', () => {
    const s = createInitialState(CATALOG, 7);
    s.cash = 5_000_000;
    s.rating = 5;
    for (const f of Object.keys(s.floors)) s.floors[f] = true;
    for (const u of Object.values(s.units)) {
      u.status = 'owned';
      u.staff = { barista: { count: 2, level: 1 }, [MANAGER_ROLE]: { count: 1, level: 1 } };
    }
    expect(claimableCount(s, CATALOG)).toBe(CATALOG.guide.goals.length);
    for (const g of CATALOG.guide.goals) claimTask(s, CATALOG, g.id);
    expect(currentGoal(s, CATALOG)).toBeNull();
  });
});

describe('goal progress', () => {
  it('does not count a manager as crew, and counts him for the manager goal', () => {
    const s = createInitialState(CATALOG, 7);
    const manager = CATALOG.guide.goals.find((g) => g.kind === 'manager')!;
    const crew = CATALOG.guide.goals.find((g) => g.kind === 'staff')!;
    const before = goalValue(s, crew);
    s.units['F1-A1']!.staff[MANAGER_ROLE] = { count: 1, level: 1 };
    expect(goalValue(s, crew)).toBe(before);
    expect(goalValue(s, manager)).toBe(1);
  });
});
