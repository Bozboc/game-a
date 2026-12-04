import { SIZE_ORDER } from './types';
import type { Catalog, CategoryDef, CategoryId, Cuisine, FloorLayout, UnitLayout, UnitSize } from './types';

export function findCategory(catalog: Catalog, id: string | null): CategoryDef | undefined {
  return id ? catalog.categories.find((c) => c.id === id) : undefined;
}

export function findUnit(catalog: Catalog, unitId: string): { unit: UnitLayout; floor: FloorLayout } | undefined {
  for (const floor of catalog.floors) {
    const unit = floor.units.find((u) => u.id === unitId);
    if (unit) return { unit, floor };
  }
  return undefined;
}

export function findCuisine(catalog: Catalog, id: string | undefined): Cuisine | undefined {
  return id ? catalog.cuisines.find((c) => c.id === id) : undefined;
}

/** Why a shop type cannot go in a unit (wrong size, restaurant outside the food court…), or null if it can. */
export function placementError(
  category: CategoryDef,
  size: UnitSize,
  floor?: FloorLayout,
  unit?: UnitLayout,
): string | null {
  if (SIZE_ORDER.indexOf(category.minSize) > SIZE_ORDER.indexOf(size)) {
    return `${category.name} needs a ${category.minSize} unit or bigger`;
  }
  if (floor && category.foodCourtOnly && !floor.foodCourt) return `${category.name}s only open in the food court`;
  if (unit?.only && !unit.only.includes(category.id as CategoryId))
    return 'Only food shops fit in the food court stalls';
  return null;
}

/** Categories that fit a unit. Pass the floor and unit to apply the food-court rules too. */
export function eligibleCategories(
  catalog: Catalog,
  size: UnitSize,
  floor?: FloorLayout,
  unit?: UnitLayout,
): CategoryDef[] {
  return catalog.categories.filter((c) => placementError(c, size, floor, unit) === null);
}
