import type Phaser from 'phaser';
import type { findUnit } from '../core/catalog';
import { formatShort } from '../core/format';
import { doorPoint } from '../core/layout';
import { buildNavGrid, findPath, spawnPoint } from '../core/pathfinding';
import type { NavGrid, Point } from '../core/pathfinding';
import type { VisitInfo } from '../core/economy';
import type { FloorLayout } from '../core/types';
import { FONT } from './config';

const MAX_WALKERS = 40;
const SPEED = 78; // world px per second
const SIZE = 22;

interface Walker {
  sprite: Phaser.GameObjects.Image;
  path: Point[];
  next: number;
  /** 'in' walking to the shop, 'out' walking back to leave, 'enter' going through the door. */
  mode: 'in' | 'out' | 'enter';
  visit: VisitInfo;
  door: Point;
  spawn: Point;
}

/**
 * Cosmetic shoppers: the money model decides who visits which shop (core/economy.ts); this layer walks a little
 * person from the entrance to that shop's door across the open concourse (grid A*), pops the income, and lets
 * them leave. Capped so phones stay smooth; visits over the cap still pay, they just are not drawn.
 */
export class ShopperLayer {
  private readonly layer: Phaser.GameObjects.Container;
  private walkers: Walker[] = [];
  private grid: NavGrid;
  private spawn: Point;
  private cache = new Map<string, Point[]>();

  constructor(
    private readonly scene: Phaser.Scene,
    private floor: FloorLayout,
    private readonly dpr: number,
  ) {
    this.layer = scene.add.container(0, 0);
    this.grid = buildNavGrid(floor);
    this.spawn = spawnPoint(floor);
  }

  /** The container to depth-order against the other map layers. */
  get container(): Phaser.GameObjects.Container {
    return this.layer;
  }

  setFloor(floor: FloorLayout): void {
    this.clear();
    this.floor = floor;
    this.grid = buildNavGrid(floor);
    this.spawn = spawnPoint(floor);
    this.cache.clear();
  }

  private route(from: Point, to: Point): Point[] {
    const key = `${Math.round(from.x)},${Math.round(from.y)}>${Math.round(to.x)},${Math.round(to.y)}`;
    let path = this.cache.get(key);
    if (!path) {
      path = findPath(this.grid, from, to);
      if (this.cache.size > 400) this.cache.clear();
      this.cache.set(key, path);
    }
    return path;
  }

  /** A shopper decided to visit a shop (from the simulation). Only the floor on screen is drawn. */
  spawnVisit(visit: VisitInfo, catalogFound: ReturnType<typeof findUnit>): void {
    if (visit.floorId !== this.floor.id || !catalogFound) return;
    if (this.walkers.length >= MAX_WALKERS) {
      if (visit.amount > 0) this.pop(doorPoint(catalogFound.unit), visit.amount);
      return;
    }
    const door = doorPoint(catalogFound.unit);
    const vip = visit.amount > 1500;
    const sprite = this.scene.add.image(this.spawn.x, this.spawn.y, vip ? 'shopper-vip' : 'shopper-normal');
    if (!sprite.texture || sprite.texture.key === '__MISSING') {
      sprite.destroy();
      return;
    }
    sprite.setDisplaySize(SIZE, (SIZE * sprite.height) / sprite.width);
    this.layer.add(sprite);
    this.walkers.push({
      sprite,
      path: this.route(this.spawn, door),
      next: 0,
      mode: 'in',
      visit,
      door,
      spawn: this.spawn,
    });
  }

  update(deltaMs: number): void {
    const step = (SPEED * deltaMs) / 1000;
    for (let i = this.walkers.length - 1; i >= 0; i--) {
      const w = this.walkers[i] as Walker;
      if (w.mode === 'enter') continue; // handled by its tween
      const target = w.path[w.next];
      if (!target) {
        this.arrive(w, i);
        continue;
      }
      const dx = target.x - w.sprite.x;
      const dy = target.y - w.sprite.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= step) {
        w.sprite.setPosition(target.x, target.y);
        w.next++;
      } else {
        w.sprite.x += (dx / dist) * step;
        w.sprite.y += (dy / dist) * step;
        w.sprite.setAngle(Math.sin(this.scene.time.now / 90 + i) * 6); // little waddle
      }
    }
  }

  private arrive(w: Walker, index: number): void {
    if (w.mode === 'out') {
      w.sprite.destroy();
      this.walkers.splice(index, 1);
      return;
    }
    // at the door: a buyer or a tenant's visitor goes in, anyone turned away walks back out
    const goesIn = w.visit.amount > 0 || !w.visit.owned;
    if (goesIn) {
      if (w.visit.amount > 0) this.pop(w.door, w.visit.amount);
      w.mode = 'enter';
      this.scene.tweens.add({
        targets: w.sprite,
        alpha: 0,
        scale: 0.2,
        duration: 260,
        onComplete: () => {
          w.sprite.destroy();
          const k = this.walkers.indexOf(w);
          if (k >= 0) this.walkers.splice(k, 1);
        },
      });
    } else {
      w.mode = 'out';
      w.path = this.route(w.door, w.spawn);
      w.next = 0;
    }
  }

  /** "+1.2K" floating up from a door. */
  private pop(at: Point, amount: number): void {
    const t = this.scene.add
      .text(at.x, at.y - 8, `+${formatShort(amount)}`, {
        fontFamily: FONT,
        fontStyle: '900',
        fontSize: '15px',
        color: '#2EBD6B',
        stroke: '#FFFFFF',
        strokeThickness: 4,
        resolution: this.dpr * 2,
      })
      .setOrigin(0.5);
    this.layer.add(t);
    this.scene.tweens.add({
      targets: t,
      y: t.y - 34,
      alpha: 0,
      duration: 1100,
      ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  clear(): void {
    for (const w of this.walkers) w.sprite.destroy();
    this.walkers = [];
    this.layer.removeAll(true);
  }
}
