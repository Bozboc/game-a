import { findCategory, findUnit } from './catalog';
import { MANAGER_ROLE } from './roles';
import { generateShopPlan } from './shopgen';
import { sizeMultiplier } from './sizing';
import type {
  Balance,
  Catalog,
  ItemDef,
  CategoryId,
  Facing,
  ItemState,
  ShopDef,
  StaffRoleDef,
  StaffState,
  UnitSize,
  UnitState,
  UpgradeDef,
} from './types';

/**
 * What a particular shop needs to price and describe its upgrades: how much bigger its unit is than the smallest
 * one the shop type is designed for, and the capacity of its generated layout.
 */
export interface ShopCtx {
  mult: number;
  /** What the unit can physically hold when fully fitted out (its generated layout). */
  capacity: number;
  /** What a new shop starts with: about half of that. */
  startCapacity: number;
  capacityUpgrade: string;
}

/** Cost of the next level of an upgrade (level = levels already bought). Bigger units cost more to upgrade. */
export function upgradeCost(def: UpgradeDef, level: number, balance: Balance, mult = 1): number {
  return Math.round(def.baseCost * mult * Math.pow(balance.upgradeGrowth, level));
}

/**
 * The stat an upgrade gives at a level, e.g. seats 11 → 17 → 23 or brew time 3.00s → 2.82s.
 * The capacity upgrade starts from the number of seats/shelves/machines in this shop's generated layout and each
 * level adds more in a bigger unit; other upgrades are the same for every shop of the type.
 */
export function upgradeValue(def: UpgradeDef, level: number, ctx?: ShopCtx): number {
  const max = upgradeMax(def, ctx);
  if (max !== undefined) {
    const start = upgradeStart(def, ctx);
    const levels = maxLevelFor(def, ctx);
    return start + Math.round(((max - start) * Math.min(level, levels)) / levels);
  }
  return def.mode === 'add' ? def.base + def.step * level : def.base * Math.pow(def.step, level);
}

/** Counts (seats, display slots, rooms…) have a physical maximum; speeds and percentages do not. */
export function isCountUpgrade(def: UpgradeDef): boolean {
  return def.mode === 'add' && def.unit === '';
}

/**
 * The most a count upgrade can reach in this shop. For the capacity upgrade it is what the unit can physically hold
 * (the generated layout filled with furniture), so a bigger unit has a higher ceiling; other counts scale with size.
 */
export function upgradeMax(def: UpgradeDef, ctx?: ShopCtx): number | undefined {
  if (!isCountUpgrade(def)) return undefined;
  if (ctx && def.id === ctx.capacityUpgrade) return ctx.capacity;
  return Math.max(def.base + 1, Math.round((def.base + def.step * def.maxLevel) * (ctx?.mult ?? 1)));
}

/** The count a shop starts with before any upgrade. */
export function upgradeStart(def: UpgradeDef, ctx?: ShopCtx): number {
  return ctx && def.id === ctx.capacityUpgrade ? ctx.startCapacity : def.base;
}

/** Number of upgrade levels: at most `maxLevel`, and never more than there are units left to add. */
export function maxLevelFor(def: UpgradeDef, ctx?: ShopCtx): number {
  const max = upgradeMax(def, ctx);
  if (max === undefined) return def.maxLevel;
  return Math.max(1, Math.min(def.maxLevel, Math.round(max - upgradeStart(def, ctx))));
}

export function formatUpgradeValue(def: UpgradeDef, level: number, ctx?: ShopCtx): string {
  const v = upgradeValue(def, level, ctx);
  return `${v.toFixed(isCountUpgrade(def) ? 0 : def.digits)}${def.unit}`;
}

export function staffSkillCost(role: StaffRoleDef, level: number, balance: Balance): number {
  return Math.round(role.upgradeCost * Math.pow(balance.staffSkillGrowth, level - 1));
}

/** Current selling price of an item after the player's multiplier. */
export function itemPrice(def: ItemDef, state: ItemState | undefined): number {
  return roundPrice(def.price * (state?.mult ?? 1));
}

export function roundPrice(price: number): number {
  return Math.round(price * 100) / 100;
}

export function formatPrice(price: number): string {
  return price >= 100 ? String(Math.round(price)) : price.toFixed(2).replace(/\.00$/, '');
}

/** The menu a unit sells: its cuisine's dishes for a restaurant, the shop type's items otherwise. */
export function itemsOf(catalog: Catalog, unit: Pick<UnitState, 'category' | 'cuisine'>): ItemDef[] {
  const cuisine = catalog.cuisines.find((c) => c.id === unit.cuisine);
  if (cuisine) return cuisine.items;
  return unit.category ? catalog.shops[unit.category].items : [];
}

/** Fresh per-shop state: starter items unlocked, all upgrades at level 0, no staff. */
export function makeShopState(
  shop: ShopDef,
  menu: ItemDef[] = shop.items,
): Pick<UnitState, 'items' | 'upgrades' | 'staff'> {
  const items: Record<string, ItemState> = {};
  for (const item of menu) items[item.id] = { unlocked: item.unlockCost === 0, mult: 1 };
  const upgrades: Record<string, number> = {};
  for (const u of shop.upgrades) upgrades[u.id] = 0;
  const staff: Record<string, StaffState> = {};
  return { items, upgrades, staff };
}

/** Average of the player's price multipliers over the unlocked items (1 = base prices). */
export function priceFactor(unit: UnitState): number {
  const unlocked = Object.values(unit.items).filter((i) => i.unlocked);
  if (unlocked.length === 0) return 1;
  return unlocked.reduce((sum, i) => sum + i.mult, 0) / unlocked.length;
}

/** The shop's manager (skill 1..max) if one is hired: he sets the prices. */
export function managerOf(unit: UnitState): StaffState | undefined {
  const m = unit.staff[MANAGER_ROLE];
  return m && m.count > 0 ? m : undefined;
}

/** Total monthly wage bill of a shop. */
export function monthlySalaries(shop: ShopDef, unit: UnitState): number {
  let total = 0;
  for (const role of shop.staff) {
    const s = unit.staff[role.id];
    if (s) total += role.salary * s.count * (1 + 0.25 * (s.level - 1));
  }
  return total;
}

const planCache = new Map<string, ReturnType<typeof generateShopPlan>>();

/** A shop's generated layout never changes, so compute it once (the economy asks for it every second). */
function cachedPlan(
  category: CategoryId,
  size: UnitSize,
  seed: number,
  facing: Facing,
): ReturnType<typeof generateShopPlan> {
  const key = `${category}|${size}|${seed}|${facing}`;
  let plan = planCache.get(key);
  if (!plan) {
    plan = generateShopPlan(category, size, seed, facing);
    if (planCache.size > 300) planCache.clear();
    planCache.set(key, plan);
  }
  return plan;
}

/** Build the pricing context for a placed shop (needs the layout to know its size, facing and generated capacity). */
export function shopContext(catalog: Catalog, unit: UnitState): ShopCtx | undefined {
  const found = findUnit(catalog, unit.id);
  const cat = findCategory(catalog, unit.category);
  if (!found || !cat || !unit.category) return undefined;
  const plan = cachedPlan(unit.category, found.unit.size, unit.seed, found.unit.facing);
  return {
    mult: sizeMultiplier(cat, found.unit.size),
    capacity: plan.capacity,
    startCapacity: Math.max(1, Math.round(plan.capacity * 0.55)),
    capacityUpgrade: catalog.shops[unit.category].capacityUpgrade,
  };
}

/** The shop's capacity today: its start plus what its capacity upgrades have added. */
export function currentCapacity(catalog: Catalog, unit: UnitState): number {
  const ctx = shopContext(catalog, unit);
  if (!ctx || !unit.category) return 0;
  const def = catalog.shops[unit.category].upgrades.find((u) => u.id === ctx.capacityUpgrade);
  return def ? upgradeValue(def, unit.upgrades[def.id] ?? 0, ctx) : ctx.capacity;
}
