import { findCategory, findCuisine, findUnit, placementError } from './catalog';
import { Rng } from './rng';
import {
  itemsOf,
  makeShopState,
  managerOf,
  maxLevelFor,
  roundPrice,
  shopContext,
  staffSkillCost,
  upgradeCost,
} from './shop';
import { borrow, repay } from './bank';
import { goalValue } from './guide';
import { leaseTerms } from './location';
import { newLease, quitCost, vacate } from './leases';
import { cleanName } from './names';
import { buildCostFor, maxStaffFor, sizeMultiplier } from './sizing';
import { randomName, randomTenant } from './tenant';
import type { Tenant } from './tenant';
import type { Catalog, CategoryDef, CategoryId, GameState, UnitLayout, UnitSize, UnitState } from './types';

/**
 * Player actions. Each validates the rules, changes the state, and returns ok or a short reason the UI can show.
 * Pure TypeScript: no engine or DOM, so every rule is unit-tested.
 */
export type CommandResult = { ok: true } | { ok: false; reason: string };

const OK: CommandResult = { ok: true };
const fail = (reason: string): CommandResult => ({ ok: false, reason });
const money = (n: number): string => n.toLocaleString('en-US');

/** A fresh seed for a newly placed shop's generated interior (drawn from the game's seeded RNG, so it is saved). */
function newSeed(state: GameState): number {
  const rng = new Rng(state.rngState);
  const seed = rng.int(1, 2147483646);
  state.rngState = rng.state;
  return seed;
}

function shopUnit(state: GameState, unitId: string): UnitState | undefined {
  return state.units[unitId];
}

function ownedShop(state: GameState, catalog: Catalog, unitId: string) {
  const unit = shopUnit(state, unitId);
  if (!unit || unit.status !== 'owned' || !unit.category) return undefined;
  const shop = catalog.shops[unit.category];
  return { unit, shop };
}

export function unlockFloor(state: GameState, catalog: Catalog, floorId: string): CommandResult {
  const floor = catalog.floors.find((f) => f.id === floorId);
  if (!floor) return fail('Unknown floor');
  if (state.floors[floorId]) return fail('Floor already open');
  if (state.cash < floor.unlockCost) return fail(`Need ${money(floor.unlockCost)} to open ${floor.name}`);
  state.cash -= floor.unlockCost;
  state.floors[floorId] = true;
  return OK;
}

export function unlockUnit(state: GameState, catalog: Catalog, unitId: string): CommandResult {
  const found = findUnit(catalog, unitId);
  const unit = shopUnit(state, unitId);
  if (!found || !unit) return fail('Unknown unit');
  if (unit.status !== 'locked') return fail('Unit is already open');
  if (state.cash < found.unit.unlockCost) return fail(`Need ${money(found.unit.unlockCost)} to unlock`);
  state.cash -= found.unit.unlockCost;
  unit.status = 'empty';
  return OK;
}

type Fit = { error: CommandResult } | { unit: UnitState; cat: CategoryDef; layout: UnitLayout; cuisine?: string };

/** Can this shop type (and, for restaurants, this cuisine) go in this unit? */
function checkFits(state: GameState, catalog: Catalog, unitId: string, category: CategoryId, cuisineId?: string): Fit {
  const found = findUnit(catalog, unitId);
  const unit = shopUnit(state, unitId);
  const cat = findCategory(catalog, category);
  if (!found || !unit || !cat) return { error: fail('Unknown unit or shop type') };
  if (unit.status !== 'empty') return { error: fail('Unit is not empty') };
  const problem = placementError(cat, found.unit.size, found.floor, found.unit);
  if (problem) return { error: fail(problem) };
  if (cat.hasCuisine) {
    if (!findCuisine(catalog, cuisineId)) return { error: fail('Choose what kind of food it serves') };
    return { unit, cat, layout: found.unit, cuisine: cuisineId };
  }
  return { unit, cat, layout: found.unit };
}

/** Put a shop of a category (and cuisine) into a unit's state: its menu, upgrades and an empty crew. */
function fitOut(r: Exclude<Fit, { error: CommandResult }>, catalog: Catalog, category: CategoryId): void {
  r.unit.cuisine = r.cuisine;
  const menu = itemsOf(catalog, { category, cuisine: r.cuisine });
  Object.assign(r.unit, makeShopState(catalog.shops[category], menu));
}

/**
 * Lease the unit: you get the advance deposit now and the rent every month. The rent depends only on the unit's
 * location and size. Whoever rents it decides what to sell, so the tenant (shop type, cuisine, name) is random
 * unless a specific one is passed in.
 */
export function leaseUnit(
  state: GameState,
  catalog: Catalog,
  unitId: string,
  tenant?: CategoryId | (Pick<Tenant, 'category'> & Partial<Tenant>),
): CommandResult {
  const found = findUnit(catalog, unitId);
  const unit = shopUnit(state, unitId);
  if (!found || !unit) return fail('Unknown unit');
  if (unit.status !== 'empty') return fail('Unit is not empty');
  const seed = newSeed(state);
  const fixed = typeof tenant === 'string' ? { category: tenant } : tenant;
  const picked = fixed
    ? { cuisine: undefined, name: undefined, ...fixed }
    : randomTenant(catalog, found.floor, found.unit, seed);
  if (!picked) return fail('No tenant fits this unit');
  const r = checkFits(state, catalog, unitId, picked.category, picked.cuisine);
  if ('error' in r) return r.error;
  const { rent, deposit } = leaseTerms(catalog, found.floor, found.unit);
  state.cash += deposit;
  fitOut(r, catalog, picked.category);
  r.unit.status = 'leased';
  r.unit.category = picked.category;
  r.unit.seed = seed;
  r.unit.name = picked.name ?? randomName(picked.category, picked.cuisine, seed);
  r.unit.lease = newLease(catalog.balance, { rent, deposit }, seed);
  return OK;
}

/** Give a shop you own a name of your own. */
export function renameShop(state: GameState, catalog: Catalog, unitId: string, raw: string): CommandResult {
  const r = ownedShop(state, catalog, unitId);
  if (!r) return fail('Not your shop');
  const name = cleanName(raw);
  if (!name) return fail('Type a name first');
  r.unit.name = name;
  return OK;
}

/** Roll a new random name for a shop you own. */
export function shuffleName(state: GameState, catalog: Catalog, unitId: string): CommandResult {
  const r = ownedShop(state, catalog, unitId);
  if (!r || !r.unit.category) return fail('Not your shop');
  r.unit.name = randomName(r.unit.category, r.unit.cuisine, newSeed(state));
  return OK;
}

/** Cost to build your own shop: fit-out plus the first hire. */
export function openShopCost(catalog: Catalog, category: CategoryId, size: UnitSize): number {
  const cat = findCategory(catalog, category);
  const first = catalog.shops[category].staff[0];
  return (cat ? buildCostFor(cat, size) : 0) + (first?.hireCost ?? 0);
}

/** Build and run the shop yourself: big upfront cost, needs staff, but earns much more than rent. */
export function openShop(
  state: GameState,
  catalog: Catalog,
  unitId: string,
  category: CategoryId,
  cuisine?: string,
): CommandResult {
  const r = checkFits(state, catalog, unitId, category, cuisine);
  if ('error' in r) return r.error;
  const cost = openShopCost(catalog, category, r.layout.size);
  if (state.cash < cost) return fail(`Need ${money(cost)} to build`);
  state.cash -= cost;
  fitOut(r, catalog, category);
  r.unit.status = 'owned';
  r.unit.category = category;
  r.unit.seed = newSeed(state);
  r.unit.name = randomName(category, cuisine, r.unit.seed);
  r.unit.lease = undefined;
  const first = catalog.shops[category].staff[0];
  if (first) r.unit.staff[first.id] = { count: 1, level: 1 };
  return OK;
}

/** End a lease early: repay the whole advance deposit and lose one more month of rent as the exit penalty. */
export function endLease(state: GameState, catalog: Catalog, unitId: string): CommandResult {
  const unit = shopUnit(state, unitId);
  if (!unit || unit.status !== 'leased' || !unit.lease) return fail('Unit is not leased');
  const cost = quitCost(catalog.balance, unit.lease);
  if (state.cash < cost) return fail(`Need ${money(cost)} (deposit and penalty) to end the lease`);
  state.cash -= cost;
  vacate(unit);
  return OK;
}

/** Close your own shop: a share of the build cost comes back. */
export function closeShop(state: GameState, catalog: Catalog, unitId: string): CommandResult {
  const r = ownedShop(state, catalog, unitId);
  if (!r) return fail('Unit is not an owned shop');
  const cat = findCategory(catalog, r.unit.category);
  const size = findUnit(catalog, unitId)?.unit.size ?? 'S';
  state.cash += Math.round((cat ? buildCostFor(cat, size) : 0) * catalog.balance.sellRefund);
  vacate(r.unit);
  return OK;
}

export function buyUpgrade(state: GameState, catalog: Catalog, unitId: string, upgradeId: string): CommandResult {
  const r = ownedShop(state, catalog, unitId);
  const def = r?.shop.upgrades.find((u) => u.id === upgradeId);
  if (!r || !def) return fail('Unknown upgrade');
  const level = r.unit.upgrades[upgradeId] ?? 0;
  if (level >= maxLevelFor(def, shopContext(catalog, r.unit))) return fail('Already at the maximum');
  const cat = findCategory(catalog, r.unit.category);
  const size = findUnit(catalog, unitId)?.unit.size ?? 'S';
  const cost = upgradeCost(def, level, catalog.balance, cat ? sizeMultiplier(cat, size) : 1);
  if (state.cash < cost) return fail(`Need ${money(cost)}`);
  state.cash -= cost;
  r.unit.upgrades[upgradeId] = level + 1;
  return OK;
}

export function hireStaff(state: GameState, catalog: Catalog, unitId: string, roleId: string): CommandResult {
  const r = ownedShop(state, catalog, unitId);
  const role = r?.shop.staff.find((s) => s.id === roleId);
  if (!r || !role) return fail('Unknown role');
  const current = r.unit.staff[roleId] ?? { count: 0, level: 1 };
  const cat = findCategory(catalog, r.unit.category);
  const size = findUnit(catalog, unitId)?.unit.size ?? 'S';
  const limit = maxStaffFor(role, cat ? sizeMultiplier(cat, size) : 1);
  if (current.count >= limit) return fail(`Max ${limit} ${role.name}s`);
  if (state.cash < role.hireCost) return fail(`Need ${money(role.hireCost)} to hire`);
  state.cash -= role.hireCost;
  r.unit.staff[roleId] = { count: current.count + 1, level: current.level };
  return OK;
}

export function upgradeStaff(state: GameState, catalog: Catalog, unitId: string, roleId: string): CommandResult {
  const r = ownedShop(state, catalog, unitId);
  const role = r?.shop.staff.find((s) => s.id === roleId);
  if (!r || !role) return fail('Unknown role');
  const current = r.unit.staff[roleId];
  if (!current || current.count === 0) return fail(`Hire a ${role.name} first`);
  if (current.level >= catalog.balance.staffMaxSkill) return fail('Already at max skill');
  const cost = staffSkillCost(role, current.level, catalog.balance);
  if (state.cash < cost) return fail(`Need ${money(cost)}`);
  state.cash -= cost;
  current.level += 1;
  return OK;
}

export function unlockItem(state: GameState, catalog: Catalog, unitId: string, itemId: string): CommandResult {
  const r = ownedShop(state, catalog, unitId);
  const def = r ? itemsOf(catalog, r.unit).find((i) => i.id === itemId) : undefined;
  if (!r || !def) return fail('Unknown item');
  const item = r.unit.items[itemId];
  if (item?.unlocked) return fail('Already unlocked');
  if (state.cash < def.unlockCost) return fail(`Need ${money(def.unlockCost)} to unlock`);
  state.cash -= def.unlockCost;
  r.unit.items[itemId] = { unlocked: true, mult: item?.mult ?? 1 };
  return OK;
}

/** Nudge an item's price up or down by one step (within the allowed range). */
export function adjustPrice(
  state: GameState,
  catalog: Catalog,
  unitId: string,
  itemId: string,
  direction: 1 | -1,
): CommandResult {
  const r = ownedShop(state, catalog, unitId);
  const item = r?.unit.items[itemId];
  if (!r || !item || !item.unlocked) return fail('Item not available');
  if (managerOf(r.unit)) return fail('The manager sets the prices here');
  const { priceMin, priceMax, priceStep } = catalog.balance;
  const next = roundPrice(Math.min(priceMax, Math.max(priceMin, item.mult + direction * priceStep)));
  if (next === item.mult) return fail(direction > 0 ? 'Highest price allowed' : 'Lowest price allowed');
  item.mult = next;
  return OK;
}

/** Borrow from the bank: the money arrives now (minus the fee) and a fixed payment is taken every payday. */
export function takeLoan(state: GameState, catalog: Catalog, amount: number, term: number): CommandResult {
  const problem = borrow(state, catalog, amount, term);
  return problem ? fail(problem) : OK;
}

/** Pay a loan off early. */
export function repayLoan(state: GameState, catalog: Catalog, loanId: number): CommandResult {
  const problem = repay(state, catalog, loanId);
  return problem ? fail(problem) : OK;
}

/** Collect the cash reward of a finished task (once). */
export function claimTask(state: GameState, catalog: Catalog, taskId: string): CommandResult {
  const goal = catalog.guide.goals.find((g) => g.id === taskId);
  if (!goal) return fail('Unknown task');
  if (state.claimed?.includes(taskId)) return fail('Reward already collected');
  if (goalValue(state, goal) < goal.target) return fail('Finish the task first');
  state.claimed = [...(state.claimed ?? []), taskId];
  state.cash += goal.reward;
  return OK;
}
