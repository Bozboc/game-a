import { eligibleCategories } from './catalog';
import { generateShopName } from './names';
import { Rng } from './rng';
import type { Catalog, CategoryId, FloorLayout, UnitLayout } from './types';

export interface Tenant {
  category: CategoryId;
  cuisine?: string;
  name: string;
}

/**
 * Whoever leases a unit decides what to sell there, so from the owner's side the tenant is random: any shop type that
 * fits the unit (and the food-court rules), with a random name (and a random cuisine for a restaurant).
 * Deterministic for a seed, so a saved shop never changes its mind.
 */
export function randomTenant(catalog: Catalog, floor: FloorLayout, unit: UnitLayout, seed: number): Tenant | null {
  const rng = new Rng(seed);
  const options = eligibleCategories(catalog, unit.size, floor, unit);
  const category = options[rng.int(0, options.length - 1)];
  if (!category) return null;
  const cuisine = category.hasCuisine ? catalog.cuisines[rng.int(0, catalog.cuisines.length - 1)]?.id : undefined;
  return { category: category.id, ...(cuisine ? { cuisine } : {}), name: generateShopName(category.id, cuisine, rng) };
}

/** A fresh random name for an existing shop. */
export function randomName(category: CategoryId, cuisine: string | undefined, seed: number): string {
  return generateShopName(category, cuisine, new Rng(seed));
}
