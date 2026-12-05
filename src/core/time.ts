/**
 * Game clock. See docs/02-economy.md: in simulation time 10 s = 1 game-day and 5 min = 1 game-month.
 * The game runs this clock faster than the wall clock (`timeScale`), so a month takes `balance.monthMinutes` for real.
 */
export const TICKS_PER_SECOND = 10;
export const SECONDS_PER_DAY = 10;
export const DAYS_PER_MONTH = 30;
export const TICKS_PER_DAY = TICKS_PER_SECOND * SECONDS_PER_DAY; // 100
export const TICKS_PER_MONTH = TICKS_PER_DAY * DAYS_PER_MONTH; // 3000
/** Length of a month in simulation minutes; every "per minute" money rate in the model is per simulation minute. */
export const SIM_MINUTES_PER_MONTH = TICKS_PER_MONTH / TICKS_PER_SECOND / 60; // 5

/** How many simulation seconds pass per real second so that a month lasts `monthMinutes` of real time. */
export function timeScale(monthMinutes: number): number {
  return monthMinutes > 0 ? SIM_MINUTES_PER_MONTH / monthMinutes : 1;
}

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
