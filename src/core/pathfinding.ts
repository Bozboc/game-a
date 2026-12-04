import { unitRect } from './layout';
import type { Facing, FloorLayout } from './types';

/**
 * Walking on the open concourse. There are no lanes: the walkable area is the hall minus every shop footprint
 * (plus a margin so people do not scrape along walls, and a deeper one in front of each shop sign).
 * Grid A* over 16 px cells, then straightened by line-of-sight so shoppers cut across open floor.
 */
export const NAV_CELL = 16;
const FRONT_MARGIN = 18; // the sign band + a little air on the shop's door side
const SIDE_MARGIN = 3;

export interface Point {
  x: number;
  y: number;
}

export interface NavGrid {
  cols: number;
  rows: number;
  /** 1 = blocked. Row-major. */
  blocked: Uint8Array;
}

/** Where shoppers stand to use a door: clear of the sign band, in front of the door gap. */
export const DOOR_REACH = 26;

/** Where shoppers come from: just outside the entrance on the ground floor, the escalator above. */
export function spawnPoint(floor: FloorLayout): Point {
  if (floor.entrance) return { x: floor.entrance.x + floor.entrance.w / 2, y: floor.building.h + 56 };
  const lift = floor.props.find((p) => p.key === 'escalator');
  if (lift) return { x: lift.x + lift.w / 2, y: lift.y + lift.w / 2 + 30 };
  return { x: floor.width / 2, y: floor.building.h - 60 };
}

export function buildNavGrid(floor: FloorLayout): NavGrid {
  const cols = Math.ceil(floor.building.w / NAV_CELL);
  const rows = Math.ceil(floor.building.h / NAV_CELL);
  const blocked = new Uint8Array(cols * rows);
  // outer wall ring
  for (let c = 0; c < cols; c++) {
    blocked[c] = 1;
    blocked[(rows - 1) * cols + c] = 1;
  }
  for (let r = 0; r < rows; r++) {
    blocked[r * cols] = 1;
    blocked[r * cols + cols - 1] = 1;
  }
  // the entrance gap in the bottom wall
  const e = floor.entrance;
  if (e) {
    for (let c = Math.floor(e.x / NAV_CELL); c < Math.ceil((e.x + e.w) / NAV_CELL) && c < cols; c++) {
      blocked[(rows - 1) * cols + c] = 0;
    }
  }
  for (const u of floor.units) {
    const r = unitRect(u);
    const m = (side: Facing): number => (u.facing === side ? FRONT_MARGIN : SIDE_MARGIN);
    const x0 = Math.floor((r.x - m('W')) / NAV_CELL);
    const x1 = Math.ceil((r.x + r.w + m('E')) / NAV_CELL);
    const y0 = Math.floor((r.y - m('N')) / NAV_CELL);
    const y1 = Math.ceil((r.y + r.h + m('S')) / NAV_CELL);
    for (let y = Math.max(0, y0); y < Math.min(rows, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(cols, x1); x++) blocked[y * cols + x] = 1;
    }
  }
  for (const p of floor.props) {
    // tables and chairs block their whole footprint; big props (fountain, escalator) block most of theirs
    const solid = p.key === 'diningset' ? p.w : p.w >= 70 ? p.w * 0.7 : 0;
    if (solid === 0) continue;
    const x0 = Math.floor(p.x / NAV_CELL);
    const x1 = Math.ceil((p.x + solid) / NAV_CELL);
    const y0 = Math.floor(p.y / NAV_CELL);
    const y1 = Math.ceil((p.y + solid) / NAV_CELL);
    for (let y = Math.max(0, y0); y < Math.min(rows, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(cols, x1); x++) blocked[y * cols + x] = 1;
    }
  }
  return { cols, rows, blocked };
}

const cellOf = (grid: NavGrid, p: Point): number => {
  const c = Math.min(grid.cols - 1, Math.max(0, Math.floor(p.x / NAV_CELL)));
  const r = Math.min(grid.rows - 1, Math.max(0, Math.floor(p.y / NAV_CELL)));
  return r * grid.cols + c;
};

const centre = (grid: NavGrid, i: number): Point => ({
  x: (i % grid.cols) * NAV_CELL + NAV_CELL / 2,
  y: Math.floor(i / grid.cols) * NAV_CELL + NAV_CELL / 2,
});

/** The free cell nearest to a point (the point's own cell when it is free). */
function nearestFree(grid: NavGrid, start: number): number {
  if (!grid.blocked[start]) return start;
  const sc = start % grid.cols;
  const sr = Math.floor(start / grid.cols);
  for (let ring = 1; ring < Math.max(grid.cols, grid.rows); ring++) {
    let best = -1;
    let bestD = Infinity;
    for (let r = Math.max(0, sr - ring); r <= Math.min(grid.rows - 1, sr + ring); r++) {
      for (let c = Math.max(0, sc - ring); c <= Math.min(grid.cols - 1, sc + ring); c++) {
        if (Math.max(Math.abs(r - sr), Math.abs(c - sc)) !== ring) continue;
        const i = r * grid.cols + c;
        if (grid.blocked[i]) continue;
        const d = (r - sr) ** 2 + (c - sc) ** 2;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    }
    if (best >= 0) return best;
  }
  return start;
}

/** True when the straight segment between two cells crosses no blocked cell. */
function clearLine(grid: NavGrid, a: number, b: number): boolean {
  let x0 = a % grid.cols;
  let y0 = Math.floor(a / grid.cols);
  const x1 = b % grid.cols;
  const y1 = Math.floor(b / grid.cols);
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  for (;;) {
    if (grid.blocked[y0 * grid.cols + x0]) return false;
    if (x0 === x1 && y0 === y1) return true;
    const e2 = 2 * err;
    // step through corners without cutting them: also test the two cells beside a diagonal step
    if (e2 > -dy && e2 < dx) {
      if (grid.blocked[y0 * grid.cols + x0 + sx] || grid.blocked[(y0 + sy) * grid.cols + x0]) return false;
    }
    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
  }
}

/**
 * Shortest walk between two world points over open floor, as a list of waypoints (starting after `from`,
 * ending at `to`). Returns just [to] if there is no route.
 */
export function findPath(grid: NavGrid, from: Point, to: Point): Point[] {
  const start = nearestFree(grid, cellOf(grid, from));
  const goal = nearestFree(grid, cellOf(grid, to));
  if (start === goal) return [to];

  const n = grid.cols * grid.rows;
  const g = new Float32Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const gc = goal % grid.cols;
  const gr = Math.floor(goal / grid.cols);
  const h = (i: number): number => {
    const dx = Math.abs((i % grid.cols) - gc);
    const dy = Math.abs(Math.floor(i / grid.cols) - gr);
    return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
  };

  // binary heap of [f, index]
  const heap: [number, number][] = [];
  const push = (f: number, i: number): void => {
    heap.push([f, i]);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if ((heap[p] as [number, number])[0] <= (heap[k] as [number, number])[0]) break;
      [heap[p], heap[k]] = [heap[k] as [number, number], heap[p] as [number, number]];
      k = p;
    }
  };
  const pop = (): number => {
    const top = heap[0] as [number, number];
    const last = heap.pop() as [number, number];
    if (heap.length > 0) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1;
        const r = l + 1;
        let m = k;
        if (l < heap.length && (heap[l] as [number, number])[0] < (heap[m] as [number, number])[0]) m = l;
        if (r < heap.length && (heap[r] as [number, number])[0] < (heap[m] as [number, number])[0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k] as [number, number], heap[m] as [number, number]];
        k = m;
      }
    }
    return top[1];
  };

  g[start] = 0;
  push(h(start), start);
  const free = (c: number, r: number): boolean =>
    c >= 0 && r >= 0 && c < grid.cols && r < grid.rows && !grid.blocked[r * grid.cols + c];
  while (heap.length > 0) {
    const cur = pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === goal) break;
    const c = cur % grid.cols;
    const r = Math.floor(cur / grid.cols);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nc = c + dc;
        const nr = r + dr;
        if (!free(nc, nr)) continue;
        if (dr !== 0 && dc !== 0 && (!free(c + dc, r) || !free(c, r + dr))) continue; // no corner cutting
        const ni = nr * grid.cols + nc;
        const cost = g[cur] + (dr !== 0 && dc !== 0 ? 1.414 : 1);
        if (cost < (g[ni] as number)) {
          g[ni] = cost;
          prev[ni] = cur;
          push(cost + h(ni), ni);
        }
      }
    }
  }
  if (!closed[goal]) return [to];

  const cells: number[] = [];
  for (let i = goal; i !== -1; i = prev[i] as number) cells.push(i);
  cells.reverse();

  // straighten: from each anchor jump to the farthest cell still in line of sight
  const out: Point[] = [];
  let a = 0;
  while (a < cells.length - 1) {
    let b = cells.length - 1;
    while (b > a + 1 && !clearLine(grid, cells[a] as number, cells[b] as number)) b--;
    out.push(centre(grid, cells[b] as number));
    a = b;
  }
  out[out.length - 1] = to;
  return out;
}
