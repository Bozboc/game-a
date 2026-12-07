import { emptyLedger } from './economy';
import { findCategory, findUnit, placementError } from './catalog';
import { hashString } from './rng';
import { itemsOf, makeShopState } from './shop';
import { leaseTerms } from './location';
import { newLease } from './leases';
import { buildCostFor } from './sizing';
import { randomName } from './tenant';
import type { Catalog, CategoryId, GameState, UnitLayout, UnitState } from './types';

export function makeUnitState(layout: UnitLayout, catalog: Catalog): UnitState {
  const category = layout.initial.category;
  const base: UnitState = {
    id: layout.id,
    status: layout.initial.status,
    category,
    level: 1,
    seed: hashString(layout.id),
    items: {},
    upgrades: {},
    staff: {},
  };
  if (category) {
    Object.assign(base, makeShopState(catalog.shops[category as CategoryId]));
    const cat = catalog.categories.find((c) => c.id === category);
    const first = catalog.shops[category as CategoryId].staff[0];
    if (layout.initial.status === 'owned' && first) base.staff[first.id] = { count: 1, level: 1 };
    base.name = randomName(category, undefined, base.seed);
    const found = findUnit(catalog, layout.id);
    if (layout.initial.status === 'leased' && cat && found) {
      const { rent, deposit } = leaseTerms(catalog, found.floor, layout);
      base.lease = newLease(catalog.balance, { rent, deposit }, base.seed);
    }
  }
  return base;
}

/** Build a fresh game from the catalog. */
export function createInitialState(catalog: Catalog, seed: number): GameState {
  const state: GameState = {
    mallName: catalog.balance.mallName,
    cash: catalog.balance.startCash,
    rating: catalog.balance.startRating,
    tick: 0,
    rngState: seed >>> 0,
    floors: {},
    units: {},
    ledger: emptyLedger(1),
    lastReport: null,
    tutorial: { step: 0, done: false }, // new games get the tutorial; old saves have no field and skip it
  };
  reconcileState(state, catalog);
  return state;
}

/**
 * Make a loaded game match the current content: floors and units added in an update appear
 * (with their starting state); everything the player already has is left untouched.
 */
export function reconcileState(state: GameState, catalog: Catalog): void {
  const placed = new Set<string>();
  for (const floor of catalog.floors) {
    if (state.floors[floor.id] === undefined) state.floors[floor.id] = floor.unlockCost === 0;
    for (const u of floor.units) {
      placed.add(u.id);
      const existing = state.units[u.id];
      if (!existing) {
        state.units[u.id] = makeUnitState(u, catalog);
        continue;
      }
      // the rules may have changed since the save (restaurants moved to the food court…): move such shops out
      const cat = findCategory(catalog, existing.category);
      if (cat && (existing.status === 'owned' || existing.status === 'leased')) {
        if (placementError(cat, u.size, floor, u) !== null) {
          evict(state, existing, cat.buildCost, u.size, catalog);
        } else if (!existing.name) {
          existing.name = randomName(cat.id, existing.cuisine, existing.seed);
        }
        if (cat.hasCuisine && !existing.cuisine && existing.category) {
          existing.cuisine = catalog.cuisines[0]?.id;
          Object.assign(existing, makeShopState(catalog.shops[cat.id], itemsOf(catalog, existing)));
        }
      }
    }
  }
  // units that no longer exist on the map: refund and drop them
  for (const id of Object.keys(state.units)) {
    if (placed.has(id)) continue;
    const gone = state.units[id];
    const cat = findCategory(catalog, gone?.category ?? null);
    if (gone && cat) evict(state, gone, cat.buildCost, 'S', catalog);
    delete state.units[id];
  }
}

/** Remove a shop that is no longer allowed: owners get the build cost back, a tenant leaves and the deposit is repaid. */
function evict(state: GameState, unit: UnitState, buildCost: number, size: UnitLayout['size'], catalog: Catalog): void {
  const cat = findCategory(catalog, unit.category);
  if (unit.status === 'owned') state.cash += cat ? buildCostFor(cat, size) : buildCost;
  if (unit.status === 'leased' && unit.lease) state.cash -= unit.lease.deposit;
  unit.status = 'empty';
  unit.category = null;
  unit.cuisine = undefined;
  unit.name = undefined;
  unit.items = {};
  unit.upgrades = {};
  unit.staff = {};
  unit.lease = undefined;
}
