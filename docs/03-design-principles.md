# 03 — Visual Design Principles & Design System

## 1. Principles

1. **Readable at thumb distance.** A 6-inch phone at arm's length: every shop must be identifiable by colour + icon, not by text.
2. **Flat, soft, clean.** Flat vector shapes, rounded corners, thin dark outlines, light background. No gradients except subtle UI highlights. No textures.
3. **Movement tells the story.** Shoppers are simple dots on visible paths; money pops show where income comes from.
4. **Colour has meaning.** Each shop category owns one hue. Green = money/positive, red = cost/warning, gold = premium/VIP.
5. **One focal point at a time.** Only the next sensible action glows/pulses.
6. **Original, not a clone.** Same genre language as airport idle games, but our own palette, icons, map and names.
7. **Cheap to render.** Everything is atlas sprites or simple shapes — target 60 fps on low-end Android.

## 2. Perspective & grid

- **Pure top-down orthographic** (no isometric). Walls are drawn as thick lines.
- **Base tile: 64 px** logical (rendered at 2× on high-DPI). Units snap to the tile grid.
- Unit sizes: S = 2×2 tiles, M = 3×2, L = 3×3, XL = 4×4.
- Corridors ≥ 2 tiles wide. Waypoint dots every 1–2 tiles (only visible in debug or as a subtle path).

## 2b. Style revision (v2 — closer to the airport-idle genre look)

Revised after owner feedback. Same genre language, original art:
- **Floor** is near-white (`#F7F9FD`); each shop is a **zone**: thin rounded outline (`#C9D1E3`, 2.5 px) with a small **purple label** (`#8A63B8`) at the top. No heavy black walls.
- Props use a navy ink outline (`#2F3D63`, ~2.25 px), white / pale-blue fills, slate-blue machines (`#52648F`), and **blue head-and-shoulders staff tokens** (`#3B6FD1`) behind desks.
- Walkways are drawn as **thin light lines** with green shopper dots on them.
- **Road** is blue-grey (`#A8B3CC`) with a white dashed line; the **bus** is a white capsule with a 2×7 seat grid, passengers filled green.
- **Bush plant** with scalloped top in a blue-grey pot.
- **Coin**: flat gold disc with inner ring and highlight. **Gem**: purple faceted diamond.
- **Footer**: blue-grey ground holding two rounded panels — (1) segmented tabs + three upgrade cards with a **royal-blue buy button** (`#3A55D6`, gold coin, white number, darker bottom edge) and `old → new` values (new in green); (2) a nav bar with navy glyph icons, a greyed locked slot, and the active item on a light-blue pill.
- Top bar: coin and gem counters, tasks (red notification dot) and settings icons, white name card, white **INCOME / MIN** card.

Source art: `assets-src/props/*.svg`, `assets-src/ui/*.svg`. Preview: `mockups/floor1.html`.

## 3. Colour tokens (v1 — see 2b for the revised palette where they differ)

| Token | Hex | Use |
|---|---|---|
| `bg.floor` | `#F4F6FB` | Mall floor |
| `bg.outside` | `#D9DFEA` | Road / parking |
| `line.wall` | `#2E3A59` | Walls, outlines (2–3 px) |
| `ui.primary` | `#3D5AFE` | Primary buttons |
| `ui.surface` | `#FFFFFF` | Cards, sheets |
| `ui.muted` | `#8A94A6` | Secondary text, locked |
| `money.pos` | `#2EBD6B` | Income, shopper dots, "+" pops |
| `money.neg` | `#E5484D` | Costs, warnings |
| `premium` | `#F5B800` | Gems, VIP shoppers, stars |
| `cat.clothing` | `#E86FA8` | Pink |
| `cat.toys` | `#FF9F43` | Orange |
| `cat.cafe` | `#A0704B` | Brown |
| `cat.electronics` | `#2D9CDB` | Blue |
| `cat.restaurant` | `#EB5757` | Red-coral |
| `cat.supermarket` | `#27AE60` | Green |
| `cat.gym` | `#9B51E0` | Purple |
| `cat.cinema` | `#333F66` | Navy |
| `cat.hotel` | `#C79A3B` | Gold-brown |
| `amenity` | `#6FCF97` | Plants, seating, restrooms |

Leased units use the category colour at **50 % saturation** with a "🔑 Leased" tag, so owned vs. leased is visible at a glance.

## 4. Typography

- **Font:** *Nunito* (SIL OFL) — rounded, friendly, great digits. Fallback: system-ui.
- Sizes (logical px): Title 28 bold · Header 20 bold · Body 16 semibold · Caption 13 semibold.
- Numbers always use tabular figures and short-scale (1.2K, 3.4M).

## 5. Iconography

- Line + fill duotone style, 2 px stroke, rounded caps, 48×48 grid.
- Prop sprites (shelves, tables, tills, beds, screens) drawn as simple geometric shapes in SVG, outline `line.wall`, fill from category colour tints.
- UI icons: Tabler Icons / Lucide (MIT/ISC) for settings, stats, lock, etc.

## 6. UI components

| Component | Spec |
|---|---|
| Top bar | Translucent white, cash + gems pills, income/min badge |
| Bottom sheet | White, 24 px radius, tabs (segmented control), 3 upgrade cards visible |
| Upgrade card | Title, `Lv n`, `old → new` (new in green), price button (primary, coin icon) |
| Primary button | 48 px tall min, 16 px radius, disabled = 40 % opacity |
| Floating pop | "+120" in `money.pos`, rises 24 px and fades over 0.8 s |
| Toast | Top-centre, 2.5 s |
| Tap target | ≥ 44 × 44 px |

## 7. Motion

- Ease-out for UI (200 ms), ease-in-out for camera (350 ms).
- Shopper dots move at constant speed along paths; tiny 1-px bob optional.
- Purchase: shop briefly scales 1.0 → 1.05 → 1.0.
- Respect a "Reduce motion" setting (disable bob/scale).

## 8. Audio direction

Soft ambient mall hum, light coin "tink" on sales (rate-limited), satisfying "ka-ching" on big unlocks. Separate music / SFX toggles (Playables-compatible).

## 9. Accessibility

- Never rely on colour alone: every category also has an icon.
- Text contrast ≥ 4.5:1 on UI surfaces.
- Global UI scale option (100 / 115 / 130 %).
