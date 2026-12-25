/**
 * Grid navigation (Phase 7). A compact, deterministic 4/8-neighbour A* over a
 * cell grid. Suitable for baked/tile worlds on phones; no runtime navmesh
 * generation is claimed.
 */
export interface Vec2 {
  x: number;
  z: number;
}

export interface GridOptions {
  /** Cell size in world units (default 1). */
  cellSize?: number;
  /** Grid origin offset in world units (default 0,0). */
  originX?: number;
  originZ?: number;
  /** Allow diagonal movement (diagonals cannot cut blocked corners). Default true. */
  diagonals?: boolean;
}

export interface PathResult {
  /** World-space waypoints including the goal cell centre. Empty if unreachable. */
  points: Vec2[];
  /** Number of expanded nodes; useful for diagnostics/tests. */
  expanded: number;
  reached: boolean;
}

interface Node {
  x: number;
  y: number;
  g: number;
  f: number;
  parent: Node | null;
}

class MinHeap {
  private items: Node[] = [];
  get size(): number {
    return this.items.length;
  }
  push(n: Node): void {
    const a = this.items;
    a.push(n);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop(): Node | undefined {
    const a = this.items;
    if (a.length === 0) return undefined;
    const top = a[0];
    const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

export class NavigationGrid {
  readonly cols: number;
  readonly rows: number;
  readonly cellSize: number;
  readonly originX: number;
  readonly originZ: number;
  readonly diagonals: boolean;
  private blocked: Uint8Array;

  constructor(cols: number, rows: number, blocked?: Iterable<[number, number]>, opts: GridOptions = {}) {
    if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 1 || rows < 1) throw new Error('Grid dimensions must be positive integers');
    this.cols = cols;
    this.rows = rows;
    this.cellSize = opts.cellSize ?? 1;
    this.originX = opts.originX ?? 0;
    this.originZ = opts.originZ ?? 0;
    this.diagonals = opts.diagonals ?? true;
    this.blocked = new Uint8Array(cols * rows);
    if (blocked) for (const [x, y] of blocked) this.setBlocked(x, y, true);
  }

  private idx(x: number, y: number): number {
    return y * this.cols + x;
  }
  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.cols && y < this.rows;
  }
  setBlocked(x: number, y: number, value: boolean): void {
    if (this.inBounds(x, y)) this.blocked[this.idx(x, y)] = value ? 1 : 0;
  }
  isBlocked(x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return true;
    return this.blocked[this.idx(x, y)] === 1;
  }

  worldToCell(wx: number, wz: number): [number, number] {
    return [Math.floor((wx - this.originX) / this.cellSize), Math.floor((wz - this.originZ) / this.cellSize)];
  }
  cellToWorld(x: number, y: number): Vec2 {
    return { x: this.originX + (x + 0.5) * this.cellSize, z: this.originZ + (y + 0.5) * this.cellSize };
  }

  /** Nearest walkable cell (breadth-first ring search) to a world position. */
  nearestWalkable(wx: number, wz: number, maxRadius = 6): [number, number] | null {
    const [cx, cz] = this.worldToCell(wx, wz);
    if (!this.isBlocked(cx, cz)) return [cx, cz];
    for (let r = 1; r <= maxRadius; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          if (!this.isBlocked(cx + dx, cz + dz)) return [cx + dx, cz + dz];
        }
      }
    }
    return null;
  }

  findPath(start: Vec2, goal: Vec2): PathResult {
    const s = this.nearestWalkable(start.x, start.z);
    const g = this.nearestWalkable(goal.x, goal.z);
    if (!s || !g) return { points: [], expanded: 0, reached: false };
    const [sx, sy] = s;
    const [gx, gy] = g;
    if (sx === gx && sy === gy) return { points: [this.cellToWorld(gx, gy)], expanded: 1, reached: true };

    const total = this.cols * this.rows;
    const gScore = new Float64Array(total);
    gScore.fill(Infinity);
    const closed = new Uint8Array(total);
    const open = new MinHeap();
    const startNode: Node = { x: sx, y: sy, g: 0, f: this.heuristic(sx, sy, gx, gy), parent: null };
    gScore[this.idx(sx, sy)] = 0;
    open.push(startNode);
    const neighbors: Array<[number, number, number]> = this.diagonals
      ? [
          [1, 0, 1],
          [-1, 0, 1],
          [0, 1, 1],
          [0, -1, 1],
          [1, 1, Math.SQRT2],
          [1, -1, Math.SQRT2],
          [-1, 1, Math.SQRT2],
          [-1, -1, Math.SQRT2],
        ]
      : [
          [1, 0, 1],
          [-1, 0, 1],
          [0, 1, 1],
          [0, -1, 1],
        ];
    let expanded = 0;
    let found: Node | null = null;
    while (open.size > 0) {
      const cur = open.pop()!;
      const ci = this.idx(cur.x, cur.y);
      if (closed[ci]) continue;
      closed[ci] = 1;
      expanded++;
      if (cur.x === gx && cur.y === gy) {
        found = cur;
        break;
      }
      for (const [dx, dy, cost] of neighbors) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        if (this.isBlocked(nx, ny)) continue;
        // Prevent diagonal corner cutting.
        if (dx !== 0 && dy !== 0 && (this.isBlocked(cur.x + dx, cur.y) || this.isBlocked(cur.x, cur.y + dy))) continue;
        const ni = this.idx(nx, ny);
        if (closed[ni]) continue;
        const tentative = cur.g + cost;
        if (tentative < gScore[ni]) {
          gScore[ni] = tentative;
          open.push({ x: nx, y: ny, g: tentative, f: tentative + this.heuristic(nx, ny, gx, gy), parent: cur });
        }
      }
    }
    if (!found) return { points: [], expanded, reached: false };
    const cells: Array<[number, number]> = [];
    for (let n: Node | null = found; n; n = n.parent) cells.push([n.x, n.y]);
    cells.reverse();
    cells[0] = [sx, sy];
    // String-pull-free simplification: drop collinear interior points.
    const simplified: Array<[number, number]> = [cells[0]];
    for (let i = 1; i < cells.length - 1; i++) {
      const a = simplified[simplified.length - 1];
      const b = cells[i];
      const c = cells[i + 1];
      if ((b[0] - a[0]) * (c[1] - b[1]) !== (b[1] - a[1]) * (c[0] - b[0])) simplified.push(b);
    }
    if (cells.length > 1) simplified.push(cells[cells.length - 1]);
    return { points: simplified.map(([x, y]) => this.cellToWorld(x, y)), expanded, reached: true };
  }

  private heuristic(x: number, y: number, gx: number, gy: number): number {
    const dx = Math.abs(x - gx);
    const dy = Math.abs(y - gy);
    if (this.diagonals) return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
    return dx + dy;
  }
}
