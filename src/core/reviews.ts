import { findUnit } from './catalog';
import { MANAGER_ROLE } from './roles';
import { maxLevelFor, priceFactor, shopContext } from './shop';
import type { Balance, Catalog, UnitState } from './types';

/**
 * Customer reviews. Real data behind the rules:
 *  - a higher review score brings more customers (Luca 2016, Harvard: +1 star ≈ +5–9 % revenue for independent
 *    restaurants; Anderson & Magruder 2012, Berkeley: +½ star made restaurants sell out 19 points more often);
 *  - higher prices lower the score (NBER w30810: Yelp ratings fall as restaurants raise prices);
 *  - people judge value for money: what they pay against the quality they get (queues, staff, décor).
 * So raising prices earns more per customer but costs buyers, reputation and then footfall: there is a best price,
 * and it sits higher for a better shop.
 */

export type PriceStatus = 'cheap' | 'fair' | 'high' | 'gouging';

export interface ReviewParts {
  /** What the customers think now (1–5). */
  rating: number;
  /** Where the rating is heading given today's prices, quality and queues. */
  target: number;
  /** 0–1: staff skill, upgrades, enough people. */
  quality: number;
  /** 0–1: how good the price looks for that quality (0.5 = fair). */
  value: number;
  /** 0–1: share of customers served instead of turned away or queueing. */
  service: number;
  /** Price multiplier customers regard as fair for this quality. */
  fairPrice: number;
  priceStatus: PriceStatus;
}

export const START_RATING = 3.2;

/** Staff skill, upgrades bought and crew size, 0–1. */
export function qualityIndex(catalog: Catalog, unit: UnitState): number {
  if (!unit.category) return 0;
  const found = findUnit(catalog, unit.id);
  const ctx = shopContext(catalog, unit);
  const shop = catalog.shops[unit.category];
  let heads = 0;
  let skill = 0;
  for (const [role, s] of Object.entries(unit.staff)) {
    if (role === MANAGER_ROLE) continue; // the manager is not shop-floor crew
    heads += s.count;
    skill += s.count * s.level;
  }
  const maxSkill = Math.max(1, catalog.balance.staffMaxSkill - 1);
  const skillScore = heads > 0 ? (skill / heads - 1) / maxSkill : 0;
  let levels = 0;
  let maxLevels = 0;
  for (const up of shop.upgrades) {
    levels += unit.upgrades[up.id] ?? 0;
    maxLevels += maxLevelFor(up, ctx);
  }
  const upgradeScore = maxLevels > 0 ? levels / maxLevels : 0;
  const need = Math.max(1, Math.round(ctx?.mult ?? (found ? 1 : 1)));
  const crew = Math.min(1, heads / need);
  return 0.3 * skillScore + 0.35 * upgradeScore + 0.35 * crew;
}

export function fairPrice(quality: number, b: Pick<Balance, 'fairBase' | 'fairQuality'>): number {
  return b.fairBase + b.fairQuality * quality;
}

export function priceStatusOf(price: number, fair: number): PriceStatus {
  const r = price / fair;
  return r < 0.9 ? 'cheap' : r <= 1.12 ? 'fair' : r <= 1.4 ? 'high' : 'gouging';
}

/** Footfall pull of a rating: ×1 at 3.5 stars, more above, less below. */
export function ratingPull(rating: number, b: Pick<Balance, 'ratingAppeal'>): number {
  return Math.exp(b.ratingAppeal * (rating - 3.5));
}

/** A tenant's shop keeps a steady rating (3.0–4.4) that depends only on its seed. */
export function tenantRating(seed: number): number {
  return 3 + (Math.abs(seed) % 15) / 10;
}

export function reviewParts(catalog: Catalog, unit: UnitState, service: number): ReviewParts {
  const b = catalog.balance;
  const quality = qualityIndex(catalog, unit);
  const price = priceFactor(unit);
  const fair = fairPrice(quality, b);
  const value = Math.min(1, Math.max(0, (fair / price - 0.6) / 0.8));
  const target = 1 + 4 * Math.min(1, 0.2 + 0.35 * quality + 0.35 * value + 0.1 * service);
  return {
    rating: unit.rating ?? START_RATING,
    target,
    quality,
    value,
    service,
    fairPrice: fair,
    priceStatus: priceStatusOf(price, fair),
  };
}

/** Move a rating toward its target (customers change their minds gradually). */
export function driftRating(current: number, target: number, rate: number): number {
  return Math.min(5, Math.max(1, current + (target - current) * rate));
}
