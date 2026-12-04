import { doorPoint } from './layout';
import { unitArea } from './sizing';
import type { Catalog, FloorLayout, UnitLayout } from './types';

/**
 * Rent depends on where the unit is, not on who rents it: how close its door is to the way in (the entrance on the
 * ground floor, the escalator above), whether it fronts the atrium, which floor it is on, and how big it is.
 * Whoever leases the unit decides what to sell, so the rent never mentions a shop type.
 */
export type LocationTier = 'Prime' | 'Good' | 'Standard' | 'Quiet';

export interface LeaseTerms {
  rent: number;
  deposit: number;
  /** 0.7 (back corner) … ~2 (right by the entrance). */
  factor: number;
  tier: LocationTier;
}

interface Pt {
  x: number;
  y: number;
}

/** The point shoppers arrive at: the entrance door, or the escalator on upper floors. */
export function arrivalPoint(floor: FloorLayout): Pt {
  if (floor.entrance) return { x: floor.entrance.x + floor.entrance.w / 2, y: floor.entrance.y };
  const lift = floor.props.find((p) => p.key === 'escalator');
  if (lift) return { x: lift.x + lift.w / 2, y: lift.y + lift.w / 2 };
  return { x: floor.width / 2, y: floor.building.h / 2 };
}

/** The atrium / seating hall: shops fronting it are seen by everyone. */
function plaza(floor: FloorLayout): Pt | null {
  const zone = floor.zones?.[0];
  if (zone) return { x: zone.x + zone.w / 2, y: zone.y + zone.h / 2 };
  const p = floor.props.find((q) => q.key === 'fountain' || q.key === 'kids-area');
  return p ? { x: p.x + p.w / 2, y: p.y + p.w / 2 } : null;
}

const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

export function locationFactor(floor: FloorLayout, unit: UnitLayout): number {
  const door = doorPoint(unit);
  const near = 1 - Math.min(1, dist(door, arrivalPoint(floor)) / 760); // 1 at the door, 0 far away
  let factor = 0.7 + 1.0 * near;
  const p = plaza(floor);
  if (p && dist(door, p) < (floor.zones?.length ? 200 : 170)) factor += 0.2; // fronts the atrium: high visibility
  return factor * (floor.rentMult ?? 1);
}

export function locationTier(factor: number): LocationTier {
  return factor >= 1.45 ? 'Prime' : factor >= 1.1 ? 'Good' : factor >= 0.8 ? 'Standard' : 'Quiet';
}

export function leaseTerms(catalog: Catalog, floor: FloorLayout, unit: UnitLayout): LeaseTerms {
  const factor = locationFactor(floor, unit);
  const rent = Math.round((catalog.balance.rentPerS * (unitArea(unit.size) / unitArea('S')) * factor) / 10) * 10;
  return { rent, deposit: rent * catalog.balance.depositMonths, factor, tier: locationTier(factor) };
}
