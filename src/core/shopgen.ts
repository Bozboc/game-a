import { hashString, Rng } from './rng';
import { UNIT_SIZE_PX } from './types';
import type { CategoryId, Facing, UnitSize } from './types';

/**
 * Procedural shop interiors. When a shop is placed it gets a seed; the layout (counter style, table shapes and
 * count, shelf rows, fitting rooms, cinema seating…) is generated from that seed, so every shop looks different,
 * stays the same every time you see it, and bigger units get more furniture (= more capacity).
 *
 * Generation happens in a canonical frame where the door is on the SOUTH (bottom) wall and the back wall is at the
 * top; the result is then rotated to the unit's real facing. Pure TypeScript: the renderer only draws the shapes.
 */
export type ShapeKind =
  | 'counter'
  | 'machine'
  | 'table'
  | 'chair'
  | 'shelf'
  | 'rack'
  | 'staff'
  | 'plant'
  | 'pit'
  | 'screen'
  | 'seat'
  | 'bed'
  | 'room'
  | 'fitting'
  | 'mat'
  | 'treadmill'
  | 'weights'
  | 'bike'
  | 'sofa'
  | 'fridge'
  | 'cart'
  | 'lift'
  | 'bin';

export interface Shape {
  kind: ShapeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  round?: boolean;
  /** 0..2: picks one of a few colour variations when drawn. */
  tone: number;
  /** What this piece adds to the shop's capacity (seats, shelf space…). */
  cap?: number;
  /** Pieces that appear together as the shop grows (a table and its chairs, a hotel room and its bed). */
  grp?: number;
}

export interface ShopPlan {
  w: number;
  h: number;
  facing: Facing;
  /** Door centre on the facing wall (unit-local px) and its width. */
  door: { x: number; y: number; w: number };
  shapes: Shape[];
  /** Seats / display space / machines / rooms, depending on the shop type; grows with the unit's size. */
  capacity: number;
  /** The order in which growth groups appear as the shop is upgraded (shuffled so it fills evenly). */
  order: number[];
  /** 0 plain, 1 checker, 2 stripes. */
  floorStyle: 0 | 1 | 2;
  tone: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const DOOR_W = 40;
const EDGE = 3;
const NONSOLID = new Set<ShapeKind>(['staff']);

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w - 0.5 && a.x + a.w > b.x + 0.5 && a.y < b.y + b.h - 0.5 && a.y + a.h > b.y + 0.5;
}

class Gen {
  readonly shapes: Shape[] = [];
  capacity = 0;
  private nextGroup = 0;
  private open: number | undefined;
  readonly doorX: number;
  readonly entry: Rect;

  constructor(
    readonly rng: Rng,
    readonly W: number,
    readonly H: number,
  ) {
    this.doorX = Math.round(rng.range(W * 0.3, W * 0.7));
    this.entry = { x: this.doorX - 24, y: H - 36, w: 48, h: 36 }; // the way in must stay clear
  }

  /** Adds a shape if it fits (inside the walls, clear of the door, not on top of other furniture). */
  add(
    kind: ShapeKind,
    x: number,
    y: number,
    w: number,
    h: number,
    o: { round?: boolean; tone?: number; cap?: number; solid?: boolean } = {},
  ): boolean {
    const solid = o.solid ?? !NONSOLID.has(kind);
    const r = { x, y, w, h };
    if (x < EDGE || y < EDGE || x + w > this.W - EDGE || y + h > this.H - EDGE) return false;
    if (solid) {
      if (overlaps(r, this.entry)) return false;
      for (const s of this.shapes) if (!NONSOLID.has(s.kind) && overlaps(r, s)) return false;
    }
    this.shapes.push({
      kind,
      x: Math.round(x),
      y: Math.round(y),
      w: Math.round(w),
      h: Math.round(h),
      round: o.round,
      tone: o.tone ?? this.rng.int(0, 2),
      ...(o.cap ? { cap: o.cap } : {}),
      ...(this.open !== undefined ? { grp: this.open } : o.cap && o.cap > 0 ? { grp: this.nextGroup++ } : {}),
    });
    this.capacity += o.cap ?? 0;
    return true;
  }

  /** Everything added until `endGroup()` appears and disappears together (a table with its chairs). */
  beginGroup(): void {
    this.open = this.nextGroup++;
  }

  endGroup(): void {
    this.open = undefined;
  }

  get groups(): number[] {
    return [...new Set(this.shapes.flatMap((s) => (s.grp === undefined ? [] : [s.grp])))];
  }

  /** A staffed counter: staff stand behind it (above, since the back wall is at the top). */
  deskWithStaff(x: number, y: number, w: number, h = 18): Rect {
    this.add('counter', x, y, w, h);
    const n = w > 100 ? 2 : 1;
    for (let i = 0; i < n; i++) this.add('staff', x + (w / (n + 1)) * (i + 1) - 8, y - 17, 16, 18);
    return { x, y, w, h };
  }

  /** Machines (espresso, ovens) standing on a counter. */
  machinesOn(desk: Rect, count: number): void {
    for (let i = 0; i < count; i++) {
      const mx = desk.x + 6 + i * 26;
      if (mx + 18 <= desk.x + desk.w - 4) this.add('machine', mx, desk.y + 1, 18, desk.h - 3, { solid: false });
    }
  }

  /** Is this rectangle (with room around it) free of walls, the entrance and other furniture? */
  fits(r: Rect): boolean {
    if (r.x < EDGE || r.y < EDGE || r.x + r.w > this.W - EDGE || r.y + r.h > this.H - EDGE) return false;
    if (overlaps(r, this.entry)) return false;
    return !this.shapes.some((s) => !NONSOLID.has(s.kind) && overlaps(r, s));
  }

  /** Plants in the front corners (beside the door, never in front of it). */
  cornerPlants(max: number): void {
    const spots: [number, number][] = [
      [8, this.H - 26],
      [this.W - 24, this.H - 26],
      [this.W - 24, 8],
      [8, 8],
    ];
    const n = this.rng.int(0, max);
    for (let i = 0; i < n; i++) {
      const s = spots[i];
      if (s) this.add('plant', s[0], s[1], 16, 16);
    }
  }
}

// ----------------------------------------------------------------- shared building blocks

interface Dining {
  tableD: number;
  chairs: 2 | 4;
  round: boolean;
  gap: [number, number];
}

/**
 * Tables with chairs on a loose grid that fills whatever floor is free (around the counter, beside the door).
 * Works for any unit size and any counter shape, so small shops still get seating and big ones get lots.
 */
function diningRoom(g: Gen, o: Dining): void {
  const { rng, W, H } = g;
  const d = o.tableD;
  const pitchX = d + 22 + rng.range(o.gap[0], o.gap[1]);
  const pitchY = d + 22 + rng.range(o.gap[0], o.gap[1]);
  // Columns across the room; in each column, scan down for free floor and drop a table (with its chairs) there.
  // Scanning finely means a thin band beside a counter or door still gets used, however small the unit is.
  for (let x = 12 + rng.range(0, 8); x + d <= W - 12; x += pitchX) {
    for (let y = 6; y + d <= H - 6; y += 3) {
      // the table and its chairs need clear floor (two-seaters only need room left and right)
      const ring =
        o.chairs === 4 ? { x: x - 9, y: y - 9, w: d + 18, h: d + 18 } : { x: x - 9, y: y - 2, w: d + 18, h: d + 4 };
      if (!g.fits(ring)) continue;
      if (rng.chance(0.1)) {
        y += pitchY / 2; // a random gap keeps rooms from looking like a grid
        continue;
      }
      g.beginGroup();
      if (!g.add('table', x, y, d, d, { round: o.round })) {
        g.endGroup();
        continue;
      }
      const seats: [number, number][] = [
        [x - 9, y + d / 2 - 4],
        [x + d + 1, y + d / 2 - 4],
      ];
      if (o.chairs === 4) seats.push([x + d / 2 - 4, y - 9], [x + d / 2 - 4, y + d + 1]);
      for (const [sx, sy] of seats) g.add('chair', sx, sy, 8, 8, { round: true, cap: 1 });
      g.endGroup();
      y += pitchY - 3;
    }
  }
}

/** Evenly spaced identical items in a grid (treadmills, display tables, bins…). */
function itemGrid(
  g: Gen,
  kind: ShapeKind,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  w: number,
  h: number,
  gap: number,
  cap: number,
): void {
  for (let y = y0; y + h <= y1; y += h + gap) {
    for (let x = x0; x + w <= x1; x += w + gap) {
      if (g.rng.chance(0.08)) continue;
      g.add(kind, x, y, w, h, { cap });
    }
  }
}

// ----------------------------------------------------------------- one generator per shop type

function cafe(g: Gen): void {
  const { rng, W } = g;
  const style = rng.pick(['back', 'corner', 'island'] as const);
  const top = 20;
  const cH = 18;
  let desk: Rect;
  if (style === 'island') {
    const len = Math.round(rng.range(0.35, 0.55) * (W - 24));
    desk = g.deskWithStaff(Math.round((W - len) / 2), top + 6, len, cH);
  } else {
    const len = Math.round(rng.range(0.55, 1) * (W - 24));
    const x = rng.pick([12, W - 12 - len, Math.round((W - len) / 2)]);
    desk = g.deskWithStaff(x, top, len, cH);
    if (style === 'corner') {
      const wing = Math.round(rng.range(34, 56));
      g.add('counter', desk.x <= 12 ? 12 : W - 12 - 22, top + cH, 22, wing);
    }
  }
  g.machinesOn(desk, rng.int(1, 2));
  diningRoom(g, {
    tableD: rng.pick([20, 24, 28]),
    chairs: rng.pick([2, 4] as const),
    round: rng.chance(0.5),
    gap: [0, 10],
  });
  g.cornerPlants(2);
}

function restaurant(g: Gen): void {
  const { rng, W } = g;
  const top = 24;
  const len = Math.round(rng.range(0.6, 0.95) * (W - 24));
  const x = rng.pick([12, W - 12 - len, Math.round((W - len) / 2)]);
  const desk = g.deskWithStaff(x, top, len, 20);
  g.machinesOn(desk, rng.int(2, 3));
  if (rng.chance(0.5)) g.add('counter', rng.chance(0.5) ? 12 : W - 12 - 60, g.H - 78, 60, 18); // a host/bar station beside the door
  diningRoom(g, { tableD: rng.pick([22, 26]), chairs: 4, round: rng.chance(0.4), gap: [0, 10] });
  g.cornerPlants(2);
}

function clothing(g: Gen): void {
  const { rng, W, H } = g;
  const fitLeft = rng.chance(0.5);
  const nFit = rng.int(2, Math.max(2, Math.min(5, Math.floor(W / 60))));
  for (let i = 0; i < nFit; i++) g.add('fitting', fitLeft ? 10 + i * 27 : W - 10 - (i + 1) * 27 + 1, 8, 24, 30);
  const deskW = 38;
  g.deskWithStaff(rng.chance(0.5) ? 12 : W - 12 - deskW, H - 12 - 18, deskW, 18);
  const mode = rng.pick(['rows', 'walls', 'mixed'] as const);
  if (mode !== 'walls') {
    for (let y = 56; y < H - 62; y += rng.range(26, 34)) {
      const len = Math.round(rng.range(0.35, 0.75) * (W - 24));
      const rx = rng.pick([12, W - 12 - len, Math.round((W - len) / 2)]);
      g.add('rack', rx, y, len, 8, { cap: Math.round(len / 4) });
    }
  }
  if (mode !== 'rows') {
    const len = Math.round(rng.range(0.3, 0.5) * H);
    g.add('rack', 12, 48, 8, len, { cap: Math.round(len / 4) });
    g.add('rack', W - 20, 48, 8, len, { cap: Math.round(len / 4) });
    for (let i = 0, n = rng.int(2, 4); i < n; i++)
      g.add('table', W / 2 - 40 + i * 28, H * 0.45 + (i % 2) * 24, 20, 20, { round: true, cap: 4 });
  }
  g.cornerPlants(1);
}

function toys(g: Gen): void {
  const { rng, W, H } = g;
  const nBack = rng.int(2, Math.max(2, Math.floor(W / 56)));
  const seg = (W - 24) / nBack;
  for (let i = 0; i < nBack; i++) g.add('shelf', 12 + i * seg + 2, 8, seg - 4, 16, { cap: Math.round(seg / 6) });
  const pitD = Math.round(rng.range(36, Math.min(64, W * 0.3)));
  const pitLeft = rng.chance(0.5);
  g.add('pit', pitLeft ? 14 : W - 14 - pitD, H * 0.42, pitD, pitD, { round: true, cap: 6 });
  const inner0 = pitLeft ? pitD + 30 : 14;
  const inner1 = pitLeft ? W - 14 : W - pitD - 30;
  itemGrid(g, 'bin', inner0, 56, inner1, H - 60, 26, 14, 12, 4);
  g.deskWithStaff(rng.chance(0.5) ? 12 : W - 12 - 38, H - 12 - 16, 38, 16);
  g.cornerPlants(1);
}

function electronics(g: Gen): void {
  const { rng, W, H } = g;
  g.add('screen', 12, 8, W - 24, 18, { cap: 0 });
  itemGrid(g, 'counter', 14, 44, W - 14, H - 64, 44, 20, 14, 4);
  for (let i = 0, n = rng.int(1, 3); i < n; i++)
    g.add('machine', 14 + i * 30, H - 40 - rng.int(0, 10), 22, 16, { cap: 2 });
  g.deskWithStaff(rng.chance(0.5) ? 12 : W - 12 - 44, H - 12 - 18, 44, 18);
  g.cornerPlants(1);
}

function supermarket(g: Gen): void {
  const { rng, W, H } = g;
  g.add('fridge', 12, 8, W - 24, 16);
  const vertical = rng.chance(0.6);
  if (vertical) {
    for (let x = 18; x + 14 <= W - 14; x += 38)
      g.add('shelf', x, 36, 14, Math.round(H * rng.range(0.4, 0.5)), { cap: 8 });
  } else {
    for (let y = 38; y + 14 <= H * 0.62; y += 30) {
      const len = Math.round(rng.range(0.5, 0.85) * (W - 24));
      g.add('shelf', rng.pick([14, W - 14 - len]), y, len, 14, { cap: Math.round(len / 8) });
    }
  }
  const lanes = Math.max(2, Math.floor(W / 70));
  const span = W - 24;
  for (let i = 0; i < lanes; i++) {
    const lx = 12 + (span / lanes) * i + 4;
    g.deskWithStaff(lx, H - 30, Math.min(40, span / lanes - 10), 16);
  }
  g.add('cart', W - 34, H * 0.7, 22, 14);
  g.cornerPlants(1);
}

function gym(g: Gen): void {
  const { rng, W, H } = g;
  const zoneY = Math.round(H * 0.4);
  itemGrid(g, 'treadmill', 14, 10, W - 14, zoneY, 22, 40, 12, 1);
  const racks = rng.int(1, Math.max(1, Math.floor(W / 80)));
  for (let i = 0; i < racks; i++) g.add('weights', 14 + i * 50, zoneY + 12, 40, 20, { cap: 2 });
  for (let x = W - 70; x > W / 2; x -= 24) g.add('bike', x, zoneY + 14, 18, 18, { round: true, cap: 1 });
  const mats = rng.int(2, 4);
  for (let i = 0; i < mats; i++) g.add('mat', 14 + i * 46, zoneY + 52, 40, 16);
  g.deskWithStaff(rng.chance(0.5) ? 12 : W - 12 - 44, H - 12 - 18, 44, 18);
  g.cornerPlants(1);
}

function cinema(g: Gen): void {
  const { rng, W, H } = g;
  g.add('screen', 18, 8, W - 36, 12);
  const seatW = 14;
  const gapX = 4;
  const aisle = 20;
  const gapY = 8;
  const rows = Math.max(2, Math.floor((H * 0.5) / (12 + gapY)));
  const cols = Math.max(2, Math.floor((W - 24 - aisle) / (seatW + gapX)));
  const left = Math.ceil(cols / 2);
  const x0 = (W - (cols * (seatW + gapX) + aisle)) / 2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = x0 + c * (seatW + gapX) + (c >= left ? aisle : 0);
      g.add('seat', x, 34 + r * (12 + gapY), seatW, 12, { cap: 1, tone: r % 3 });
    }
  }
  const by = H - 12 - 22;
  g.deskWithStaff(12, by, Math.round(W * 0.28), 22);
  g.deskWithStaff(W - 12 - Math.round(W * 0.28), by, Math.round(W * 0.28), 22);
  if (rng.chance(0.6)) g.add('plant', W / 2 - 8, by + 2, 16, 16);
}

function hotel(g: Gen): void {
  const { rng, W, H } = g;
  const n = Math.max(2, Math.floor((W - 24) / 54));
  const gap = (W - 24 - n * 50) / Math.max(1, n - 1);
  for (let i = 0; i < n; i++) {
    const x = 12 + i * (50 + gap);
    g.beginGroup();
    if (g.add('room', x, 10, 50, 58, { cap: 1 })) g.add('bed', x + 6, 16, 38, 46, { solid: false });
    g.endGroup();
  }
  const midY = Math.round(H * rng.range(0.42, 0.5));
  g.deskWithStaff(Math.round(W / 2 - 38), midY, 76, 20);
  g.add('sofa', 14, midY + 30, 56, 20);
  g.add('sofa', 14, midY + 58, 56, 20);
  g.add('table', 34, midY + 52, 16, 4, { solid: false });
  g.add('lift', W - 62, midY - 6, 50, 44);
  g.add('cart', W - 58, midY + 56, 40, 20);
  g.cornerPlants(2);
}

// ---- more mall shops: each reuses the same furniture pieces in its own arrangement

/** Wall shelves along the back, as many segments as the width allows. */
function wallShelves(g: Gen, perSeg: number, y = 8, h = 16): void {
  const { rng, W } = g;
  const n = rng.int(2, Math.max(2, Math.floor(W / 56)));
  const seg = (W - 24) / n;
  for (let i = 0; i < n; i++)
    g.add('shelf', 12 + i * seg + 2, y, seg - 4, h, { cap: Math.max(2, Math.round(seg / perSeg)) });
}

function icecream(g: Gen): void {
  const { rng, W } = g;
  const len = Math.round(rng.range(0.5, 0.9) * (W - 24));
  const x = rng.pick([12, W - 12 - len, Math.round((W - len) / 2)]);
  const desk = g.deskWithStaff(x, 22, len, 16);
  g.add('fridge', desk.x, desk.y + desk.h, len, 14); // the freezer display the scoops come from
  g.machinesOn(desk, 1);
  diningRoom(g, { tableD: rng.pick([18, 20]), chairs: 2, round: true, gap: [0, 8] });
  g.cornerPlants(2);
}

function bakery(g: Gen): void {
  const { rng, W, H } = g;
  const len = Math.round(rng.range(0.5, 0.8) * (W - 24));
  const x = rng.pick([12, W - 12 - len]);
  const desk = g.deskWithStaff(x, 22, len, 16);
  g.machinesOn(desk, 1);
  g.add('fridge', desk.x, desk.y + desk.h, len, 12); // pastry display
  const side = x === 12 ? W - 12 - 14 : 12;
  g.add('shelf', side, 30, 14, Math.round(H * 0.4), { cap: 6 }); // bread shelf on the other wall
  diningRoom(g, { tableD: 20, chairs: 2, round: rng.chance(0.5), gap: [0, 8] });
  g.cornerPlants(1);
}

function shoes(g: Gen): void {
  const { rng, W, H } = g;
  wallShelves(g, 6, 8, 14);
  for (let y = 44; y < H - 70; y += 32) {
    const len = Math.round(rng.range(0.3, 0.55) * (W - 24));
    g.add('rack', rng.pick([12, W - 12 - len]), y, len, 8, { cap: Math.round(len / 4) });
  }
  for (let i = 0, n = rng.int(1, 2); i < n; i++) g.add('sofa', W / 2 - 28, H * 0.5 + i * 26, 56, 18, { solid: true });
  g.deskWithStaff(rng.chance(0.5) ? 12 : W - 12 - 38, H - 12 - 18, 38, 18);
  g.cornerPlants(1);
}

function jewelry(g: Gen): void {
  const { rng, W, H } = g;
  const len = Math.round(rng.range(0.5, 0.9) * (W - 24));
  g.deskWithStaff(Math.round((W - len) / 2), 22, len, 18);
  itemGrid(g, 'counter', 14, 58, W - 14, H - 50, 34, 16, 16, 3); // glass display cases
  g.add('plant', 8, H - 26, 16, 16);
  g.cornerPlants(1);
}

function cosmetics(g: Gen): void {
  const { rng, W, H } = g;
  wallShelves(g, 6, 8, 14);
  itemGrid(g, 'counter', 16, 46, W - 16, H - 62, 30, 14, 14, 3); // tester islands
  g.deskWithStaff(rng.chance(0.5) ? 12 : W - 12 - 38, H - 12 - 18, 38, 18);
  g.cornerPlants(2);
}

function books(g: Gen): void {
  const { rng, W, H } = g;
  for (let x = 14; x + 14 <= W - 14; x += 34)
    g.add('shelf', x, 10, 14, Math.round(H * rng.range(0.5, 0.62)), { cap: 8 });
  g.add('table', W / 2 - 14, H * 0.66, 28, 18, { cap: 0 }); // reading table
  g.add('sofa', 12, H * 0.68, 44, 18);
  g.deskWithStaff(W - 12 - 38, H - 12 - 18, 38, 18);
  g.cornerPlants(1);
}

function pharmacy(g: Gen): void {
  const { rng, W, H } = g;
  g.deskWithStaff(12, 24, Math.round((W - 24) * rng.range(0.6, 0.9)), 18); // dispensing counter
  g.add('fridge', W - 26, 24, 14, 18); // cold-chain fridge beside it
  for (let y = 56; y + 12 <= H - 36; y += 22) {
    const len = Math.round(rng.range(0.4, 0.75) * (W - 24));
    g.add('shelf', rng.pick([14, W - 14 - len]), y, len, 12, { cap: Math.max(2, Math.round(len / 7)) });
  }
  g.cornerPlants(1);
}

function optical(g: Gen): void {
  const { W, H } = g;
  for (let y = 8, n = 0; n < 2; y += 24, n++) {
    const len = W - 24;
    g.add('rack', 12, y, len, 8, { cap: Math.round(len / 4) }); // frame walls
  }
  itemGrid(g, 'counter', 16, 56, W - 16, H - 70, 36, 16, 14, 4);
  g.add('machine', W - 40, H * 0.55, 24, 20); // eye-test machine
  g.add('seat', W - 36, H * 0.55 + 24, 16, 14);
  g.deskWithStaff(12, H - 12 - 18, 40, 18);
  g.cornerPlants(1);
}

function mobile(g: Gen): void {
  const { rng, W, H } = g;
  g.add('screen', 12, 8, W - 24, 12);
  for (let y = 30; y < H * 0.55; y += 28) g.add('rack', 12, y, 8, 20, { cap: 4 }); // accessory wall
  for (let y = 30; y < H * 0.55; y += 28) g.add('rack', W - 20, y, 8, 20, { cap: 4 });
  itemGrid(g, 'counter', 30, 44, W - 30, H - 60, 34, 16, 14, 3);
  g.deskWithStaff(rng.chance(0.5) ? 12 : W - 12 - 44, H - 12 - 18, 44, 18);
  g.add('machine', W / 2 - 10, H - 40, 20, 14); // repair bench
  g.cornerPlants(1);
}

function sports(g: Gen): void {
  const { rng, W, H } = g;
  const nFit = rng.int(2, Math.max(2, Math.min(4, Math.floor(W / 64))));
  for (let i = 0; i < nFit; i++) g.add('fitting', 10 + i * 27, 8, 24, 30);
  g.deskWithStaff(rng.chance(0.5) ? 12 : W - 12 - 38, H - 12 - 18, 38, 18);
  for (let y = 56; y < H - 62; y += rng.range(26, 34)) {
    const len = Math.round(rng.range(0.35, 0.7) * (W - 24));
    g.add('rack', rng.pick([12, W - 12 - len, Math.round((W - len) / 2)]), y, len, 8, { cap: Math.round(len / 4) });
  }
  g.add('shelf', W - 20, 14, 8, Math.round(H * 0.3), { cap: 6 });
  g.add('bike', W / 2 - 9, H * 0.5, 18, 18, { round: true });
  g.cornerPlants(1);
}

function salon(g: Gen): void {
  const { rng, W, H } = g;
  const n = Math.max(2, Math.floor((W - 24) / 44));
  const gap = (W - 24 - n * 38) / Math.max(1, n - 1);
  for (let i = 0; i < n; i++) {
    const x = 12 + i * (38 + gap);
    g.beginGroup();
    if (g.add('counter', x, 10, 38, 8, { cap: 1 })) g.add('seat', x + 11, 24, 16, 14, { solid: true }); // mirror + chair
    g.endGroup();
  }
  g.add('machine', 12, H * 0.5, 24, 18); // wash basin
  g.add('machine', 40, H * 0.5, 24, 18);
  g.add('sofa', W - 12 - 50, H * 0.5, 50, 18);
  g.deskWithStaff(rng.chance(0.5) ? 12 : W - 12 - 44, H - 12 - 18, 44, 18);
  g.cornerPlants(2);
}

function homedecor(g: Gen): void {
  const { rng, W, H } = g;
  wallShelves(g, 6, 8, 16);
  g.add('sofa', 14, H * 0.42, 58, 20);
  g.add('table', 24, H * 0.42 + 26, 26, 14, { solid: false });
  itemGrid(g, 'table', W / 2, 50, W - 14, H - 62, 22, 22, 14, 3);
  g.add('rack', 12, H - 64, Math.round(W * 0.35), 8, { cap: 4 });
  g.deskWithStaff(rng.chance(0.5) ? 12 : W - 12 - 38, H - 12 - 18, 38, 18);
  g.cornerPlants(2);
}

function arcade(g: Gen): void {
  const { rng, W, H } = g;
  g.add('screen', 12, 8, W - 24, 12);
  itemGrid(g, 'machine', 14, 32, W - 14, H - 70, 20, 24, 12, 1);
  g.deskWithStaff(Math.round(W / 2 - 30), H - 12 - 18, 60, 18); // token + prize counter
  g.add('bin', 12, H - 44, 24, 14);
  g.cornerPlants(rng.int(0, 1));
}

const GENERATORS: Record<CategoryId, (g: Gen) => void> = {
  cafe,
  restaurant,
  clothing,
  toys,
  electronics,
  supermarket,
  gym,
  cinema,
  hotel,
  icecream,
  bakery,
  shoes,
  jewelry,
  cosmetics,
  books,
  pharmacy,
  optical,
  mobile,
  sports,
  salon,
  homedecor,
  arcade,
};

// ----------------------------------------------------------------- facing

/** Rotate/flip a rect from the canonical (door at the bottom) frame to the unit's real facing. */
function orient(r: Rect, CH: number, facing: Facing): Rect {
  switch (facing) {
    case 'S':
      return { x: r.x, y: r.y, w: r.w, h: r.h };
    case 'N':
      return { x: r.x, y: CH - r.y - r.h, w: r.w, h: r.h };
    case 'W':
      return { x: CH - r.y - r.h, y: r.x, w: r.h, h: r.w };
    case 'E':
      return { x: r.y, y: r.x, w: r.h, h: r.w };
  }
}

/** Generate the interior of a shop. Same inputs always give the same plan. */
export function generateShopPlan(category: CategoryId, size: UnitSize, seed: number, facing: Facing = 'S'): ShopPlan {
  const { w, h } = UNIT_SIZE_PX[size];
  const swap = facing === 'E' || facing === 'W';
  const CW = swap ? h : w;
  const CH = swap ? w : h;
  const rng = new Rng((seed ^ hashString(category)) >>> 0);
  const floorStyle = rng.int(0, 2) as 0 | 1 | 2;
  const tone = rng.int(0, 2);
  const g = new Gen(rng, CW, CH);
  GENERATORS[category](g);
  if (g.capacity === 0) g.capacity = 1;
  const order = g.groups;
  for (let i = order.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [order[i], order[j]] = [order[j] as number, order[i] as number];
  }

  const shapes = g.shapes.map((s) => ({ ...s, ...orient(s, CH, facing) }));
  const doorRect = orient({ x: g.doorX - DOOR_W / 2, y: CH, w: DOOR_W, h: 0 }, CH, facing);
  return {
    w,
    h,
    facing,
    door: { x: Math.round(doorRect.x + doorRect.w / 2), y: Math.round(doorRect.y + doorRect.h / 2), w: DOOR_W },
    shapes,
    capacity: g.capacity,
    order,
    floorStyle,
    tone,
  };
}

/**
 * The furniture to show while a shop has grown to `capacity` of its full layout (and has `staff` people working):
 * growth groups appear in the plan's shuffled order until their capacity adds up; the counters, plants and walls
 * are always there. A fully upgraded shop shows the whole plan.
 */
export function visibleShapes(plan: ShopPlan, capacity: number, staff?: number): Shape[] {
  const caps = new Map<number, number>();
  for (const s of plan.shapes) if (s.grp !== undefined) caps.set(s.grp, (caps.get(s.grp) ?? 0) + (s.cap ?? 0));
  const on = new Set<number>();
  let have = 0;
  for (const grp of plan.order) {
    if (have >= capacity) break;
    on.add(grp);
    have += caps.get(grp) ?? 0;
  }
  let staffLeft = staff ?? Infinity;
  return plan.shapes.filter((s) => {
    if (s.kind === 'staff') return staffLeft-- > 0;
    return s.grp === undefined || on.has(s.grp);
  });
}
