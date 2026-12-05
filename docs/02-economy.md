# 02 — Economy & Balancing

All numbers are **starting values** for prototyping; they live in
`src/data/*.json` so they can be tuned without code changes.

## 1. Time

| Simulation time | Game time |
|---|---|
| 10 s | 1 game-day |
| 5 min | 1 game-month (30 days) — salaries, rent, maintenance settle here |
| Sim tick | 10 ticks/s (fixed step, independent of frame rate) |

Every "per minute" figure in this document is per **simulation** minute. The game runs the clock faster than the wall
clock so that a month lasts `balance.monthMinutes` (3) of **real** time: `timeScale = 5 ÷ monthMinutes` ≈ 1.67 at
normal speed, times the player's ×1/×2/×4 speed button. Scaling the clock (instead of changing the month length in
the model) keeps rent, wages, capacity and footfall in the same balance. The HUD's "/min" and the payday countdown
are shown in real time. Loan terms and agreements are counted in months, so they also run 1.67× faster.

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
- `advanceDeposit = rent × depositMonths` (depositMonths = 3).
- `rent = baseRent[category][size] × floorMultiplier × (0.7 + 0.15 × mallRating)`.
- Owned shop net margin should be ~**1.8–3×** lease rent at equal level, and
  break even on its build cost in **4–6 game-months** (20–30 real minutes).
- Lease should break even "instantly" (deposit) but under-perform own after ~6 months.

## 2a-ter. The bank (current rule)

Tap **Bank** (HUD, under the mall name). Loans of 6, 12 or 24 months, fixed monthly payment, taken at payday (`core/bank.ts`).
- **Limit:** `max(50,000, 6 × monthly net income) × (0.6 + 0.8 × credit/100)`, minus what is already owed. Smallest loan 5,000, at most 3 loans.
- **Interest per month:** 1.5 % + 0.2 % (12 mo) / 0.4 % (24 mo) + up to 1 % more as credit falls from 100 to 0. One-off fee 2 % (paid out of the loan).
- **Credit** (0–100, starts at 70): +2 per on-time payment, +3 for paying a loan off, −15 per missed payment.
- **Missed payment** (not enough cash): no game over; the unpaid interest and a 5 % late fee are added to the loan, the term does not run down, credit drops.
- **Overdraft:** negative cash (e.g. after a deposit is repaid) is charged 3 % a month at payday.
- Loan payments show in the month report ("bank") and in the income-per-minute figure; paying a loan off early costs only the balance.
- All numbers are in `balance.json` (`bank*`, `credit*`, `overdraftRate`).

## 2a-bis. Rental agreements (current rule)

Each tenant signs for 2, 3, 6, 11, 12 or 24 months (`balance.leaseTermOptions`, fixed per tenant seed). The advance deposit is
3 months of rent. Rules, all in `src/core/leases.ts`:
- **Term ends:** the tenant leaves and you repay the whole deposit.
- **You end it early:** repay the deposit **and** lose one more month of rent (`quitPenaltyMonths`), i.e. pay 4 × rent.
- **Tenant cancels early:** each month a tenant with more than the notice period left cancels with 5 %
  (`tenantCancelChance`). They give 2 months' notice (`noticeMonths`) and keep paying rent, then leave and forfeit one month
  of rent from their deposit (`tenantPenaltyMonths`): you repay 2 months of deposit and keep 1.
- Saves from before terms existed count as a 12-month agreement with the full year left.

## 2a. Lease rent is about location (current rule)

Leasing is per unit, not per shop type: `rent = rentPerS (3,000) × area ÷ S area × locationFactor × floorMult`, `deposit = rent × 3`.
`locationFactor` runs from 0.7 (far corner) to ~1.7 (by the entrance), +0.2 when the door fronts the atrium or seating hall.
Floor multipliers: ground 1.0, floor 2 0.8, floor 3 0.85. Whoever rents the unit picks what to sell, so the tenant is random
(type, cuisine and name). The per-category rents in the tables below are the old model and only survive in the examples.

## 2d. Customer ratings, price and footfall (Phase 3f)

Real-world basis: a higher review score brings customers (Luca, Harvard Business School: +1 star ≈ +5–9 % revenue for
independent restaurants; Anderson & Magruder, Berkeley: +½ star made restaurants sell out 19 points more often),
and raising prices lowers the score (NBER w30810, Yelp restaurants). Customers judge value for money, so quality
and queues matter too. Game rules (numbers are game-scaled, tunable in `balance.json`):

- `quality` (0–1) = 0.30 staff skill + 0.35 upgrades bought + 0.35 crew size vs. the unit's needs.
- `fairPrice = 0.9 + 0.35 × quality`; `value` (0–1) rises as the average price falls below the fair price.
- `service` (0–1) = recent share of customers served rather than turned away.
- `target rating = 1 + 4 × (0.2 + 0.35·quality + 0.35·value + 0.1·service)`; the shop's rating drifts toward it by 1.5 % per second.
- Footfall pull = `e^(0.4 × (rating − 3.5))` per shop (about +50 % per star); tenants keep a fixed rating of 3.0–4.4. The mall's stars = the average shop rating.
- Cost of goods is a fixed amount per customer, so a higher price widens the margin, but buyers fall as `price^-elasticity` (per category) **and** the rating, then footfall, fall. Result: profit has a best price (about 0.8–1.2× for a basic shop, a little higher for a fully upgraded one); gouging and giving away both lose money.

## 2e. Supplies and the weekly market (Phase 3g)

Shops buy ingredients on a market (`src/data/ingredients.json`, 41 items: coffee beans, milk, rice, chicken, chips…). Prices
are re-set **once a week** (`balance.marketDays` = 7 game-days, 70 s), not every day: each ingredient's level (1 = normal) is
pulled back toward 1 by 35 % and then moved by a random change of its own volatility (beans 7 %, vegetables 12 %…), plus a
4 % chance of a shortage spike (beans +80 %, chips +70 %…) or a glut. Levels stay within 0.55–2.6 and are seeded, so they are saved and repeatable.

- A product's **normal cost** is `base price × category COGS`; it is split across its ingredient **mix** (espresso 60 % beans; latte 50 % milk; a biryani 20 % mutton…). Today's cost = normal cost × Σ share × ingredient level.
- Profit per sale = selling price − today's cost; `loss` when negative, `thin` below 10 % of the price. The shop's cost of goods in the income model uses the same levels, so dearer supplies cut income and cheaper ones raise it.
- Losses are rare at normal prices (a café's COGS is 25 %), so they show up when a shortage meets low prices, and sooner in heavy-cost shops (supermarket, electronics: COGS 70 %).
- Alerts: a red ⚠ pill with the count under the income, a pulsing warning sign on the shop front, a red banner and red tiles in the shop's menu, and a toast when the weekly update creates new losses; the alert list has a **Fix** button that opens the shop.

## 2f. Supplies in every shop: research and rules (Phase 3h)

Every product of every shop type (and every restaurant cuisine) now has its own recipe: an ingredient mix, a cost-of-goods
share, and where relevant waste (shrink). Research behind the numbers (figures are rough, from articles and vendor blogs; each is an input to a tunable game value):

| Shop | What the research says | How it is modelled |
|---|---|---|
| Clothing | Fabric is about 50–60 % of a garment's cost, but a 30 % fall in raw cotton trims the garment only ~5–7 %, and retail prices lag commodity moves by months ([McKinsey](https://www.mckinsey.com/capabilities/operations/our-insights/sewing-up-lower-costs-from-falling-commodity-prices), [Cotton Incorporated](https://www.cottoninc.com/wp-content/uploads/2015/12/Pass-Through_Handout.pdf)); retail uses a ~2× keystone markup | cost of goods 50 %; fabric 45–50 % of the mix; each ingredient has a **pass-through** (cotton 0.3, leather 0.5) so raw-price moves reach the product only partly; wages and freight are ingredients too |
| Toys | Resin is a modest share (~15 %); labour (~20 %) and other materials/packaging matter as much, and freight is volatile; retail gross margin ~30–50 % | cost of goods 55 %; mix = labour .20, plastic .15, freight .15, packaging .15…; products (plush, blocks, puzzles, RC cars, board games) each have their own mix |
| Electronics | A phone's parts: chipset & modem ~35 %, display ~18 %, camera ~14 %, memory ~11 %, casing ~8 % ([Counterpoint via GSMArena](https://m.gsmarena.com/the_samsung_galaxy_s23_ultra_bill_of_materials_is_just_469-news-58734.php)); retailers run thin margins | cost of goods 70 %; phone mix copies those shares; earbuds, watches, tablets, laptops and TVs have their own; memory is the most volatile part |
| Restaurants | Food cost is ~28–35 % of sales (NRA median 32 %); pizza/Italian run lower, sushi/steak/seafood higher ([DoorDash](https://merchants.doordash.com/en-nz/blog/food-cost-percentage), [Spoton](https://www.spoton.com/blog/breaking-down-food-cost-for-restaurant-owners/)) | cost of goods by cuisine: dosa 26 %, pizza 27 %, noodles 28 %, biryani 30 %, burger 31 %, fried chicken 33 %, sushi 38 %; every dish has a recipe (mutton biryani is 38 % mutton, a margherita 30 % flour and 30 % cheese); drinks cost less |
| Supermarket | Gross margin is thin; produce loses 3–8 % to shrink ([McKinsey](https://www.mckinsey.com/business-functions/marketing-and-sales/our-insights/fresh-take-on-food-retailing), [IFPA](https://www.freshproduce.com/siteassets/files/reports/retail/23produce-benchmark-data.pdf)) | per-product cost of goods (produce 62 %, dairy 74 %, bakery 55 %…); **shrink** adds 2–8 % to the cost of fresh products; produce tracks the fresh-produce price almost 1:1 |
| Cinema | Studios take 20–55 % of ticket sales; concessions run ~80–85 % margin ([CNN](https://money.cnn.com/2002/03/08/smbusiness/q_movies/), [Fortune](https://fortune.com/2015/02/18/movie-theaters-concessions/)) | tickets cost 50 % (film licence 75–85 % of that); popcorn 15 %, combo 20 %, soda 12 % |
| Hotel | Cost per occupied room is mostly housekeeping, laundry, amenities and utilities; food is accounted separately ([Mews](https://mews.com/en/blog/cost-per-occupied-room), [SiteMinder](https://www.siteminder.com/r/cpor/)) | rooms cost 30 %: wages .30–.35, linen .22, power .15, toiletries .13–.18; breakfast 40 % food; spa mostly wages; pickup mostly fuel and driver |
| Gym | Payroll (32–45 %) and rent (10–15 %) dominate; utilities ~5 % ([Zenoti](https://www.zenoti.com/thecheckin/fitness/gym-profit-margins-revenue-streams), [Vagaro](https://www.vagaro.com/learn/gym-profit-margins-what-to-expect-how-to-improve)) | wages and rent are already separate monthly costs, so the product costs are small (membership 8 %, day pass 12 %, personal trainer 50 % wages); power is the biggest ingredient |

Gaps: no source gave per-dish costs for biryani, fried chicken or sushi (sushi is only "dearer"), leather shares, retail
electronics margins, or hotel F&B cost %, so those are informed guesses; wholesale price volatility numbers are also game-scaled.
`avgTicket` of clothing, toys, restaurant, cinema, gym and hotel was re-scaled so a shop earns about what it did before.

## 2g. The Manager: automatic pricing (current rule)

Every shop type has a **Manager** (one per shop, role `manager`, `src/core/manager.ts`). He is not shop-floor crew: he adds no
capacity and no queue speed. While one is hired he owns the prices: the − / + buttons are dimmed and `adjustPrice` refuses.

- **What he optimises:** for each price level from `priceMin` to `priceMax` in `managerStep` (0.05) steps he asks the money
  model for the shop's profit per minute (buyers fall as price rises, margin per sale grows) and for the rating's *target*
  (quality, value for money, service). A level is allowed only if the target stays at or above today's rating (or the best
  any price could reach, if quality is already too low to hold it). He takes the most profitable allowed level.
- **Never at a loss:** every product is kept at or above cost ÷ (1 − `thinMargin`) at today's ingredient prices, so a supply
  shock raises his prices instead of creating loss alerts.
- **Skill:** a skill-1 manager prices `managerBuffer` (4 %) below the highest allowed level, shrinking to 0 at max skill.
- **When:** at hiring, after every player action that changes what customers think (upgrades, staff), and every market
  period (a "Manager repriced …" toast says how much it should add per minute).
- **Cost:** hire 1.5×, wage 0.6×, training 1.5× the shop's first role (the hotel keeps its own manager role). Wages follow the
  usual `1 + 0.25 × (stars − 1)`. He adds a share of the shop's profit, so he roughly breaks even in a first small shop
  (café +630…1,050 a month against a 500…1,000 wage) and pays more as the shop grows or earns more (electronics +1.6K…2.4K
  against 1.1K…2.2K). The staff tab shows this estimate before hiring.
- Parking the rating where it is also parks footfall: he never raises the rating by cutting prices. To grow the rating,
  set prices yourself or train staff and buy upgrades (then he lifts prices again).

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
| Clothing | 72 | 35 % | 50 % | 6 | 1 cashier |
| Toys | 55 | 30 % | 55 % | 5 | 1 cashier |
| Café | 15 | 60 % | 25 % | 3 | 1 barista |
| Electronics | 400 | 8 % | 70 % | 8 | 1 cashier + 1 sales |
| Restaurant | 76 | 40 % | 32 % (26–38 % by cuisine) | 12 | 1 cook + 1 cashier |
| Supermarket | 90 | 70 % | 75 % | 10 | 2 cashiers |
| Gym | 360 / member / month | — | 8–50 % by product | — | 1 trainer |
| Cinema | 95 | 50 % | 50 % tickets, 12–20 % concessions | 20 | 2 staff |
| Hotel | 960 / room-night | occupancy 40–95 % | 30–40 % | — | housekeeping |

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

`offline = (rentPerMin + offlineEfficiency × max(0, ownedProfitPerMin)) × timeScale × min(away, cap)` — implemented in
`src/core/offline.ts`. `offlineEfficiency` 0.5, `offlineCapHours` 2, nothing under `offlineMinSeconds` (60 s).
Salaries and upkeep are already netted into ownedProfit; loan payments are not charged while away (and no month
settles, so no tenant changes). It is paid when the game opens (time since the last save) and when the app returns from
the background (time since it was hidden); a "Welcome back" card shows the amount.

## 8. Number display

Short scale: 1,234 → 1.2K → 3.4M → 5.6B → 7.8T. Use plain `number` (safe to ~9e15); revisit with a big-number lib only if prestige pushes past that.

## 9. Balancing workflow

1. Keep every constant in JSON.
2. A headless simulator (`npm run sim -- --minutes 120 --strategy lease|own|mixed`) prints cash curves.
3. Target: mixed > own-only > lease-only at 60 min; lease-only must still progress (no dead ends).
