import { emptyLedger } from './economy';
import { hashString } from './rng';
import { TICKS_PER_MONTH } from './time';
import type { GameState, UnitState } from './types';

/**
 * Save format. Bump SAVE_VERSION and add a migration whenever GameState changes shape.
 * Old saves must always load (YouTube Playables certification requires it).
 */
export const SAVE_VERSION = 4;

export interface SaveData {
  v: number;
  savedAt: number;
  state: GameState;
}

type Json = Record<string, unknown>;

/**
 * migrations[n] converts a version-n save into version n+1.
 * v1 → v2: shops gained menus/upgrades/staff and the mall gained floors. Units are cleared so the game
 * re-adds them from the current content (see reconcileState); cash, gems, time and rating carry over.
 */
const migrations: Record<number, (data: Json) => Json> = {
  1: (data) => {
    const old = isObject(data.state) ? data.state : {};
    return { ...data, v: 2, state: { ...old, floors: {}, units: {} } };
  },
  // v2 → v3: every shop gets a seed for its generated interior (derived from its id, so it is stable).
  2: (data) => {
    const old = isObject(data.state) ? data.state : {};
    const units: Record<string, unknown> = {};
    for (const [id, u] of Object.entries(isObject(old.units) ? old.units : {})) {
      units[id] = isObject(u) ? { ...u, seed: hashString(id) } : u;
    }
    return { ...data, v: 3, state: { ...old, units } };
  },
};

// v3 → v4: the money model arrived; the month in progress starts a fresh ledger.
migrations[3] = (data) => {
  const old = isObject(data.state) ? data.state : {};
  const tick = typeof old.tick === 'number' ? old.tick : 0;
  return {
    ...data,
    v: 4,
    state: { ...old, ledger: emptyLedger(Math.floor(tick / TICKS_PER_MONTH) + 1), lastReport: null },
  };
};

export function createSave(state: GameState, savedAt: number): SaveData {
  return { v: SAVE_VERSION, savedAt, state: structuredClone(state) };
}

export function serializeSave(save: SaveData): string {
  return JSON.stringify(save);
}

/** Returns null for anything unusable (corrupt JSON, wrong shape, newer-than-known version). */
export function parseSave(raw: string | null | undefined): SaveData | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObject(data) || typeof data.v !== 'number' || data.v < 1 || data.v > SAVE_VERSION) return null;

  let current: Json = data;
  for (let v = data.v; v < SAVE_VERSION; v++) {
    const step = migrations[v];
    if (!step) return null;
    current = step(current);
  }
  return isSaveData(current) ? current : null;
}

function isObject(x: unknown): x is Json {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

function isUnitState(x: unknown): x is UnitState {
  return (
    isObject(x) &&
    typeof x.id === 'string' &&
    typeof x.level === 'number' &&
    typeof x.seed === 'number' &&
    (x.category === null || typeof x.category === 'string') &&
    (x.status === 'locked' || x.status === 'empty' || x.status === 'leased' || x.status === 'owned') &&
    isObject(x.items) &&
    isObject(x.upgrades) &&
    isObject(x.staff)
  );
}

function isSaveData(x: Json): x is Json & SaveData {
  const s = x.state;
  return (
    typeof x.v === 'number' &&
    typeof x.savedAt === 'number' &&
    isObject(s) &&
    typeof s.mallName === 'string' &&
    Number.isFinite(s.cash) &&
    Number.isFinite(s.gems) &&
    Number.isFinite(s.rating) &&
    Number.isFinite(s.tick) &&
    Number.isFinite(s.rngState) &&
    isObject(s.ledger) &&
    isObject(s.floors) &&
    Object.values(s.floors).every((f) => typeof f === 'boolean') &&
    isObject(s.units) &&
    Object.values(s.units).every(isUnitState)
  );
}
