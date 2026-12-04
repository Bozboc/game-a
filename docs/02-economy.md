# 02 — Economy & Balancing

All numbers are **starting values** for prototyping; they live in
`src/data/*.json` so they can be tuned without code changes.

## 1. Time

| Real time | Game time |
|---|---|
| 10 s | 1 game-day |
| 5 min | 1 game-month (30 days) — salaries, rent, maintenance settle here |
| Sim tick | 10 ticks/s (fixed step, independent of frame rate) |

## 2. Lease vs. Own — the core trade-off

Example for a **Small café unit** at start of game:

| | Lease | Own |
|---|---|---|
| Upfront | **+18,000** (advance = 6 × rent) | **−25,000** (build + fit-out) + hiring 1,000 |
| Monthly in | +3,000 rent | ≈ +14,000 sales |
| Monthly out | 0 | −4,000 salary − 3,500 COGS (25 %) − 1,000 maintenance |
| Monthly net | **+3,000** | **≈ +5,500** (grows with upgrades to 15k+) |
| Exit cost | Repay 18,000 deposit | Refund 40 % of fit-out |
| Risk | Tenant may leave if rating drops | Losses if footfall low / unpaid staff |

Rules of thumb:
- `advanceDeposit = rent × depositMonths` (depositMonths = 6, tunable 3–10).
- `rent = baseRent[category][size] × floorMultiplier × (0.7 + 0.15 × mallRating)`.
- Owned shop net margin should be ~**1.8–3×** lease rent at equal level, and
  break even on its build cost in **4–6 game-months** (20–30 real minutes).
- Lease should break even "instantly" (deposit) but under-perform own after ~6 months.

## 2a. Lease rent is about location (current rule)

Leasing is per unit, not per shop type: `rent = rentPerS (3,000) × area ÷ S area × locationFactor × floorMult`, `deposit = rent × 6`.
`locationFactor` runs from 0.7 (far corner) to ~1.7 (by the entrance), +0.2 when the door fronts the atrium or seating hall.
Floor multipliers: ground 1.0, floor 2 0.8, floor 3 0.85. Whoever rents the unit picks what to sell, so the tenant is random
(type, cuisine and name). The per-category rents in the tables below are the old model and only survive in the examples.

## 2b. Size scaling

`mult = unitArea ÷ area of the smallest unit the shop is designed for` (café S×1, M×1.5, L×2.25, XL×4; supermarket L×1, XL×1.78).
Rent, deposit (= rent × 6), build cost and upgrade costs are multiplied by `mult`; staff limits are `round(maxCount × mult)`;
the capacity upgrade's base is the generated layout's capacity and each level adds `step × mult`.

## 2c. Implemented money model (Phase 3)

- Each simulated shopper stands for `groupSize` (40) real customers, so the mall only needs ~10–50 arrivals a minute.
- `footfall/min = baseFootfall(8) × ratingMult × (1 + 0.1 × anchors) × (1 + 0.5 × openShops)`; a shopper picks a shop with probability ∝ `√sizeMult × (1 + appeal upgrades) × (1 + 5 % per extra menu item)` (×0.3 if unstaffed).
- Owned shop: `buyShare = conversion × avgPriceMult^-1.3`; customers served per second = `capacity ÷ visitSeconds × serviceSpeed × crew`, where `crew = min(1, staff ÷ round(sizeMult))`; the excess is turned away. Profit per customer = `ticket × avgPriceMult × (1 + 5 % per skill star) × (1 − COGS)`.
- Leased shop: attracts shoppers, pays no sales; rent lands at month end. Month end also charges wages and upkeep (2 % of build cost).
- Starting mall: ≈ 1.2K/min (≈ 6K/month); the first café is capacity-bound, so Tables & Chairs and extra staff pay off at once.

## 3. Shop revenue model

```
shoppersServed/month = footfall × categoryInterest × conversion × capacityCap
revenue              = shoppersServed × avgTicket × priceMultiplier
profit               = revenue × (1 − COGS) − salaries − maintenance
```

| Category | avgTicket | conversion | COGS | visit (s) | base staff |
|---|---|---|---|---|---|
| Clothing | 60 | 35 % | 40 % | 6 | 1 cashier |
| Toys | 45 | 30 % | 45 % | 5 | 1 cashier |
| Café | 15 | 60 % | 25 % | 3 | 1 barista |
| Electronics | 400 | 8 % | 70 % | 8 | 1 cashier + 1 sales |
| Restaurant | 80 | 40 % | 35 % | 12 | 1 cook + 1 cashier |
| Supermarket | 90 | 70 % | 75 % | 10 | 2 cashiers |
| Gym | 300 / member / month | — | 10 % | — | 1 trainer |
| Cinema | 25 | 50 % | 20 % | 20 | 2 staff |
| Hotel | 900 / room-night | occupancy 40–95 % | 25 % | — | housekeeping |

## 4. Costs & growth curves

- Upgrade cost: `cost(level) = base × 1.15^level` (idle-genre standard).
- Upgrade effect: linear small steps (e.g. walk time 11.61 s → 11.18 s), so each tap feels useful.
- Unit unlock cost: `unlock(n) = 5,000 × 1.6^n`.
- Staff salary: `salary = roleBase × (1 + 0.25 × (stars − 1))`.
- Maintenance: `2 % of build cost / month`, +10 % per shop level.

## 5. Footfall

```
footfallPerMin = baseFootfall
               × (1 + 0.1 × anchorStores)
               × ratingMultiplier[★]      // 1★ 0.6, 2★ 0.8, 3★ 1.0, 4★ 1.3, 5★ 1.7
               × (1 + parkingLevel × 0.05)
               × eventMultiplier
```
Cap simultaneous on-screen shoppers (e.g. 120) — beyond that, simulate
statistically (no sprite) so phones stay smooth.

## 6. Failure states (soft)

- Cash below zero at month end → "overdraft": salaries delayed, morale −, no new builds until positive.
- Never a hard game-over. Offer "lease a unit" as the recovery path (deposit = instant cash).

## 7. Offline earnings

`offline = (rentPerMin + 0.5 × ownedProfitPerMin) × min(elapsed, cap)`; cap 2 h → upgradable.
Salaries during offline time are already netted into ownedProfit.

## 8. Number display

Short scale: 1,234 → 1.2K → 3.4M → 5.6B → 7.8T. Use plain `number` (safe to ~9e15); revisit with a big-number lib only if prestige pushes past that.

## 9. Balancing workflow

1. Keep every constant in JSON.
2. A headless simulator (`npm run sim -- --minutes 120 --strategy lease|own|mixed`) prints cash curves.
3. Target: mixed > own-only > lease-only at 60 min; lease-only must still progress (no dead ends).
