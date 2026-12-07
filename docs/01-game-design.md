# 01 — Game Design Document (GDD)

> Working title: **Mall Mogul** (placeholder — pick a final name before any store listing)
> Genre: top-down idle / management simulation
> Platforms: Web (browser), Android, iOS, YouTube Playables
> Session style: short, one-handed, portrait, offline, no login

---

## 1. Pitch

You own an empty shopping mall. Shoppers arrive by bus and car, walk through the
corridors, and spend money in shops. Every empty unit is a decision:

- **Lease it** to a tenant → instant cash (the **advance deposit**) and a small,
  safe monthly rent.
- **Run it yourself** → big upfront investment, staff to hire and pay, stock to
  buy — but much higher income if you manage it well.

Grow from a single-floor strip mall into a multi-floor mega mall with a hotel,
cinema and food court.

**Inspiration:** the airport idle-tycoon genre (shoppers move along visible
paths, tap-to-upgrade bottom panel, income/min counter). We reuse the *genre
mechanics* only — all art, names, layout and UI are original.

---

## 2. Core loop

```
 Shoppers arrive ─► walk common areas ─► visit shops ─► spend ─► leave
        ▲                                                   │
        │                                                   ▼
  more footfall ◄── upgrade mall / open units ◄── cash (sales + rent)
```

| Loop | Length | Player action |
|---|---|---|
| Micro | 5–30 s | Watch shoppers, collect cash pops, tap an upgrade |
| Short | 2–5 min (1 game-month) | Pay salaries, receive rent, decide lease vs. own on a unit |
| Mid | 30–60 min | Unlock a new wing / floor, new shop categories |
| Long | days | Reach 5★ mall rating, open the next mall (city), prestige |

---

## 3. The mall (map)

- Portrait, top-down, grid-based. One **floor** = one scrollable map.
- Zones on each floor:
  - **Entrance** (bottom): bus stop + car park. Shoppers spawn here.
  - **Corridors** (common area): walkways with a waypoint graph shoppers follow.
  - **Units**: rectangular lots of size **S (1×1), M (2×1), L (2×2), XL (3×3)**.
  - **Amenities** (owner-only common facilities): restrooms, seating, fountain,
    information desk, escalators/lifts, ATM, kids play area, parking expansion.
- Locked units are shown greyed with a price tag; locked wings are fogged.
- Floor 1 → Floor 2 (food court) → Floor 3 (cinema + hotel lobby) → Rooftop.

---

## 4. Unit decisions — the heart of the game

Every unlocked **empty unit** offers three choices:

### 4.1 Lease (rent out)
| Property | Behaviour |
|---|---|
| Advance deposit | Paid to you **once**, immediately (3× monthly rent) |
| Monthly rent | Low but guaranteed, paid every game-month |
| Effort | Zero — no staff, no stock |
| Tenant | Random tenant from the category pool, with a satisfaction meter |
| Lease term | Each tenant signs for 2, 3, 6, 11, 12 or 24 game-months; at the end the tenant leaves and the deposit is repaid |
| Terminate early | You repay the **full deposit and lose 1 month of rent** (pay 4× rent) |
| Tenant cancels | Small monthly chance; 2 months' notice (rent keeps coming), then they leave and forfeit 1 month of rent from the deposit |
| Footfall effect | Tenant shops still attract shoppers (good for the whole mall) |

### 4.2 Own (open your own shop)
| Property | Behaviour |
|---|---|
| Build cost | Large upfront: construction + fit-out |
| Staff | Must hire (one-time hiring fee) and pay monthly salary |
| Stock | Each sale has a cost of goods (COGS %) |
| Maintenance | Monthly fixed cost, grows with level |
| Revenue | Per shopper served × average ticket × conversion |
| Upgrades | Service speed, ticket size, capacity, décor (attract more) |
| Close / convert | Sell fit-out for 40 % refund, unit becomes empty again |

### 4.3 Leave empty
Free, but empty units reduce mall rating slightly ("ghost mall" penalty).

**Design intent:** leasing is the early-game cash engine and safety net; owning
is the mid/late-game profit engine. A mixed strategy should always win.
Exact numbers → see [02-economy.md](02-economy.md).

---

## 5. Shop categories

| Category | Min size | Unlock | Notes |
|---|---|---|---|
| Clothing / dress shop | S | Start | Cheap, low ticket, high conversion |
| Toy shop | S | Start | Boosted by kids play area |
| Café / coffee | S | Start | Short visits, very high frequency |
| Electronics | M | Floor 1 wing B | High ticket, low conversion, expensive stock |
| Restaurant | M | Floor 2 | Long visit, needs seating amenity |
| Supermarket | L | Floor 1 wing C | Anchor store: + footfall for whole floor |
| Gym | L | Floor 2 | Monthly memberships (recurring income) |
| Cinema | XL | Floor 3 | Anchor; peaks in evening |
| Hotel | XL (+ upper floor) | Floor 3 | Room nights, separate guest flow, prestige item |

Each category has: base ticket, conversion %, visit duration, staff roles,
synergies (e.g. Restaurant + Cinema = +10 % both).

---

## 6. Staff (owned shops only)

| Role | Effect | Applies to |
|---|---|---|
| Cashier | Serves 1 queue; more cashiers = shorter queue | All |
| Sales assistant | + conversion % | Retail |
| Cook / barista | Service speed | Café, restaurant |
| Manager | − salary of others 5 %, auto-restock, + tenant-like reliability | All (1 per shop) |
| Housekeeping | Room turnover | Hotel |
| Security / cleaner | Mall-wide: + rating | Common area (owner) |

- Hiring: pick from 3 random candidates (skill ★1–★5, salary scales with skill).
- Salary paid every game-month. If you cannot pay → staff morale drops → service slows; after 2 missed months staff quit.
- Keep it light: no micromanaged shifts.

---

## 7. Shoppers (agents)

- Rendered as small coloured **dots/tokens** moving on paths (cheap, readable, like the reference genre).
- Each shopper has: wallet (budget), wish-list (1–3 categories), patience, speed.
- Flow: spawn → walk to wish-list shop → queue → buy (cash pop "+₹120") → maybe amenity (restroom/seating) → next shop → exit.
- If queue too long or shop missing → patience drops → leaves unhappy → lowers rating.
- VIP shoppers (gold dot) occasionally appear: large wallet.

---

## 8. Mall rating (★ 1–5)

Calculated from: cleanliness/amenities, variety of categories, average queue
time, empty-unit ratio, shopper happiness. Rating drives **footfall per minute**
and **tenant quality** (better tenants pay higher rent).

---

## 9. Progression & meta

- **Currencies:** Cash (soft). Gems (premium, earned via milestones only in v1 — no IAP).
- **Milestones / quests:** "Open 3 shops", "Lease 5 units", "Reach 2★" → cash + gems.
- **Offline earnings:** rent + 50 % of owned-shop profit, capped at 2 h (upgradable to 8 h).
- **Prestige (late):** sell mall → open in a new city with a permanent multiplier.
- **Events (later):** Sale season, festival (Diwali/Christmas/Eid) footfall boost.

---

## 10. UI layout (portrait)

```
┌───────────────────────────────┐
│ 💰 1.2M   💎 72      ⚙  📋     │  top bar: cash, gems, settings, quests
│ MALL NAME      INCOME/MIN 4.3K │
│                               │
│        (scrollable map)       │
│                               │
├───────────────────────────────┤
│ [ MALL ][ SHOPS ][ STAFF ]    │  bottom sheet: contextual upgrades
│  card   card   card           │
├───────────────────────────────┤
│ 🏬Floors  📈Stats 🏠Home 🛠Build 👥Staff │  nav bar
└───────────────────────────────┘
```

- Tap a unit → unit sheet (Lease / Own / details).
- Tap a shop → shop sheet (revenue, staff, upgrades, close).
- Pinch-zoom + drag-pan on the map.

---

## 3b. Shops are procedurally generated (implemented)

Each shop's interior is generated when you place it (and then never changes): counter shape and position, table
shapes/counts, shelf and rack rows, floor pattern… so no two cafés look alike. The generator keeps the door clear
and fills the unit, so **a bigger unit holds more furniture = more capacity**, and costs more:
rent, advance deposit, build cost, upgrade costs and the staff limit scale with `unit area ÷ smallest suitable unit`
(café S ×1 · M ×1.5 · L ×2.25 · XL ×4). The mall itself is one open hall: shoppers walk anywhere on the concourse
(no fixed lanes) and enter shops by their doors.

## 3d. Leasing, tenants and names (implemented)

Leasing a unit is a single action: the rent depends only on the unit's size and location (nearer the entrance and
more visible = dearer; upper floors cheaper). A **random tenant** moves in (any shop type that fits the unit and the
food-court rules, a random cuisine for restaurants) with a **random name**. Building your own shop still lets you pick the
type, and you can rename it or shuffle a random name. There is one currency, **cash** (no gems).

## 3c. Mall architecture (implemented)

Floors are planned like real malls: shops in **double-loaded rows** (two rows back to back, doors on opposite concourses),
a **cross passage** and an **atrium** (fountain, escalator) where the concourses meet, **anchors** (big units) in the corners,
and small shops flanking the **entrance lobby**. The **top floor is the food court**: restaurants face a shared
seating hall of tables and chairs, and only restaurants and cafés can be placed in its stalls. Restaurants cannot
open on other floors; cafés and every other shop can go anywhere they fit. A restaurant serves one **cuisine**
(biryani, fried chicken, pizza, burger, noodles, south Indian, sushi) chosen when it is built or leased.

## 10b. Bottom sheet by selection (implemented)

| You tap | Bottom area shows |
|---|---|
| nothing / map background | **Home**: floor overview (owned / leased / empty / locked) + navigation |
| an **owned shop** | **MENU** (price per item, −/+; unlock extra items) · **UPGRADES** (tables & chairs, equipment, décor…) · **STAFF** (hire, train skill, wages) · close shop |
| a **leased shop** | tenant, monthly rent, advance deposit, *End lease · repay deposit* |
| an **empty unit** | list of shop types that fit: **Lease +deposit** or **Build cost** for each |
| a **locked unit** | *Unlock for X* |
| a **closed floor** button | *Open floor for X* |

The map is much larger than the screen (floors 800 px wide): drag to scroll, pinch/wheel to zoom,
floor buttons on the left switch floors. Selecting a shop zooms the map to it above the sheet.

## 11. Tutorial and goals

**Tutorial** (new games only, about 3 minutes, `src/game/tutorial.ts`, text in `src/data/guide.json`). A coach card sits
above the bottom sheet and a pulsing gold ring marks the exact thing to tap. Steps: welcome → tap your café → how
prices work → open STAFF → hire a worker → tap an empty unit → lease or build → speed button and payday. A step ends
when the player does the thing (so it can never get stuck); read-only steps have a "Got it" button; "Skip tutorial" is
always on the card. Progress is saved (`state.tutorial`), so closing the app resumes the same step. Saves from before
the tutorial existed have no such field and never show it.

**Tasks** (after the tutorial). Under the cash sits the goal strip: it shows a finished task to claim ("Claim +2K · ..."),
otherwise the first unfinished one with its reward. Tapping it opens the **Tasks sheet**: finished tasks first (gold
Claim button), then open ones with a progress bar and their reward, then collected ones. Claiming pays the cash once
(`claimTask`, ids stored in `state.claimed`, an optional save field). Tasks and rewards are data in `src/data/guide.json`
(kind: shops, owned, staff, manager, cash, floors, rating; target; reward); `src/core/guide.ts` computes progress. 14 tasks,
about 530K cash in total: small early rewards (1.5–8K) that help the first expansions, large late ones (60–150K) for big
milestones. They are one-time, so they cannot be farmed, and no task is already finished in a fresh game (the rating
climbs by itself early on, so there is no rating task below 5 stars). A toast tells the player when a task is ready.

---

## 12. Out of scope for v1

Login, multiplayer, IAP, ads, cloud sync (except Playables' built-in), staff
shifts, detailed inventory, procedurally generated maps.
