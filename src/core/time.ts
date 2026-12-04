/** Game clock. See docs/02-economy.md: 10 s = 1 game-day, 5 min = 1 game-month. */
export const TICKS_PER_SECOND = 10;
export const SECONDS_PER_DAY = 10;
export const DAYS_PER_MONTH = 30;
export const TICKS_PER_DAY = TICKS_PER_SECOND * SECONDS_PER_DAY; // 100
export const TICKS_PER_MONTH = TICKS_PER_DAY * DAYS_PER_MONTH; // 3000

/** Day of the month, 1..30. */
export function dayOf(tick: number): number {
  return (Math.floor(tick / TICKS_PER_DAY) % DAYS_PER_MONTH) + 1;
}

/** Month number, starting at 1. */
export function monthOf(tick: number): number {
  return Math.floor(tick / TICKS_PER_MONTH) + 1;
}

/** Seconds until the next month settles. */
export function secondsToMonthEnd(tick: number): number {
  return (TICKS_PER_MONTH - (tick % TICKS_PER_MONTH)) / TICKS_PER_SECOND;
}
