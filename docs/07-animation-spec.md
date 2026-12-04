# 07 — Animation Spec

Derived from a 26.8 s screen recording of an airport idle game (the reference
for our genre feel). Timings below were **eyeballed from frames sampled every
0.15–0.25 s**, so treat them as ±100 ms. We reproduce the *behaviours*, with our
own art, names and layout.

## 1. What the recording shows

| # | Animation | Trigger | What you see | Approx. timing |
|---|---|---|---|---|
| 1 | **Walker dots** | Always on | Green dots glide at constant speed along the light path lines. Several queue in a short row (~14 px apart) at each station. The lead dot at a station gets a **ring** (service progress). | Full route ≈ the "Faster Walking" value (11.6 s) |
| 2 | **Income text** | A dot finishes at a station | Small green bold "+14" appears over the station, drifts up ~12 px and fades | ~0.6 s |
| 3 | **Coin burst → counter** | Income earned, ads-pole reward, or purchase | 2–4 gold coins (~16 px) spawn together with small random offsets, then fly in an arc to the coin counter top-left. They overlap the digits on arrival and the number changes | 0.4–0.7 s per coin, staggered ~60–80 ms |
| 4 | **Spend coins** | Tap a buy button | Coins travel between the counter and the purchase target / button; the price on the button updates | ~0.5 s |
| 5 | **Upgrade chevrons** | Upgrade bought | Two stacked light-green **chevrons (⌃⌃)** pop over the upgraded object, rise slightly and fade. Rapid taps (~0.5 s apart) stack repeated pops. For the big object (plane) the chevrons are larger and its seat squares tint pale green | 0.5–0.8 s |
| 6 | **Card refresh** | Upgrade bought | `Lv n` increments; the `old → new` line **flashes a light-green background** and shows the next step; the price changes | ~0.6 s flash |
| 7 | **Press ripple** | Finger down on a button | Small grey-blue circle at the touch point | ~0.25 s |
| 8 | **Income/min** | Income rises | Value is green and steps up (602 → 631 → 661 → 700) as upgrades land | instant step, optional count-up |
| 9 | **Bonus signpost** | Reward accumulated | A pole on the left with a gold coin tag + small play badge **pops in** (~4.5 s) and its number counts up (+3,307 → +3,506) while idle | pop ~0.3 s |
| 10 | **Tab switch** | Tap segment (AIRPORT / PLANE) | Light-blue highlight moves to the tapped segment; the card row swaps (2 ↔ 3 cards) | ≤ 0.2 s |
| 11 | **Page switch** | Tap nav item | The map is replaced by a full page (Crew / Shop / Routes), title changes ("NEW YORK" → "MY CREW"), nav pill moves and the icon turns bright blue | ≤ 0.3 s |
| 12 | **Vehicle/plane state** | Cycle | Plane seat grid fills with green squares as passengers board, then clears and refills | per cycle |

Not game animation (ignore): the screen-recorder dialog at 0–1.5 s and the
system panels from 24.5 s on.

## 2. How we implement it (Phaser)

All of these are **view-layer effects** driven by core events
(`SaleMade`, `UpgradeBought`, `MonthEnded`). The simulation never waits for
an animation.

| Effect | Implementation |
|---|---|
| Walker dots | Pooled `Image`/`Arc` objects following waypoint edges; position from sim state, interpolated per frame |
| Service ring | One `Graphics` arc per station lead dot, angle = service progress |
| Income text | Pooled `Text`; tween `y −12`, `alpha 1→0`, 600 ms, `Sine.easeOut` |
| Coin burst | Pool of 40 coin sprites. Spawn N (2–4), each tween along a quadratic Bézier (start → control → counter), `Quad.easeIn`, 450–650 ms, 70 ms stagger. On arrival: counter "bump" (`scale 1→1.12→1`, 120 ms) + number roll-up |
| Chevrons | Sprite of the two-chevron icon; tween `y −14`, `alpha 0.9→0`, 600 ms; plane/large objects use scale 1.6 and tint overlay |
| Card refresh | Tween the `old → new` row background from `#DFF5E6` → transparent over 600 ms |
| Press ripple | Circle, scale 0.4→1.2, alpha .5→0, 250 ms at pointer position |
| Bonus signpost | `Back.easeOut` scale 0→1 in 300 ms; text counter driven by sim value |
| Tab / page switch | Tween highlight x position 180 ms `Cubic.easeInOut`; page fade/slide 250 ms |

## 3. Rules and budgets

- **Cap:** max 40 live coins and 8 chevron pops at once; merge extra income events into one burst (a bigger coin).
- **Pooling only** — no per-frame allocation.
- **Rate-limit** income text (≤ 6/s) and coin SFX (≤ 8/s).
- **Reduce motion** setting: no coin flight/chevron rise; counters still update.
- **Playables:** pause all tweens on `onPause`, resume on `onResume`.
- Animation must never block input; every button responds on pointer-down.

## 4. Mock-up status

`mockups/floor1.html` now demonstrates rows 1–9 and 12 of the table: walking
shoppers (they enter, walk the lanes, are served with a ring, pay, walk back),
income text, coin burst, spend coins, upgrade chevrons, card flash, press
ripple, tab/nav changes and the tap-to-collect bonus signpost. Tap a shop for
the Lease / Build card (Lease out sends the advance deposit as a coin burst).
Page switches (row 11) are not mocked. Mock values are placeholders; the real
numbers come from `docs/02-economy.md`.
