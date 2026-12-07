import Phaser from 'phaser';
import { findCategory, findCuisine } from '../../core/catalog';
import { formatShort } from '../../core/format';
import { defaultDoor } from '../../core/layout';
import { generateShopPlan, visibleShapes } from '../../core/shopgen';
import { currentCapacity } from '../../core/shop';
import { UNIT_SIZE_PX } from '../../core/types';
import type { UnitLayout, UnitState } from '../../core/types';
import { CameraController } from '../CameraController';
import { ShopperLayer } from '../ShopperLayer';
import { findUnit } from '../../core/catalog';
import { COLORS, FONT, HUD_PAD, MAP_PAD, SERVICES_KEY, TOP_INSET } from '../config';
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
  private hintGfx!: Phaser.GameObjects.Graphics;
  private shoppers!: ShopperLayer;
  private fxLayer!: Phaser.GameObjects.Container;
  /** Status of each unit the last time it was drawn, to spot what just changed (built, leased, unlocked). */
  private lastStatus = new Map<string, string>();
  /** Drawn shops by unit id: a unit is only redrawn when something visible about it changed. */
  private unitCache = new Map<string, { sig: string; look: string; c: Phaser.GameObjects.Container }>();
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
    this.fxLayer = this.add.container(0, 0);
    this.selectGfx = this.add.graphics();
    this.hintGfx = this.add.graphics();
    this.stopVisits = this.store.sim.on((e) => {
      if (e.type === 'MarketUpdated') this.redrawUnits();
      if (e.type === 'Visit') this.shoppers.spawnVisit(e, findUnit(this.store.catalog, e.unitId));
    });

    this.layoutCamera();
    this.controller = new CameraController(
      this,
      this.cameras.main,
      { w: this.store.floor.width, h: this.store.floor.height },
      this.services.dpr,
      MAP_PAD,
      MAP_PAD + HUD_PAD,
    );
    this.controller.on('tap', (x: number, y: number) => this.onTap(x, y));

    this.drawFloor();
    this.resetView();

    this.store.on('state', this.redrawUnits, this);
    this.store.on('fx', this.onFx, this);
    this.store.on('sheet', this.onSheet, this);
    this.store.on('floor', this.onFloor, this);
    this.store.on('tutorial', this.showHint, this);
    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => {
      this.store.off('state', this.redrawUnits, this);
      this.store.off('fx', this.onFx, this);
      this.store.off('sheet', this.onSheet, this);
      this.store.off('floor', this.onFloor, this);
      this.store.off('tutorial', this.showHint, this);
      this.scale.off('resize', this.onResize, this);
      this.stopVisits?.();
      this.shoppers.clear();
    });
  }

  override update(_time: number, delta: number): void {
    this.store.sim.advance((delta / 1000) * this.store.timeScale);
    this.shoppers.update(delta);
    this.controller.update();
    this.drawHint();
  }

  /** Tutorial: a step points at a unit: bring it into view. */
  private showHint(): void {
    const id = this.store.guide.hintUnit;
    const u = id ? this.store.floor.units.find((x) => x.id === id) : undefined;
    if (!u) return;
    const s = UNIT_SIZE_PX[u.size];
    this.controller.focus(u.x + s.w / 2, u.y + s.h / 2, this.controller.zoomCss);
  }

  /** Tutorial: a pulsing gold outline around the unit the current step points at. */
  private drawHint(): void {
    const g = this.hintGfx;
    g.clear();
    const id = this.store.guide.hintUnit;
    const u = id ? this.store.floor.units.find((x) => x.id === id) : undefined;
    if (!u) return;
    const s = UNIT_SIZE_PX[u.size];
    const pulse = 0.5 + 0.5 * Math.sin(this.time.now / 180);
    g.lineStyle(6, 0xf2b33d, 0.55 + pulse * 0.45);
    g.strokeRect(u.x - 4 - pulse * 3, u.y - 4 - pulse * 3, s.w + 8 + pulse * 6, s.h + 8 + pulse * 6);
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
    this.controller.resetAt(START_ZOOM, -MAP_PAD, (mine ? mine.y : 0) - HUD_PAD - 30);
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
    this.unitCache.clear();
    this.unitLayer.removeAll(true);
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
    const warned = new Set(this.store.alerts().map((a) => a.unitId));
    for (const layout of this.store.floor.units) {
      const state = this.store.state.units[layout.id];
      if (!state) continue;
      // prices, staff and upgrades do not change how a shop looks, so most commands redraw nothing
      const warn = warned.has(layout.id);
      const sig = [state.status, state.category, state.seed, state.name, state.cuisine, warn].join('|');
      // how furnished and staffed an owned shop is (seats and staff you have bought show up inside it)
      const look =
        state.status === 'owned'
          ? `${currentCapacity(this.store.catalog, state)}:${Object.values(state.staff).reduce((n, x) => n + x.count, 0)}`
          : '';
      const cached = this.unitCache.get(layout.id);
      if (cached?.sig === sig && cached.look === look) {
        this.lastStatus.set(layout.id, state.status);
        continue;
      }
      cached?.c.destroy();
      const c = this.drawUnit(layout, state, warn);
      this.unitCache.set(layout.id, { sig, look, c });
      if (cached && cached.sig === sig) this.upgradeFx(layout, c); // same shop, more furniture or staff
      const before = this.lastStatus.get(layout.id);
      this.lastStatus.set(layout.id, state.status);
      if (before === undefined || before === state.status) continue;
      if (state.status === 'owned') this.celebrate(layout, c, 'build', state);
      else if (state.status === 'leased') this.celebrate(layout, c, 'lease', state);
      else if (before === 'locked' && state.status === 'empty') this.celebrate(layout, c, 'unlock', state);
    }
    this.drawSelection();
  }

  // ---------------------------------------------------------------- effects

  /** An upgrade or hire changed what is inside a shop: the new furniture fades in with a sparkle. */
  private upgradeFx(layout: UnitLayout, c: Phaser.GameObjects.Container): void {
    const { w, h } = UNIT_SIZE_PX[layout.size];
    c.setAlpha(0.35);
    this.tweens.add({ targets: c, alpha: 1, duration: 420, ease: 'Cubic.easeOut' });
    this.burst(layout.x + w / 2, layout.y + h / 2, 10, 46);
  }

  /** A shop was just built, leased, or a unit unlocked: it drops in with a flash, a burst of confetti and a label. */
  private celebrate(
    layout: UnitLayout,
    c: Phaser.GameObjects.Container,
    kind: 'build' | 'lease' | 'unlock',
    state: UnitState,
  ): void {
    const { w, h } = UNIT_SIZE_PX[layout.size];
    const cx = layout.x + w / 2;
    const cy = layout.y + h / 2;
    if (kind !== 'unlock') {
      c.setAlpha(0)
        .setY(layout.y - 22)
        .setScale(1, 0.96);
      this.tweens.add({ targets: c, alpha: 1, y: layout.y, scaleY: 1, duration: 480, ease: 'Back.easeOut' });
    }
    const flash = this.add.rectangle(layout.x, layout.y, w, h, 0xffffff, 0.9).setOrigin(0, 0);
    this.fxLayer.add(flash);
    this.tweens.add({ targets: flash, alpha: 0, duration: 650, onComplete: () => flash.destroy() });
    this.burst(cx, cy, kind === 'unlock' ? 14 : 24, kind === 'build' ? 120 : 90);
    const text =
      kind === 'build'
        ? `${state.name ?? 'Shop'} opens!`
        : kind === 'lease'
          ? `Leased  +${formatShort(state.lease?.deposit ?? 0)}`
          : 'Unlocked!';
    this.floatText(cx, cy - 10, text, kind === 'unlock' ? '#5E6A88' : kind === 'lease' ? '#C98516' : '#2EBD6B');
  }

  /** Confetti flying out from a point. */
  private burst(x: number, y: number, count: number, reach: number): void {
    const colors = [0xf5b800, 0x3dbe6e, 0x3a55d6, 0xe5484d, 0xffffff, 0xff9f43];
    for (let i = 0; i < count; i++) {
      const size = Phaser.Math.Between(4, 8);
      const p = this.add.rectangle(x, y, size, size, colors[i % colors.length], 1).setAngle(Phaser.Math.Between(0, 90));
      this.fxLayer.add(p);
      const a = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const d = Phaser.Math.FloatBetween(reach * 0.4, reach);
      this.tweens.add({
        targets: p,
        x: x + Math.cos(a) * d,
        y: y + Math.sin(a) * d + 14,
        alpha: 0,
        angle: p.angle + Phaser.Math.Between(-180, 180),
        scale: 0.4,
        duration: Phaser.Math.Between(550, 950),
        ease: 'Cubic.easeOut',
        onComplete: () => p.destroy(),
      });
    }
  }

  private floatText(x: number, y: number, text: string, color: string): void {
    const t = this.add
      .text(x, y, text, {
        fontFamily: FONT,
        fontStyle: '900',
        fontSize: '17px',
        color,
        stroke: '#FFFFFF',
        strokeThickness: 5,
        resolution: this.services.dpr * 2,
      })
      .setOrigin(0.5)
      .setScale(0.6);
    this.fxLayer.add(t);
    this.tweens.add({ targets: t, scale: 1, duration: 220, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, y: y - 46, alpha: 0, delay: 650, duration: 700, onComplete: () => t.destroy() });
  }

  /** Buying something for the open shop (upgrade, hire, item): a small ring and sparkles at the shop. */
  private onFx(kind: string): void {
    const sheet = this.store.sheet;
    if (sheet?.type !== 'unit' || (kind !== 'spend' && kind !== 'cash')) return;
    const u = this.store.floor.units.find((x) => x.id === sheet.id);
    if (!u) return;
    const s = UNIT_SIZE_PX[u.size];
    const cx = u.x + s.w / 2;
    const cy = u.y + s.h / 2;
    const ring = this.add.circle(cx, cy, 24, 0xffffff, 0).setStrokeStyle(4, kind === 'spend' ? 0x3a55d6 : 0x3dbe6e);
    this.fxLayer.add(ring);
    this.tweens.add({
      targets: ring,
      scale: 2.6,
      alpha: 0,
      duration: 520,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
    this.burst(cx, cy, 8, 60);
  }

  private drawUnit(layout: UnitLayout, state: UnitState, warn = false): Phaser.GameObjects.Container {
    const { w, h } = UNIT_SIZE_PX[layout.size];
    const c = this.add.container(layout.x, layout.y);
    this.unitLayer.add(c);
    const cat = findCategory(this.store.catalog, state.category);
    const g = this.add.graphics();
    c.add(g);

    if ((state.status === 'owned' || state.status === 'leased') && cat) {
      const plan = generateShopPlan(cat.id, layout.size, state.seed, layout.facing);
      const owned = state.status === 'owned';
      const heads = Object.values(state.staff).reduce((n, x) => n + x.count, 0);
      // an owned shop shows the furniture and staff it has so far; a tenant's shop is fully fitted
      const shown = owned ? visibleShapes(plan, currentCapacity(this.store.catalog, state), heads) : plan.shapes;
      drawInterior(g, plan, hex(cat.color), shown);
      drawWalls(g, w, h, layout.facing, plan.door);
      const cuisine = findCuisine(this.store.catalog, state.cuisine);
      this.fascia(
        c,
        layout,
        state.name ?? (cuisine ? cuisine.name : cat.name),
        hex(cuisine ? cuisine.color : cat.color),
        '#FFFFFF',
        owned ? 'badge-owned' : 'badge-leased',
      );
      if (warn) this.warningBadge(c, layout);
      return c;
    }

    const locked = state.status === 'locked';
    drawBareFloor(g, w, h, locked);
    drawWalls(g, w, h, layout.facing, locked ? null : defaultDoor(layout));
    if (locked) {
      this.fascia(c, layout, '', 0x9aa6c2, '#FFFFFF', undefined, 'icon-lock');
      const lock = this.makeImage('icon-lock', w / 2 - 20, h / 2 - 34, 40);
      if (lock) c.add(lock);
      c.add(this.pill(w / 2, h / 2 + 24, formatShort(layout.unlockCost), 0xffffff, INK, COLORS.inkCss));
    } else {
      this.fascia(c, layout, '', 0xb3bdd3, '#FFFFFF', undefined, 'badge-tolet');
      const sign = this.makeImage('sign-tolet', w / 2 - 24, h / 2 - 27, 48);
      if (sign) c.add(sign);
    }
    return c;
  }

  /** A pulsing warning sign on a shop that sells something at a loss. */
  private warningBadge(c: Phaser.GameObjects.Container, layout: UnitLayout): void {
    const { w, h } = UNIT_SIZE_PX[layout.size];
    const horizontal = layout.facing === 'N' || layout.facing === 'S';
    const x = horizontal ? 20 : layout.facing === 'E' ? w + FASCIA / 2 : -FASCIA / 2;
    const y = horizontal ? (layout.facing === 'S' ? h + FASCIA / 2 : -FASCIA / 2) : 20;
    const img = this.makeImage('badge-warning', x - 13, y - 13, 26);
    if (!img) return;
    img.setOrigin(0.5).setPosition(x, y); // pulse around its centre
    c.add(img);
    this.tweens.add({
      targets: img,
      scale: img.scale * 1.18,
      duration: 520,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  /**
   * Shop-front sign on the concourse side of a unit: the shop's name and an owned/leased icon badge.
   * Empty and locked units show just an icon (for rent / padlock) instead of words.
   */
  private fascia(
    c: Phaser.GameObjects.Container,
    layout: UnitLayout,
    name: string,
    fill: number,
    textColor: string,
    badgeIcon?: string,
    iconOnly?: string,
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
    const iconSize = FASCIA + 6;
    const place = (key: string, cx: number, cy: number): void => {
      const img = this.makeImage(key, cx - iconSize / 2, cy - iconSize / 2, iconSize);
      if (img) c.add(img);
    };
    if (iconOnly) {
      place(iconOnly, x + bw / 2, y + bh / 2);
      return;
    }
    const slot = iconSize + 2; // room for the badge at the end of the sign
    const cx = horizontal ? x + (bw - slot) / 2 : x + bw / 2;
    const cy = horizontal ? y + bh / 2 : y + (bh - slot) / 2;
    const text = this.label(cx, cy, name, 9.5, textColor);
    if (!horizontal) text.setAngle(layout.facing === 'E' ? 90 : -90);
    // long names shrink to fit the sign
    const room = (horizontal ? bw : bh) - slot - 10;
    if (text.width > room) text.setScale(room / text.width);
    c.add(text);
    if (badgeIcon)
      place(
        badgeIcon,
        horizontal ? x + bw - slot / 2 - 2 : x + bw / 2,
        horizontal ? y + bh / 2 : y + bh - slot / 2 - 2,
      );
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
