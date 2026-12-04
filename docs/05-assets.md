# 05 — 2D Assets: Sources & Plan

## 1. Strategy

The target look (flat, outlined, top-down props on a light floor) is **simple
geometric art**. The most consistent and license-safe route is:

1. **Draw our own props as SVG** (shelves, tills, tables, beds, screens, plants,
   escalators) following [03-design-principles.md](03-design-principles.md).
   These are simple shapes — Claude can generate first drafts, then refine in
   Figma / Inkscape.
2. Use **CC0 / permissive packs** for prototyping and UI icons.
3. Pack everything into texture atlases at build time.

Never use art, logos or screenshots from the reference airport game or any
commercial title.

## 2. Free sources (verify license on each download)

| Source | License | Good for |
|---|---|---|
| [Kenney.nl](https://kenney.nl/assets) — *UI Pack*, *Game Icons*, *Furniture Kit* (has 2D top-down sprites), *Roguelike Indoor* | **CC0** | Prototype props, UI frames, icons |
| [OpenGameArt.org](https://opengameart.org) | Mixed (filter CC0) | Extra props |
| [itch.io game assets](https://itch.io/game-assets/free/tag-top-down) | Varies per pack | Check each license |
| [Tabler Icons](https://tabler.io/icons) | MIT | UI icons |
| [Lucide](https://lucide.dev) | ISC | UI icons |
| [game-icons.net](https://game-icons.net) | CC BY 3.0 (**attribution required**) | Category glyphs |
| [Google Fonts — Nunito](https://fonts.google.com/specimen/Nunito) | SIL OFL | Game font |
| Kenney audio packs / [freesound.org](https://freesound.org) (CC0 filter) | CC0 | SFX |

## 3. Asset list (v1)

**Map:** floor tiles, wall segments (straight/corner/T), doors, entrance glass, road, bus, car, parking lines, escalator, lift, stairs.

**Amenities:** plant pot, bench, fountain, restroom sign block, info desk, ATM, kids play area, trash bin.

**Per category (S/M/L variants):** storefront frame + 3–4 interior props
- Clothing: racks, mannequin, fitting room
- Toys: shelves, toy bins
- Café: counter, espresso machine, small tables
- Electronics: display tables, TV wall
- Restaurant: tables + chairs, kitchen pass
- Supermarket: aisles, checkout lanes
- Gym: treadmills, weights
- Cinema: screen, seat rows, ticket booth
- Hotel: reception, beds (on hotel floor)

**Characters:** shopper dot (normal/VIP/unhappy), staff token (cap icon per role).

**UI:** coin, gem, star, lock, key (leased), settings, quests, stats, floors, build, staff icons; button & card 9-slices.

## 3b. Status (Dec 2026)

Drawn so far, all original SVG in `assets-src/`: 9 shop units (café, clothing, toys, electronics, restaurant,
supermarket, gym, cinema, hotel) + locked unit; amenities (escalator, restroom, info desk, ATM, kids area, bench,
plant, globe fountain, queue posts); bus; 4 shopper and 5 staff tokens; coin, gem and 7 UI icons.
View them all in `mockups/props-gallery.html`. Remaining: car/parking sprites, rooftop and hotel upper-floor art,
app icon and splash, and the sprite-atlas build step.

## 4. Pipeline

```
assets-src/*.svg ──(svgo + resvg @1x/@2x)──► PNG ──(free-tex-packer / TexturePacker)──► public/assets/atlas*.png + .json
```

## 5. License log

Keep `assets-src/LICENSES.md`: one row per external file → source URL, author, license, attribution text. Attribution-required items are listed on the in-game Credits screen.
