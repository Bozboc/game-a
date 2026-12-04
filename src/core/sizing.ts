import { UNIT_SIZE_PX } from './types';
import type { CategoryDef, StaffRoleDef, UnitSize } from './types';

/** Floor area of a unit size in world px². */
export function unitArea(size: UnitSize): number {
  const { w, h } = UNIT_SIZE_PX[size];
  return w * h;
}

/**
 * How much bigger a unit is than the smallest one the shop type is designed for.
 * A café in an M unit is ×1.5; a supermarket (designed for L) in an XL unit is ×1.78.
 * Rent, build cost, upgrade costs, capacity growth and staff limits all scale with it: big space = big rent = big capacity.
 */
export function sizeMultiplier(category: Pick<CategoryDef, 'minSize'>, size: UnitSize): number {
  return unitArea(size) / unitArea(category.minSize);
}

export function rentFor(category: CategoryDef, size: UnitSize): number {
  return Math.round(category.baseRent * sizeMultiplier(category, size));
}

export function buildCostFor(category: CategoryDef, size: UnitSize): number {
  return Math.round(category.buildCost * sizeMultiplier(category, size));
}

/** Bigger shops can employ more people. */
export function maxStaffFor(role: StaffRoleDef, mult: number): number {
  return Math.max(role.maxCount, Math.round(role.maxCount * mult));
}
