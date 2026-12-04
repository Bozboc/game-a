import Phaser from 'phaser';
import { findCategory, findCuisine } from '../../core/catalog';
import { formatShort } from '../../core/format';
import { defaultDoor } from '../../core/layout';
import { generateShopPlan } from '../../core/shopgen';
import { UNIT_SIZE_PX } from '../../core/types';
import type { UnitLayout, UnitState } from '../../core/types';
import { CameraController } from '../CameraController';
import { ShopperLayer } from '../ShopperLayer';
import { findUnit } from '../../core/catalog';
import { COLORS, FONT, MAP_PAD, SERVICES_KEY, TOP_INSET } from '../config';
import type { Services } from '../config';
import { drawBareFloor, drawInterior, drawWalls } from '../shopDraw';
import type { GameStore } from '../store';

/** Zoom used when the player first sees a floor and when a shop is selected (CSS px per world px). */
const START_ZOOM = 1.0;
const FOCUS_ZOOM = 1.25;
const INK = COLORS.ink;
const FASCIA = 16; // depth of the shop-front sign band, drawn on the concourse side of the wall
const hex = (css: string): number => parseInt(css.replace('#', ''), 16);

/**
 * The mall: one hall with an outer wall, a tiled concourse, and shops built flush against each other, each with
 * its own walls, door, sign and generated interior. There are no lanes: the whole concourse is open floor.
 */
export class MallScene extends Phaser.Scene {
  private services!: Services;
  private store!: GameStore;
  private controller!: CameraController;
  private worldLayer!: Phaser.GameObjects.Container;
  private unitLayer!: Phaser.GameObjects.Container;
  private selectGfx!: Phaser.GameObjects.Graphics;
  private shoppers!: ShopperLayer;
  private stopVisits?: () => void;

  constructor() {
    super('Mall');
  }

  /** Current map zoom in CSS-pixel terms, shown in the debug line. */
  get zoomCss(): number {
    return this.controller ? this.controller.zoomCss : 1;
  }

  create(): void {
    this.services = this.registry.get(SERVICES_KEY) as Services;
    this.store = this.services.store;

    this.worldLayer = this.add.container(0, 0);
    this.unitLayer = this.add.container(0, 0);
    this.shoppers = new ShopperLayer(this, this.store.floor, this.services.dpr);
    this.selectGfx = this.add.graphics();
    this.stopVisits = this.store.sim.on((e) => {
      if (e.type === 'Visit') this.shoppers.spawnVisit(e, findUnit(this.store.catalog, e.unitId));
    });

    this.layoutCamera();
    this.controller = new CameraController(
      this,
      this.cameras.main,
      { w: this.store.floor.width, h: this.store.floor.height },
      this.services.dpr,
    );
    this.controller.on('tap', (x: number, y: number) => this.onTap(x, y));

    this.drawFloor();
    this.resetView();

    this.store.on('state', this.redrawUnits, this);
    this.store.on('sheet', this.onSheet, this);
    this.store.on('floor', this.onFloor, this);
    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => {
      this.store.off('state', this.redrawUnits, this);
      this.store.off('sheet', this.onSheet, this);
      this.store.off('floor', this.onFloor, this);
      this.scale.off('resize', this.onResize, this);
      this.stopVisits?.();
      this.shoppers.clear();
    });
  }

  override update(_time: number, delta: number): void {
    this.store.sim.advance(delta / 1000);
    this.shoppers.update(delta);
    this.controller.update();
  }

  // ---------------------------------------------------------------- camera

  /** The map only renders between the HUD (top) and the bottom sheet/footer. */
  private layoutCamera(): void {
    const { dpr } = this.services;
    const h = Math.max(1, this.scale.height - (TOP_INSET + this.store.footerHeight) * dpr);
    this.cameras.main.setViewport(0, TOP_INSET * dpr, this.scale.width, h);
  }

  private onResize(): void {
    this.layoutCamera();
    this.controller.refit();
  }

  /** First view of a floor: the left end of the mall at a readable zoom, with the first shops in sight. */
  private resetView(): void {
    const floor = this.store.floor;
    const mine = floor.units.find((u) => {
      const st = this.store.state.units[u.id];
      return st && (st.status === 'owned' || st.status === 'leased');
    });
    this.controller.setWorld(floor.width, floor.height);
    this.controller.resetAt(START_ZOOM, -MAP_PAD, (mine ? mine.y : 0) - 40);
  }

  private onFloor(): void {
    this.layoutCamera();
    this.shoppers.setFloor(this.store.floor);
    this.drawFloor();
    this.resetView();
  }

  private onSheet(): void {
    this.layoutCamera();
    this.controller.refit();
    this.drawSelection();
    const sheet = this.store.sheet;
    if (sheet?.type === 'unit') {
      const u = this.store.floor.units.find((x) => x.id === sheet.id);
      if (u) {
        const s = UNIT_SIZE_PX[u.size];
        this.controller.focus(u.x + s.w / 2, u.y + s.h / 2, Math.max(this.controller.zoomCss, FOCUS_ZOOM));
      }
    }
  }

  private onTap(x: number, y: number): void {
    const hit = this.store.floor.units.find((u) => {
      const s = UNIT_SIZE_PX[u.size];
      return x >= u.x && x <= u.x + s.w && y >= u.y && y <= u.y + s.h;
    });
    if (hit) this.store.openUnit(hit.id);
    else this.store.closeSheet();
  }

  // ---------------------------------------------------------------- the hall

  /** (Re)build everything that belongs to the current floor except the shops. */
  private drawFloor(): void {
    this.worldLayer.removeAll(true);
    const floor = this.store.floor;
    const add = (o: Phaser.GameObjects.GameObject | undefined): void => {
      if (o) this.worldLayer.add(o);
    };
    const { width: W, building } = floor;
    const wide = 900;

    // outside the building
    add(this.add.rectangle(-wide, -wide, W + wide * 2, floor.height + wide * 2, 0xdfe5f0).setOrigin(0, 0));
    if (floor.road) {
      add(this.add.rectangle(-wide, building.h, W + wide * 2, floor.road.y - building.h, 0xe9edf5).setOrigin(0, 0)); // pavement
      add(this.add.rectangle(-wide, floor.road.y, W + wide * 2, floor.road.height, COLORS.road).setOrigin(0, 0));
      const dashes = this.add.graphics().fillStyle(COLORS.roadLine);
      for (let x = -wide; x < W + wide; x += 26) dashes.fillRect(x, floor.road.y + floor.road.height / 2 - 1.5, 14, 3);
      add(dashes);
      add(this.makeImage('bus', W / 2 - 80, floor.road.y + (floor.road.height - 160 / 3) / 2, 160));
    }

    // concourse floor: light tiles
    const hall = this.add.graphics();
    hall.fillStyle(0xf7f9fd).fillRect(0, 0, W, building.h);
    hall.lineStyle(1.5, 0xe6ebf5);
    for (let x = 64; x < W; x += 64) hall.lineBetween(x, 0, x, building.h);
    for (let y = 64; y < building.h; y += 64) hall.lineBetween(0, y, W, y);
    add(hall);

    // a round carpet under the fountain, like a mall atrium
    const fountain = floor.props.find((p) => p.key === 'fountain');
    if (fountain) {
      const cx = fountain.x + fountain.w / 2;
      const cy = fountain.y + fountain.w / 2;
      const rug = this.add.graphics();
      rug.fillStyle(0xe6edfa).fillCircle(cx, cy, fountain.w * 0.95);
      rug
        .lineStyle(3, 0xd3def2)
        .strokeCircle(cx, cy, fountain.w * 0.95)
        .strokeCircle(cx, cy, fountain.w * 0.78);
      add(rug);
    }

    // painted zones, e.g. the food court's warm seating hall with its sign
    for (const z of floor.zones ?? []) {
      const g = this.add.graphics();
      g.fillStyle(0xfff1dc).fillRect(z.x, z.y, z.w, z.h);
      g.lineStyle(1.5, 0xf2dcbc);
      for (let x = z.x + 32; x < z.x + z.w; x += 64) g.lineBetween(x, z.y, x, z.y + z.h);
      for (let y = z.y + 32; y < z.y + z.h; y += 64) g.lineBetween(z.x, y, z.x + z.w, y);
      add(g);
      add(this.pill(z.x + z.w / 2, z.y + 14, z.label, 0xffffff, INK, '#C9741B', 11));
    }

    for (const p of floor.props) {
      if (p.key === 'diningset') add(this.diningSet(p.x, p.y, p.w));
      else add(this.makeImage(p.key, p.x, p.y, p.w));
    }
    this.drawOuterWall(floor.entrance, add);
    this.redrawUnits();
  }

  /** A round table with four chairs, drawn in code (the food court has dozens). */
  private diningSet(x: number, y: number, w: number): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    const cx = x + w / 2;
    const cy = y + w / 2;
    const chair = w * 0.2;
    g.fillStyle(0xf2a05a).lineStyle(1.6, INK);
    for (const [dx, dy] of [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ] as const) {
      g.fillRoundedRect(cx + dx * w * 0.38 - chair / 2, cy + dy * w * 0.38 - chair / 2, chair, chair, 3);
      g.strokeRoundedRect(cx + dx * w * 0.38 - chair / 2, cy + dy * w * 0.38 - chair / 2, chair, chair, 3);
    }
    g.fillStyle(0xffffff)
      .fillCircle(cx, cy, w * 0.27)
      .lineStyle(2, INK)
      .strokeCircle(cx, cy, w * 0.27);
    return g;
  }

  private drawOuterWall(
    entrance: { x: number; y: number; w: number; h: number } | undefined,
    add: (o: Phaser.GameObjects.GameObject | undefined) => void,
  ): void {
    const { width: W, building } = this.store.floor;
    const g = this.add.graphics().lineStyle(6, INK);
    const t = 3;
    g.lineBetween(t, t, W - t, t)
      .lineBetween(t, t, t, building.h - t)
      .lineBetween(W - t, t, W - t, building.h - t);
    const bottom = building.h - t;
    if (entrance) {
      g.lineBetween(t, bottom, entrance.x, bottom).lineBetween(entrance.x + entrance.w, bottom, W - t, bottom);
      g.fillStyle(0xc4d8f3)
        .fillRoundedRect(entrance.x, bottom - 8, entrance.w, 16, 3)
        .lineStyle(2.5, INK)
        .strokeRoundedRect(entrance.x, bottom - 8, entrance.w, 16, 3);
      add(g);
      add(this.label(entrance.x + entrance.w / 2, bottom + 22, 'ENTRANCE', 10, COLORS.inkCss));
    } else {
      g.lineBetween(t, bottom, W - t, bottom);
      add(g);
    }
  }

  // ---------------------------------------------------------------- shops

  /** Draw every unit of the current floor from the game state (called after any change). */
  private redrawUnits(): void {
    this.unitLayer.removeAll(true);
    for (const layout of this.store.floor.units) {
      const state = this.store.state.units[layout.id];
      if (state) this.drawUnit(layout, state);
    }
    this.drawSelection();
  }

  private drawUnit(layout: UnitLayout, state: UnitState): void {
    const { w, h } = UNIT_SIZE_PX[layout.size];
    const c = this.add.container(layout.x, layout.y);
    this.unitLayer.add(c);
    const cat = findCategory(this.store.catalog, state.category);
    const g = this.add.graphics();
    c.add(g);

    if ((state.status === 'owned' || state.status === 'leased') && cat) {
      const plan = generateShopPlan(cat.id, layout.size, state.seed, layout.facing);
      drawInterior(g, plan, hex(cat.color));
      drawWalls(g, w, h, layout.facing, plan.door);
      const owned = state.status === 'owned';
      const cuisine = findCuisine(this.store.catalog, state.cuisine);
      this.fascia(
        c,
        layout,
        cuisine ? cuisine.name : cat.name,
        hex(cuisine ? cuisine.color : cat.color),
        '#FFFFFF',
        owned ? { text: 'OWNED', fill: 0x2ebd6b } : { text: 'LEASED', fill: 0xf2b33d, color: COLORS.inkCss },
      );
      return;
    }

    const locked = state.status === 'locked';
    drawBareFloor(g, w, h, locked);
    drawWalls(g, w, h, layout.facing, locked ? null : defaultDoor(layout));
    if (locked) {
      this.fascia(c, layout, 'CLOSED', 0x9aa6c2, '#FFFFFF');
      const lock = this.makeImage('icon-lock', w / 2 - 20, h / 2 - 34, 40);
      if (lock) c.add(lock);
      c.add(this.pill(w / 2, h / 2 + 24, formatShort(layout.unlockCost), 0xffffff, INK, COLORS.inkCss));
    } else {
      this.fascia(c, layout, 'TO LET', 0xb3bdd3, '#FFFFFF');
      const board = this.add
        .graphics()
        .fillStyle(0xffffff)
        .fillRoundedRect(w / 2 - 38, h / 2 - 18, 76, 36, 8)
        .lineStyle(2, INK)
        .strokeRoundedRect(w / 2 - 38, h / 2 - 18, 76, 36, 8);
      c.add(board);
      c.add(this.label(w / 2, h / 2 - 5, 'TO LET', 12, '#E5484D'));
      c.add(this.label(w / 2, h / 2 + 9, 'tap to lease or build', 7.5, COLORS.muted));
    }
  }

  /** Shop-front sign on the concourse side of a unit: name, plus an owned/leased badge. */
  private fascia(
    c: Phaser.GameObjects.Container,
    layout: UnitLayout,
    name: string,
    fill: number,
    textColor: string,
    badge?: { text: string; fill: number; color?: string },
  ): void {
    const { w, h } = UNIT_SIZE_PX[layout.size];
    const horizontal = layout.facing === 'N' || layout.facing === 'S';
    const len = (horizontal ? w : h) - 16;
    const x = layout.facing === 'E' ? w : layout.facing === 'W' ? -FASCIA : 8;
    const y = layout.facing === 'S' ? h : layout.facing === 'N' ? -FASCIA : 8;
    const bw = horizontal ? len : FASCIA;
    const bh = horizontal ? FASCIA : len;
    const g = this.add
      .graphics()
      .fillStyle(fill)
      .fillRoundedRect(x, y, bw, bh, 5)
      .lineStyle(1.8, INK)
      .strokeRoundedRect(x, y, bw, bh, 5);
    c.add(g);
    const text = this.label(x + bw / 2, y + bh / 2, name, 9.5, textColor);
    if (!horizontal) text.setAngle(layout.facing === 'E' ? 90 : -90);
    if (badge && horizontal && bw > 88) {
      text.setX(x + bw / 2 - 18);
      c.add(text);
      c.add(this.pill(x + bw - 26, y + bh / 2, badge.text, badge.fill, INK, badge.color ?? '#FFFFFF', 7.5));
    } else {
      c.add(text);
    }
  }

  /** Blue outline around the unit whose sheet is open. */
  private drawSelection(): void {
    this.selectGfx.clear();
    const sheet = this.store.sheet;
    if (sheet?.type !== 'unit') return;
    const u = this.store.floor.units.find((x) => x.id === sheet.id);
    if (!u) return;
    const s = UNIT_SIZE_PX[u.size];
    this.selectGfx.lineStyle(5, COLORS.royal).strokeRect(u.x - 1, u.y - 1, s.w + 2, s.h + 2);
  }

  // ---------------------------------------------------------------- helpers

  /** An SVG-backed image at (x, y), scaled to a display width, keeping its aspect ratio. */
  private makeImage(key: string, x: number, y: number, width: number): Phaser.GameObjects.Image | undefined {
    if (!this.textures.exists(key)) return undefined;
    const img = this.add.image(x, y, key).setOrigin(0, 0);
    img.setDisplaySize(width, (width * img.height) / img.width);
    return img;
  }

  private label(x: number, y: number, text: string, size: number, color: string): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, text, {
        fontFamily: FONT,
        fontStyle: '800',
        fontSize: `${size}px`,
        color,
        align: 'center',
        resolution: this.services.dpr * 2,
      })
      .setOrigin(0.5);
  }

  /** A small rounded badge centred on (cx, cy). */
  private pill(
    cx: number,
    cy: number,
    text: string,
    fill: number,
    stroke: number,
    color: string,
    size = 9,
  ): Phaser.GameObjects.Container {
    const t = this.add
      .text(0, 0, text, {
        fontFamily: FONT,
        fontStyle: '900',
        fontSize: `${size}px`,
        color,
        resolution: this.services.dpr * 2,
      })
      .setOrigin(0.5);
    const w = t.width + 12;
    const hgt = size + 8;
    const g = this.add
      .graphics()
      .fillStyle(fill)
      .fillRoundedRect(-w / 2, -hgt / 2, w, hgt, hgt / 2)
      .lineStyle(1.6, stroke)
      .strokeRoundedRect(-w / 2, -hgt / 2, w, hgt, hgt / 2);
    return this.add.container(cx, cy, [g, t]);
  }
}
