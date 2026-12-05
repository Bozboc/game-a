import { buildEconomy, expectedShopPerMin, monthlyFixed } from './economy';
import { SIM_MINUTES_PER_MONTH, timeScale } from './time';
import type { Catalog, GameState } from './types';

export interface OfflineResult {
  /** Away time that counts (capped), in real seconds. */
  seconds: number;
  /** Cash earned meanwhile (never negative). */
  amount: number;
}

/**
 * What the mall earned while the player was away (docs/02-economy.md §7): rent in full plus a share of the owned
 * shops' sales profit, with wages and upkeep already taken off the owned part. Away time beyond the cap is lost.
 * It only reads the mall: the caller adds `amount` to the cash.
 */
export function offlineEarnings(state: GameState, catalog: Catalog, awaySeconds: number): OfflineResult {
  const b = catalog.balance;
  if (!Number.isFinite(awaySeconds) || awaySeconds < b.offlineMinSeconds) return { seconds: 0, amount: 0 };
  const seconds = Math.min(awaySeconds, b.offlineCapHours * 3600);

  const snap = buildEconomy(state, catalog);
  let sales = 0;
  for (const s of snap.shops) sales += expectedShopPerMin(s, snap, b.groupSize);
  const fixed = monthlyFixed(state, catalog);
  const rentPerSimMin = fixed.rent / SIM_MINUTES_PER_MONTH;
  const ownedPerSimMin = sales - (fixed.salaries + fixed.maintenance) / SIM_MINUTES_PER_MONTH;
  const perSimMin = rentPerSimMin + b.offlineEfficiency * Math.max(0, ownedPerSimMin);

  // the model's "per minute" is per simulation minute; the game clock runs timeScale times faster than real time
  const amount = Math.max(0, Math.round(perSimMin * timeScale(b.monthMinutes) * (seconds / 60)));
  return { seconds, amount };
}
