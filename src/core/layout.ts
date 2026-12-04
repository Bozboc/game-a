import type { ShopPlan } from './shopgen';
import { UNIT_SIZE_PX } from './types';
import type { Facing, UnitLayout } from './types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function unitRect(u: UnitLayout): Rect {
  const s = UNIT_SIZE_PX[u.size];
  return { x: u.x, y: u.y, w: s.w, h: s.h };
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

const OUTWARD: Record<Facing, [number, number]> = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };

/**
 * Where a shopper stands to enter a unit: just outside its door, on the open concourse. There are no fixed
 * lanes: shoppers may walk anywhere that is not inside a shop, so only this point matters for pathfinding.
 * Without a generated plan (empty/locked units) the middle of the facing wall is used.
 */
export function doorPoint(u: UnitLayout, plan?: ShopPlan, reach = 26): { x: number; y: number } {
  const local = plan ? plan.door : defaultDoor(u);
  const [dx, dy] = OUTWARD[u.facing];
  return { x: u.x + local.x + dx * reach, y: u.y + local.y + dy * reach };
}

/** Door in the middle of the facing wall, used while a unit has no generated interior (empty/locked). */
export function defaultDoor(u: UnitLayout): { x: number; y: number; w: number } {
  const s = UNIT_SIZE_PX[u.size];
  return {
    x: u.facing === 'E' ? s.w : u.facing === 'W' ? 0 : s.w / 2,
    y: u.facing === 'S' ? s.h : u.facing === 'N' ? 0 : s.h / 2,
    w: 40,
  };
}
