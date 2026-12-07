# 00 — Master Task List & Roadmap

Status: ✅ done · 🔄 in progress · ⬜ todo

## Phase 0 — Planning & documentation
- ✅ Choose stack (TypeScript + Phaser + Vite + Capacitor)
- ✅ Game design document → [01-game-design.md](01-game-design.md)
- ✅ Economy & balancing model → [02-economy.md](02-economy.md)
- ✅ Visual design principles & tokens → [03-design-principles.md](03-design-principles.md)
- ✅ Technical architecture → [04-technical-architecture.md](04-technical-architecture.md)
- ✅ Asset sources & pipeline → [05-assets.md](05-assets.md)
- ✅ YouTube Playables feasibility → [06-youtube-playables.md](06-youtube-playables.md)
- ✅ Project Claude agents (`.claude/agents/`) + `CLAUDE.md`
- ⬜ Review docs, decide final game name, currency symbol (₹ / $ / coins)

## Phase 1 — Visual prototype (paper → screen)
- ✅ Mock-up of floor 1 map at phone size → `mockups/floor1.html` (source: `floor1.src.html`; rebuild with `python tools/inline_mockup.py`)
- ✅ 10 core SVG props in `assets-src/props/` (café, clothing, toys, electronics, locked unit, plant, fountain, bench, bus, key tag)
- ✅ UI mock-up: top bar, bottom sheet, unit sheet (Lease / Own) — click a unit in the mock-up to open it
- ✅ Style revision v2 (zones + purple labels, footer panels, blue buy buttons, new coin/gem/bus/plant, nav icons) — see design-principles §2b
- ✅ Animation analysis of reference recording → [07-animation-spec.md](07-animation-spec.md)
- ✅ Animated the mock-up: walking shoppers with service rings, income pops, coin burst to counter, spend coins, upgrade chevrons, card flash, press ripple, bonus signpost, tabs/nav, Lease/Build actions (verified in the browser pane: layout, upgrade tap, no console errors)
- ✅ Layout fix: map drawn at 86 % with clear spacing, bus on its own road above the footer, footer panels stacked (no overlap), queue posts removed, row 2 shifted so the entrance glass is clear
- ✅ Visually verified v2 mock-up in the browser pane
- ✅ Remaining props drawn (generator: `tools/gen_props.py`): restaurant, supermarket, gym, cinema, hotel units; escalator, restroom, info desk, ATM, kids area, bench; 4 shopper tokens + 5 staff tokens. Gallery: `mockups/props-gallery.html` (rebuild: `python tools/inline_mockup.py props-gallery`)
- ⬜ Optional art still to come: parking/car sprites, restroom/ATM variants, rooftop/hotel upper-floor art, app icon + splash
- ⬜ Review the look with the owner and lock the style before Phase 2

## Phase 2 — Project setup ✅
- ✅ `git init` (branch `main`, nothing committed yet), Vite 8 + TypeScript 5.9 + Phaser 4.2.1, ESLint 10 (core-purity rules), Prettier, Vitest 5
- ✅ Folder layout per architecture doc (`src/core`, `src/data`, `src/game`, `src/platform`, `tests`)
- ✅ Core: seeded Rng, fixed-tick Simulation (found and fixed a float-rounding bug via test), versioned save + parser, number formatting, state from data — 13 tests
- ✅ Data-driven: `mall-floor1.json` (layout, waypoint graph), `categories.json`, `balance.json`
- ✅ Scenes: Boot → Preload (font + all SVGs, progress bar) → Mall (map) + UI (HUD, footer, nav; placeholder panels)
- ✅ Camera: drag pan, wheel + pinch zoom, clamped to map, tap detection (tap a unit → toast); devicePixelRatio-aware (≤2×)
- ✅ Web SaveAdapter (localStorage) + autosave every 30 s + save on tab hide
- ✅ Verified in browser at phone size (375×812): renders, zoom/pan/tap work, no console errors; build ≈ 365 KB gzip JS
- ⬜ Not yet: commit (waiting for owner), Capacitor, Playables adapters, real-device test (Phase 6)
- ⬜ Known: preview pane throttles to ~1–30 fps when hidden — measure real fps on a device

## Phase 2b — Big map, shop sheets, floors ✅ (owner request, Dec 2026)
- ✅ Big scrollable map: floors are 800 px wide (14 units on floor 1, 8 each on floors 2–3); starts at a readable 1.0 zoom, drag to pan, wheel/pinch to zoom out to the whole floor
- ✅ Tap a shop → bottom sheet with tabs **MENU** (price per item with −/+ and % of base; locked items cost to unlock), **UPGRADES** (e.g. café: Tables & Chairs, Espresso Machine, Pastry Display, Décor; each shop type has its own), **STAFF** (hire / train skill, monthly wages), plus *Close shop (40 % refund)*
- ✅ Tap an empty unit → choose a shop type and **Lease (+advance deposit)** or **Build (cost + first hire)**; leased unit shows rent, deposit and *End lease (repay deposit)*; locked unit can be unlocked for cash
- ✅ Floor selector (3 floors, locked floors open for cash: F2 150K, F3 600K), floor name in the HUD, per-floor overview
- ✅ All rules are pure commands in `src/core/commands.ts` (32 tests); save format v2 with a v1→v2 migration and `reconcileState` (new content appears in old saves)
- ✅ Data: `tools/gen_data.py` generates floors, categories (build cost, rent) and `shops.json` (menus, upgrades, staff for all 9 shop types)
- ⬜ Not yet: the numbers do not earn income yet (sales, rent, wages, month settlement = Phase 3); Home nav buttons only show hints; shop prices don't affect demand yet

## Phase 2c — Real mall look, unique shops, size scaling ✅ (owner request, Dec 2026)
- ✅ **Every shop is unique**: when a shop is placed it gets a seed (saved) and its interior is generated from it — counter style (back / L-shaped / island), table shapes and count, chairs, machines on counters, shelf rows, racks, fitting rooms, play pits, checkout lanes, cinema seating, hotel rooms… plus floor pattern (plain / checker / stripes). Generator: `src/core/shopgen.ts` (pure, 11 tests: deterministic, ≥12 distinct layouts per 30 seeds, stays inside walls, door clear, bigger = more furniture)
- ✅ **Big space = big rent = big capacity**: multiplier = unit area ÷ the smallest unit the shop type is designed for (café S×1, M×1.5, L×2.25, XL×4). Rent, deposit, build cost, upgrade costs and staff limits scale with it; the capacity upgrade (seats / shelves / machines / rooms) starts from the shop's generated layout and grows faster per level in bigger units (avg café seats: S 5.5 · M 12 · L 23 · XL 50)
- ✅ **Mall look**: one hall with a thick outer wall, tiled concourse, shops flush against each other with shared walls, a door gap, a storefront sign (name + OWNED/LEASED) on the concourse side; empty units show "TO LET", locked ones are shuttered with a price; round atrium carpet under the fountain; pavement + road outside
- ✅ **No lane lines**: removed the waypoint graph. Shoppers may walk anywhere that is not inside a shop; only each shop's door point matters (`doorPoint()` in `src/core/layout.ts`). Phase 3 will use grid pathfinding over the open floor
- ✅ Save format v3 (v2→v3 migration adds a seed to every shop); 43 tests
- ⬜ Next (Phase 3): sales driven by capacity, prices, staff; rent/wages/month settlement; shoppers walking freely to doors; leased tenants' shops could also get their own look/brand

## Phase 3 — Core simulation ✅ (Dec 2026)
- ✅ Money model `src/core/economy.ts`: shoppers arrive (Poisson, footfall × rating × anchors × shop count), pick a shop by appeal, owned shops sell what conversion, price demand, staff crew and capacity allow; leased shops only draw visitors and pay rent
- ✅ Month settlement: rent in, wages + upkeep (2 % of build cost) out, ledger archived (`lastReport`); cash may go negative (soft overdraft)
- ✅ Income/min on the HUD is the steady-state expectation (sales + rent − wages − upkeep); home panel shows payday countdown and last month's report; toast on month close
- ✅ Grid A\* pathfinding over the open concourse (`src/core/pathfinding.ts`) and walking shoppers with income pops (`src/game/ShopperLayer.ts`, cap 40 on screen)
- ✅ Save format v4 (ledger); 55 tests incl. settlement, staffing, capacity, price demand, determinism, path never enters a shop
- ⬜ Still open: mall rating from queues/happiness, staff morale, offline earnings, balancing simulator CLI (`tools/sim.ts`), per-category balance pass (starting numbers only)

## Phase 3b — Mall architecture, food court, cuisines ✅ (owner request, Dec 2026)
- ✅ Floor plans follow real mall principles: double-loaded concourses (two shop rows back to back, one facing north and one south), a central cross passage, an atrium with the fountain and escalator, anchors (big L units) in the corners, small shops flanking the entrance lobby and facing it. Floors are 768 px wide; plan generator in `tools/gen_data.py`
- ✅ Floor 3 is the **Food Court**: restaurant stalls face a shared seating hall with tables and chairs (`diningset` props, solid for pathfinding); cinema and hotel anchor the south end
- ✅ Restaurants only open on the food-court floor (`foodCourtOnly`, `placementError()`); the food-court stalls take only restaurants and cafés (`unit.only`); cafés go anywhere. Old saves: shops that break the rules are evicted with a refund in `reconcileState`
- ✅ Restaurants pick a **cuisine** when built or leased (2-step picker): Biryani, Fried Chicken, Pizza, Burger, Noodles, South Indian, Sushi — each has its own menu, ticket multiplier and pull on shoppers (`src/data/cuisines.json`); the shop sign and title show the cuisine
- ✅ Fixed: opening a sheet crashed the HUD update (stale month text)
- ⬜ Ideas: outdoor café tables in front of shops on other floors, cuisine variety bonus, restaurant interiors that depend on cuisine

## Phase 3c — Location rent, random tenants, cash UI ✅ (owner request, Dec 2026)
- ✅ More unit sizes: new **W** (wide, 256×128) next to S, M, L, XL; each row mixes sizes (S+M on one side of the cross passage, M+S on the other, W units on the top rows)
- ✅ **Rent depends on location, not shop type**: `rent = rentPerS × (area ÷ S area) × locationFactor × floor.rentMult` (`src/core/location.ts`); the factor rewards closeness to the entrance (escalator on upper floors) and fronting the atrium; tiers Prime / Good / Standard / Quiet are shown on the unit sheet. Category `baseRent` was removed
- ✅ **Leasing is one button**: a random tenant moves in (random shop type that fits, random cuisine for restaurants, random name from `src/core/names.ts`); the owner never picks a type. Building your own is still a choice of type (and cuisine)
- ✅ **Names**: tenants and new shops get random names (shown on the sign, shrunk to fit); owners can **Rename** (prompt) or **Shuffle** on the MENU tab
- ✅ Removed the gem currency and icon; the coin icon became a green **cash** icon everywhere; removed the unused nav bar under the home panel; removed the road, bus and pavement, so shoppers now walk in through the entrance from outside
- ⬜ Ideas: a custom in-game name editor (the prompt may be blocked on some platforms), rent changing with mall rating

## Phase 3d — Tiles and a full-screen map ✅ (owner request, Dec 2026)
- ✅ Shop sheets use **3-column tiles** instead of lists: menu items (price − / +), upgrades (old → new, buy), staff (hire / train), and the build and cuisine pickers; the lease card stays full width
- ✅ The map fills the whole screen above the footer; cash, income/min, settings and the mall name are **floating pills** over it (extra empty map above the first row keeps shops clear of them)
- ✅ Removed the unused task-list icon and its red dot; the home panel has no nav buttons

## Phase 3e — Sound, animation, icons ✅ (owner request, Dec 2026)
- ✅ **Audio** (`src/game/audio.ts`): looping background tune (Cmaj7–Am7–Dm7–G7 pad, bass, plucked arpeggio, soft hats) and effects — sale "ka-ching" (rate-limited), cash, spending, building (thud, hammer, chime), leasing, unlock, month closed, error, tap — all synthesised with Web Audio, no files. Starts on the first tap (browser rule), pauses when the tab is hidden. Gear button opens a **Sound** card with Music / Effects toggles (saved in the game state)
- ✅ Sounds are chosen from what an action did (`src/core/changes.ts`: build / lease / unlock / spend / cash), so every button gets the right sound without extra wiring
- ✅ **Animations**: a new shop drops in with a flash, confetti and an "opens!" label; leasing shows "Leased +deposit"; unlocking a unit flashes and bursts; buying for the open shop rings and sparkles; the cash figure bumps red/green; the bottom sheet slides up when it changes
- ✅ **Icons instead of words** on the shop fronts: green shop badge = owned, gold key = leased, red price tag = for rent, padlock = closed, plus a hanging "for rent" sign inside empty units
- ⬜ Not verified by ear (no speakers in the test setup): please check the mix and volume on a phone; Playables audio gating and a separate volume slider come later

## Phase 3f — Ratings, pricing realism, tighter menu tiles ✅ (owner request, Dec 2026)
- ✅ **Customer ratings**: each owned shop has a 1–5★ rating that drifts toward what customers think: price against quality (staff skill, upgrades, crew), and queues. Higher rating = more footfall (`e^(0.4·(rating−3.5))` per shop); tenants keep a fixed 3.0–4.4★; the mall's stars follow the average
- ✅ **Prices no longer always pay**: cost of goods is now fixed per customer (a higher price widens the margin), buyers fall with a per-category elasticity, and gouging also lowers the rating and then footfall, so every shop has a best price (tested); sources and numbers in `docs/02-economy.md` §2d
- ✅ Menu tiles: no "% of base", price status dot (blue cheap · green fair · orange high · red gouging), price and − / + closer together, tile 98 px tall; new **Customer rating** card (stars, trend arrow, Quality / Value / Service bars and a plain hint)
- ✅ Performance: shop layouts are cached, and only shops whose look changed are redrawn (pricing, staff and upgrades redraw nothing)
- ⬜ Ideas: per-dish ratings, review snippets, reputation events

## Phase 3g — Supplies and the weekly market ✅ (owner request, Dec 2026)
- ✅ Ingredients with weekly price moves (`src/core/market.ts`, data in `ingredients.json`); every product has an ingredient mix (café items individually, restaurants by cuisine, other shops by type)
- ✅ Product cost follows the market; income uses it; per-item profit shown on the menu tiles (+profit each / LOSS)
- ✅ New **SUPPLY** tab per shop: ingredient prices, change since last week (▲ red / ▼ green), next update countdown, "your costs ±x %"
- ✅ Loss alerts: HUD ⚠ pill and list with Fix buttons, map warning badge, banner in the menu, toast and sound on the weekly update
- ⬜ Ideas: forward contracts (lock a price for several weeks), bulk-buy discounts, supplier choice, market news headlines

## Phase 3h — Supplies researched and applied to every shop ✅ (owner request, Dec 2026)
- ✅ Web research on cost structures (garments, toys, phones, restaurants, groceries, cinema, hotels, gyms) → `docs/02-economy.md` §2f with sources and the gaps
- ✅ Every product of every shop type has its own ingredient mix (clothing, toys, electronics, supermarket, gym, cinema, hotel, all 7 cuisines' 42 dishes) plus new ingredients: wages, freight, fuel, paper, cameras, memory
- ✅ **Pass-through**: only part of a raw-price move reaches a product (cotton 0.3, leather 0.5, film licences 0.3, food 0.8–0.9)
- ✅ **Cost of goods per product** (cinema tickets 50 % vs popcorn 15 %; produce 62 %…), **per cuisine** (26–38 %), and **shrink** for fresh stock
- ✅ 94 tests, including a check that every product of every shop and cuisine has a valid mix, makes a profit at normal prices, and that every shop type reacts to its main ingredient

## Phase 3i — Capacity maximum by size, visible upgrades, quieter sales ✅ (owner request, Dec 2026)
- ✅ No more sound on income (sales are silent; purchases, building, leasing, alerts and the month fanfare still have sounds)
- ✅ Counts (seats, display slots, rooms…) show **have / maximum** instead of a level. The maximum is what the unit can physically hold (its generated layout), so bigger units have a higher ceiling; other counts scale with the unit's size. A shop starts at about 55 % of that and each upgrade adds whole units; the number of levels is however many are left to add
- ✅ **The shop changes on the map when you upgrade**: furniture (tables with their chairs, shelves, seats, hotel rooms with beds…) appears group by group in a shuffled order until the full layout is shown; hired staff appear behind the counter; the shop fades in with a sparkle. Tenants' shops are fully fitted
- ✅ `balance.serviceRate` (3.5) lets each seat serve several customers per visit-time so the lower ceilings keep the economy playable
- ⬜ Ideas: machine count (several espresso machines drawn on the counter), per-upgrade visuals beyond the capacity upgrade

## Phase 3j — More shop types, rental agreements, full-screen Android ✅ (owner request, Dec 2026)
- ✅ 13 new shop types picked from mall tenant-mix guides (fashion & accessories, food & beverage, health & beauty, services, entertainment): ice cream, bakery (both also allowed in food-court stalls), footwear, jewellery, cosmetics, books, pharmacy, optician, mobile shop, sportswear, salon & spa, home & décor, game arcade. Each has items, upgrades, staff, an ingredient mix, its own generated interior and icon (`tools/mall_shops.py`, `tools/gen_shop_icons.py`, `shopgen.ts`)
- ✅ Rental agreements: 2–24 month terms, deposit 3 × rent, quitting early = deposit + 1 month of rent, tenants may cancel with 2 months' notice and forfeit 1 month (`core/leases.ts`, docs/02 §2a-bis); lease card shows the term, progress and any notice; toasts when a tenant gives notice or leaves
- ✅ Android app hides the status bar (clock, battery) and navigation bar

## Phase 3k — Bank and loans ✅ (owner request, Dec 2026)
- ✅ Bank sheet (HUD pill under the mall name): borrow 6/12/24 months with a − / + amount, see payment, rate and extra cost per length, pay a loan off early
- ✅ Credit score, borrowing limit from earnings, late fees, overdraft interest on negative cash; payments in the month report and income/min (docs/02 §2a-ter)

## Phase 3l — Play Store release ✅ build, ⬜ account steps (owner request, Dec 2026)
- ✅ Signed Android App Bundle (upload key outside the repo), versionCode/versionName, no permissions, target SDK 36
- ✅ Privacy policy page (`public/privacy.html`), store listing text, Data safety / content rating answers, graphics and 8 screenshots (docs/09, `store/play/`)
- ⬜ Owner: Play developer account, closed test with 12 testers for 14 days, production review (docs/09 §7)

## Phase 3m — Faster pace: 3-minute month, offline earnings, game speed ✅ (owner request, Dec 2026)
- ✅ A month lasts `balance.monthMinutes` (3) of real time: the clock runs 5/3 faster, so rates and costs stay in balance (docs/02 §1)
- ✅ Offline earnings: rent in full + half the owned shops' profit, up to 2 h, paid on launch and when the app returns from the background, with a "Welcome back" card (docs/02 §7)
- ✅ ×1 / ×2 / ×4 speed pill under the gear (not saved)
- ⬜ Playtest the pace; tune `monthMinutes`, `offlineEfficiency`, `offlineCapHours` in `balance.json`; ship as versionCode 2 when the owner wants it on Play

## Phase 3n — Manager: automatic pricing ✅ (owner request, Dec 2026)
- ✅ A Manager role in every shop's staff list: sets all prices for the best profit that does not lower the rating, never below cost (docs/02 §2g)
- ✅ Re-prices when hired, after upgrades/staff changes and every market period; price buttons dim while he works; staff tab shows his expected gain against his wage
- ⬜ Playtest the numbers (`managerBuffer`, `managerStep`, wage/hire factors in `tools/gen_data.py` `with_manager`)

## Phase 3 (original checklist)
- ⬜ GameState, fixed-tick loop, seeded RNG, time (day/month)
- ⬜ Waypoint graph + A* + shopper movement
- ⬜ Units: lock/unlock, lease (deposit in, rent monthly, terminate = repay), own (build, sell)
- ⬜ Shops: revenue model, queue, capacity, COGS
- ⬜ Staff: hire from candidates, salary, morale
- ⬜ Month settlement + profit report
- ⬜ Mall rating & footfall
- ⬜ Unit tests + headless balancing simulator (`tools/sim.ts`)

## Phase 4 — Playable vertical slice (Floor 1)
- ⬜ Render map, units, shoppers, money pops
- ⬜ Bottom sheet upgrades (Mall / Shops / Staff tabs)
- ⬜ Unit sheet: Lease vs Own comparison card
- ⬜ Save/load (localStorage) + offline earnings
- ✅ Tutorial (8 steps, action-based, resumable) and a task list with cash rewards — Phase 3o; contextual one-time hints (low cash, first loss, tenant notice, bank) still ⬜
- ⬜ Playtest & balance pass #1

## Phase 5 — Content
- ⬜ All 9 categories, Floors 2–3, amenities, anchor stores, hotel
- ⬜ Quests/milestones, gems, mall rating stars
- ⬜ Audio (music + SFX toggles), settings, credits screen
- ⬜ Balance pass #2

## Phase 6 — Platforms
- ⬜ Web release (itch.io / GitHub Pages)
- ⬜ Capacitor Android: Preferences save, back button, app lifecycle, icons/splash → Play Store internal test
- ⬜ Capacitor iOS (needs a Mac + Apple developer account) → TestFlight
- ⬜ Playables build: SDK adapters (save, pause, audio, gameReady), bundle-size check, no external calls → apply & certify

## Phase 7 — Post-launch (optional)
- ⬜ Events, prestige / new city, more floors
- ⬜ Monetization decision (rewarded ads / IAP) — check each platform's rules first
