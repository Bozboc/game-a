import type Phaser from 'phaser';
import type { Shape, ShopPlan } from '../core/shopgen';

type G = Phaser.GameObjects.Graphics;

const INK = 0x2f3d63;
const WHITE = 0xffffff;
const STAFF = 0x3b6fd1;
const SHELF_PALETTES = [
  [0xe86fa8, 0xff9f43, 0x2d9cdb, 0x3dbe6e, 0xf5b800],
  [0x2d9cdb, 0xeb5757, 0xf5b800, 0x9b51e0, 0x3dbe6e],
  [0xf5b800, 0x3dbe6e, 0xe86fa8, 0x2d9cdb, 0xff9f43],
];

/** Mix a colour with white (amount 0 = white, 1 = the colour). */
export function tint(color: number, amount: number): number {
  const r = (color >> 16) & 255;
  const gr = (color >> 8) & 255;
  const b = color & 255;
  const mix = (c: number): number => Math.round(255 - (255 - c) * amount);
  return (mix(r) << 16) | (mix(gr) << 8) | mix(b);
}

function rr(g: G, s: Shape, r: number, fill: number, stroke: number | null = INK, lw = 1.8, alpha = 1): void {
  const rad = Math.min(r, s.w / 2, s.h / 2);
  g.fillStyle(fill, alpha).fillRoundedRect(s.x, s.y, s.w, s.h, rad);
  if (stroke !== null) g.lineStyle(lw, stroke).strokeRoundedRect(s.x, s.y, s.w, s.h, rad);
}

function circle(g: G, s: Shape, fill: number, stroke: number | null = INK, lw = 1.8): void {
  const r = Math.min(s.w, s.h) / 2;
  g.fillStyle(fill).fillCircle(s.x + s.w / 2, s.y + s.h / 2, r);
  if (stroke !== null) g.lineStyle(lw, stroke).strokeCircle(s.x + s.w / 2, s.y + s.h / 2, r);
}

/** Floor: a soft tint of the shop's colour, plain / checkered / striped depending on the plan. */
function drawFloor(g: G, plan: ShopPlan, accent: number): void {
  const base = tint(accent, 0.1 + plan.tone * 0.03);
  g.fillStyle(base).fillRect(0, 0, plan.w, plan.h);
  if (plan.floorStyle === 1) {
    const t = 24;
    g.fillStyle(tint(accent, 0.2), 0.7);
    for (let y = 0; y < plan.h; y += t)
      for (let x = 0; x < plan.w; x += t)
        if (((x + y) / t) % 2 === 0) g.fillRect(x, y, Math.min(t, plan.w - x), Math.min(t, plan.h - y));
  } else if (plan.floorStyle === 2) {
    g.fillStyle(tint(accent, 0.2), 0.7);
    for (let x = 0; x < plan.w; x += 32) g.fillRect(x, 0, Math.min(16, plan.w - x), plan.h);
  }
}

function drawShape(g: G, s: Shape, accent: number): void {
  const pal = SHELF_PALETTES[s.tone % SHELF_PALETTES.length] ?? SHELF_PALETTES[0]!;
  const horizontal = s.w >= s.h;
  switch (s.kind) {
    case 'counter':
      rr(g, s, 4, WHITE);
      g.fillStyle([accent, 0xff9f43, 0x3dbe6e][s.tone % 3] ?? accent, 0.9);
      if (horizontal) g.fillRect(s.x + 3, s.y + s.h - 5, s.w - 6, 2.5);
      else g.fillRect(s.x + s.w - 5, s.y + 3, 2.5, s.h - 6);
      break;
    case 'machine':
      rr(g, s, 3, 0x52648f);
      g.fillStyle(0x56b6ee).fillRect(s.x + 3, s.y + 3, Math.max(3, s.w - 6), 3);
      break;
    case 'table':
      if (s.round) circle(g, s, WHITE);
      else rr(g, s, 4, WHITE);
      g.fillStyle([accent, 0xe3b07a, 0x8fa3d1][s.tone % 3] ?? accent).fillCircle(
        s.x + s.w / 2,
        s.y + s.h / 2,
        Math.min(s.w, s.h) * 0.2,
      );
      break;
    case 'chair':
      circle(g, s, 0x8fa3d1, null);
      break;
    case 'shelf': {
      rr(g, s, 3, WHITE);
      const len = horizontal ? s.w : s.h;
      const n = Math.max(2, Math.floor((len - 4) / 9));
      for (let i = 0; i < n; i++) {
        g.fillStyle(pal[i % pal.length] ?? accent);
        const o = 3 + (i * (len - 6)) / n;
        const l = (len - 6) / n - 2;
        if (horizontal) g.fillRect(s.x + o, s.y + 3, l, s.h - 6);
        else g.fillRect(s.x + 3, s.y + o, s.w - 6, l);
      }
      break;
    }
    case 'rack': {
      g.lineStyle(3, INK);
      if (horizontal) g.lineBetween(s.x, s.y + s.h / 2, s.x + s.w, s.y + s.h / 2);
      else g.lineBetween(s.x + s.w / 2, s.y, s.x + s.w / 2, s.y + s.h);
      const len = horizontal ? s.w : s.h;
      for (let i = 0, n = Math.floor(len / 9); i < n; i++) {
        g.fillStyle(pal[i % pal.length] ?? accent);
        if (horizontal) g.fillRect(s.x + 3 + i * 9, s.y - 3, 6, 14);
        else g.fillRect(s.x - 3, s.y + 3 + i * 9, 14, 6);
      }
      break;
    }
    case 'staff': {
      const cx = s.x + s.w / 2;
      g.fillStyle(STAFF).fillEllipse(cx, s.y + s.h - 3, 15, 9);
      g.fillStyle(STAFF).fillCircle(cx, s.y + 6, 6.5);
      g.lineStyle(1.4, INK).strokeCircle(cx, s.y + 6, 6.5);
      break;
    }
    case 'plant': {
      const cx = s.x + s.w / 2;
      const cy = s.y + s.h / 2;
      g.fillStyle(0xaab6d2).fillRoundedRect(s.x + 2, cy, s.w - 4, s.h / 2, 3);
      g.fillStyle(0x59bc6a)
        .fillCircle(cx - 3, cy - 1, s.w * 0.32)
        .fillCircle(cx + 3, cy - 2, s.w * 0.34)
        .fillCircle(cx, cy - 5, s.w * 0.3);
      g.lineStyle(1.4, INK).strokeCircle(cx, cy - 2, s.w * 0.4);
      break;
    }
    case 'pit': {
      circle(g, s, 0xcfe6fa);
      const cx = s.x + s.w / 2;
      const cy = s.y + s.h / 2;
      const cols = [0xe5484d, 0xf5b800, 0x3dbe6e, 0xff9f43, 0x2d9cdb];
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        const r = (s.w / 2 - 6) * (0.25 + (0.7 * ((i * 37) % 10)) / 10);
        g.fillStyle(cols[i % cols.length] ?? accent).fillCircle(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3.4);
      }
      break;
    }
    case 'screen':
      rr(g, s, 3, 0x52648f);
      g.fillStyle(0x8cd0f5, 0.9).fillRoundedRect(s.x + 3, s.y + 3, s.w - 6, Math.max(3, s.h - 6), 2);
      if (s.w > 70)
        g.fillStyle(0x56b6ee)
          .fillRect(s.x + s.w / 3, s.y + 3, 2, s.h - 6)
          .fillRect(s.x + (2 * s.w) / 3, s.y + 3, 2, s.h - 6);
      break;
    case 'seat':
      rr(g, s, 3, s.tone === 1 ? 0x6a7db0 : 0x52648f, null);
      break;
    case 'bed':
      rr(g, s, 4, WHITE);
      g.fillStyle(0xe9c46a).fillRoundedRect(s.x + 1, s.y + s.h * 0.45, s.w - 2, s.h * 0.55 - 1, 3);
      g.fillStyle(WHITE).fillRoundedRect(s.x + 4, s.y + 4, s.w - 8, s.h * 0.2, 3);
      break;
    case 'room':
      rr(g, s, 4, 0xfff9ec, INK, 1.5);
      break;
    case 'fitting':
      rr(g, s, 3, WHITE);
      g.fillStyle([0xf7b3d2, 0xe86fa8, 0xdce4f5][s.tone % 3] ?? 0xf7b3d2).fillRect(s.x + 3, s.y + 3, s.w - 6, s.h - 6);
      break;
    case 'mat':
      rr(g, s, 6, 0xd9c3f5, null);
      break;
    case 'treadmill':
      rr(g, s, 4, WHITE);
      g.fillStyle(0x52648f).fillRoundedRect(s.x + 3, s.y + 12, s.w - 6, s.h - 15, 3);
      g.fillStyle(0xe3d3f8).fillRect(s.x + 3, s.y + 3, s.w - 6, 6);
      break;
    case 'weights':
      rr(g, s, 4, WHITE);
      for (let i = 0; i < 3; i++) {
        g.lineStyle(2, INK).lineBetween(s.x + 6, s.y + 4 + i * 6, s.x + s.w - 6, s.y + 4 + i * 6);
        g.fillStyle(0x9b51e0)
          .fillCircle(s.x + 6, s.y + 4 + i * 6, 2.4)
          .fillCircle(s.x + s.w - 6, s.y + 4 + i * 6, 2.4);
      }
      break;
    case 'bike':
      circle(g, s, WHITE);
      g.fillStyle(0x9b51e0).fillCircle(s.x + s.w / 2, s.y + s.h / 2, s.w * 0.22);
      break;
    case 'sofa':
      rr(g, s, 8, 0xc79a3b);
      g.fillStyle(0xa87e28).fillRoundedRect(s.x, s.y, s.w, Math.min(8, s.h / 2), 4);
      break;
    case 'fridge':
      rr(g, s, 3, 0xdce4f5);
      g.lineStyle(1.4, INK);
      for (let x = s.x + 16; x < s.x + s.w - 6; x += 16) g.lineBetween(x, s.y + 2, x, s.y + s.h - 2);
      break;
    case 'cart':
      rr(g, s, 3, WHITE);
      g.lineStyle(1.2, INK)
        .lineBetween(s.x + s.w / 3, s.y + 2, s.x + s.w / 3, s.y + s.h - 2)
        .lineBetween(s.x + (2 * s.w) / 3, s.y + 2, s.x + (2 * s.w) / 3, s.y + s.h - 2);
      break;
    case 'lift':
      rr(g, s, 4, 0xdce4f5);
      g.fillStyle(0x8fa3d1)
        .fillRect(s.x + 4, s.y + 4, s.w / 2 - 6, s.h - 8)
        .fillRect(s.x + s.w / 2 + 2, s.y + 4, s.w / 2 - 6, s.h - 8);
      break;
    case 'bin':
      rr(g, s, 4, 0xffd9b0);
      g.fillStyle(0xffebd6).fillRoundedRect(s.x, s.y, s.w, 5, 3);
      break;
  }
}

/** Interior of a shop: floor, then every generated shape. */
export function drawInterior(g: G, plan: ShopPlan, accent: number, shapes: Shape[] = plan.shapes): void {
  drawFloor(g, plan, accent);
  for (const s of shapes) drawShape(g, s, accent);
}

/** Bare, unfitted unit (empty = to let, locked = closed off): concrete floor with hatching. */
export function drawBareFloor(g: G, w: number, h: number, locked: boolean): void {
  g.fillStyle(locked ? 0xe2e5ee : 0xeceff6).fillRect(0, 0, w, h);
  g.lineStyle(1.5, locked ? 0xcdd3e0 : 0xdde2ee);
  for (let k = -h; k < w; k += 18) {
    let x1 = k;
    let y1 = 0;
    let x2 = k + h;
    let y2 = h;
    if (x1 < 0) {
      y1 = -x1;
      x1 = 0;
    }
    if (x2 > w) {
      y2 = h - (x2 - w);
      x2 = w;
    }
    if (y1 < y2) g.lineBetween(x1, y1, x2, y2);
  }
}

/** Perimeter walls with a door gap on the facing side (closed off when `door` is null). */
export function drawWalls(
  g: G,
  w: number,
  h: number,
  facing: ShopPlan['facing'],
  door: { x: number; y: number; w: number } | null,
): void {
  const t = 2.5; // wall centre line, inside the footprint so neighbours share a wall
  g.lineStyle(5, INK);
  const seg = (x1: number, y1: number, x2: number, y2: number): void => {
    g.lineBetween(x1, y1, x2, y2);
  };
  const horiz = (y: number, isFacing: boolean): void => {
    if (!door || !isFacing) return seg(0, y, w, y);
    seg(0, y, door.x - door.w / 2, y);
    seg(door.x + door.w / 2, y, w, y);
  };
  const vert = (x: number, isFacing: boolean): void => {
    if (!door || !isFacing) return seg(x, 0, x, h);
    seg(x, 0, x, door.y - door.w / 2);
    seg(x, door.y + door.w / 2, x, h);
  };
  horiz(t, facing === 'N');
  horiz(h - t, facing === 'S');
  vert(t, facing === 'W');
  vert(w - t, facing === 'E');

  if (door) {
    // door posts and a glass pane line so the opening reads as a shop entrance
    g.fillStyle(0xbfd7f2);
    if (facing === 'N' || facing === 'S')
      g.fillRect(door.x - door.w / 2, (facing === 'S' ? h - t : t) - 1.5, door.w, 3);
    else g.fillRect((facing === 'E' ? w - t : t) - 1.5, door.y - door.w / 2, 3, door.w);
  }
}
