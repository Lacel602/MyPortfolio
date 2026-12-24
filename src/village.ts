import {
  CanvasTexture,
  CylinderGeometry,
  ExtrudeGeometry,
  RepeatWrapping,
  Shape,
  DodecahedronGeometry,
  Color,
  DataTexture,
  LinearFilter,
  PlaneGeometry,
  RGBAFormat,
  Float32BufferAttribute,
} from "three";
import { Builder, clamp, frameAt, palette, random, shade, smooth, type V3 } from "./geo";

/* ------------------------------------------------------------------ *
 * Coordinates. Layout is authored in "view" space: u points to screen
 * right, v points away from the camera (screen up). The mapping to
 * world x/z is a reflection, so it is its own inverse.
 * ------------------------------------------------------------------ */
export const SEA = -0.42;
const AZ = (29 * Math.PI) / 180;
const CA = Math.cos(AZ),
  SA = Math.sin(AZ);
type P2 = [number, number];
export const toWorld = (u: number, v: number): P2 => [u * CA - v * SA, -u * SA - v * CA];
export const toView = toWorld;
const W = (p: P2) => toWorld(p[0], p[1]);

const coveAt = toWorld(0.6, -11);
const COVE = Math.atan2(coveAt[0], coveAt[1]);
export function coast(theta: number) {
  const d = Math.atan2(Math.sin(theta - COVE), Math.cos(theta - COVE));
  return (
    12.3 +
    0.55 * Math.sin(3 * theta + 0.4) +
    0.35 * Math.sin(5 * theta + 2.1) +
    0.2 * Math.sin(9 * theta) -
    1.7 * Math.exp(-((d / 0.28) ** 2))
  );
}

function segment(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax,
    dz = bz - az;
  const len2 = dx * dx + dz * dz || 1;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / len2, 0, 1);
  return { d: Math.hypot(px - ax - dx * t, pz - az - dz * t), t };
}
function polyline(px: number, pz: number, pts: P2[]) {
  let best = Infinity,
    at = 0,
    walked = 0,
    total = 0;
  for (let i = 1; i < pts.length; i++)
    total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1],
      [bx, bz] = pts[i];
    const len = Math.hypot(bx - ax, bz - az);
    const { d, t } = segment(px, pz, ax, az, bx, bz);
    if (d < best) {
      best = d;
      at = (walked + t * len) / total;
    }
    walked += len;
  }
  return { d: best, s: at };
}

/* ----------------------------- Layout ------------------------------ */
export const DOOR_Z = [1.7, 1.52, 1.8, 1.58, 1.74, 0.85];
export const houseRadius = [1.85, 1.95, 1.9, 2.05, 1.9, 0];
const bridgeStart: P2 = [4.96, -0.68];
const bridgeEnd: P2 = [7.34, 0.58];
// Face down the bridge, with the porch just beyond the last plank.
const lodgeAngle = Math.atan2(bridgeStart[0] - bridgeEnd[0], bridgeEnd[1] - bridgeStart[1]);
const lodgeSetback = DOOR_Z[3] + 1;
export const pier = { v: -7.0, half: 0.62, u0: 6.4, u1: 13.4, y: 0.12 };
const gangwayU = 10;
const shipV = pier.v - 2.3;

type SiteDef = { u: number; v: number; a: number; color: string; water?: boolean; front?: P2 };
const siteDefs: SiteDef[] = [
  { u: -8.4, v: 0.2, a: 0.75, color: "#f45144" }, // Studio: windmill on the terrace
  { u: 2.0, v: 8.0, a: -0.2, color: "#4275ed" }, // Optimization: clock tower
  { u: -4.0, v: 7.4, a: 0.3, color: "#a760d7" }, // Rendering: observatory
  {
    u: bridgeEnd[0] - Math.sin(lodgeAngle) * lodgeSetback,
    v: bridgeEnd[1] + Math.cos(lodgeAngle) * lodgeSetback,
    a: lodgeAngle,
    color: "#1dac96",
  },
  { u: -4.4, v: -5.4, a: 0.9, color: "#f79722" }, // LiveOps: market hall
  // The hull runs along local X, parallel to the pier at zero view angle.
  { u: 10.4, v: shipV, a: 0, color: "#ea538b", water: true, front: [gangwayU, pier.v] },
];
const plateauEdge = (u: number) =>
  4.3 + 0.55 * Math.sin(0.55 * u + 1) + 0.25 * Math.sin(1.3 * u);
const terraceEdge = (v: number) => -5.2 + 0.45 * Math.sin(0.8 * v + 0.5);
export function tierAt(u: number, v: number) {
  const plateau = smooth(-0.22, 0.22, v - plateauEdge(u));
  const terrace =
    smooth(-0.22, 0.22, terraceEdge(v) - u) * smooth(-0.22, 0.22, v + 3.4);
  return Math.max(2 * plateau, terrace);
}
export const sites = siteDefs.map((s, i) => {
  const [x, z] = toWorld(s.u, s.v);
  const fu = Math.sin(s.a),
    fv = -Math.cos(s.a);
  const fx = fu * CA - fv * SA,
    fz = -fu * SA - fv * CA;
  const yaw = Math.atan2(fx, fz);
  const base = s.water ? SEA : Math.round(tierAt(s.u, s.v));
  const doorX = x + fx * DOOR_Z[i],
    doorZ = z + fz * DOOR_Z[i];
  const frontU = s.front ? s.front[0] : s.u + fu * (DOOR_Z[i] + 0.9),
    frontV = s.front ? s.front[1] : s.v + fv * (DOOR_Z[i] + 0.9);
  const [frontX, frontZ] = toWorld(frontU, frontV);
  return {
    ...s,
    x,
    z,
    fx,
    fz,
    yaw,
    base,
    doorX,
    doorZ,
    frontX,
    frontZ,
    frontU,
    frontV,
  };
});
const front = (i: number): P2 => [sites[i].frontU, sites[i].frontV];

type Ramp = { a: P2; b: P2; ha: number; hb: number; w: number };
const rampDefs: Ramp[] = [
  { a: [-0.6, 2.9], b: [-0.6, 5.7], ha: 0, hb: 2, w: 1.7 },
  { a: [-3.4, -1.5], b: [-6.5, -0.7], ha: 0, hb: 1, w: 1.6 },
  { a: [-7.6, 2.9], b: [-7.3, 5.7], ha: 1, hb: 2, w: 1.5 },
];
const ramps = rampDefs.map((r) => {
  const [ax, az] = W(r.a),
    [bx, bz] = W(r.b);
  return { ...r, ax, az, bx, bz, len: Math.hypot(bx - ax, bz - az) };
});

export const pond = { c: W([5.0, 2.5]), r: 1.3 };
export const spring = { c: W([4.8, 5.9]), r: 0.8 };
export const stream = ([
  [5.0, 2.5],
  [5.7, 0.8],
  [6.6, -0.9],
  [8.0, -2.4],
  [10.1, -3.6],
  [11.6, -4.6],
] as P2[]).map(W);
export const channel = ([
  [4.8, 5.9],
  [4.8, 3.98],
] as P2[]).map(W);
export const fallTop: V3 = (() => {
  const [x, z] = W([4.8, 4.02]);
  return [x, 1.82, z] as V3;
})();
export const fallBottom: V3 = (() => {
  const [x, z] = W([4.85, 3.3]);
  return [x, -0.12, z] as V3;
})();
export const streamLevel = (s: number) => -0.12 - 0.3 * smooth(0.6, 0.9, s);
export const SPRING_LEVEL = 1.84;

export const bridge = (() => {
  const a = W(bridgeStart),
    b = W(bridgeEnd);
  return {
    a,
    b,
    len: Math.hypot(b[0] - a[0], b[1] - a[1]),
    yaw: Math.atan2(b[0] - a[0], b[1] - a[1]),
  };
})();

const plaza = { c: W([0, -0.6]), r: 2.3 };
const pathDefs: P2[][] = [
  [[0.1, -2.6], [0.3, -5.5], [0.5, -7.6], [0.6, -8.6]],
  [[0.3, -6.2], [-1.2, -6.9], front(4)],
  [[0.4, -6.6], [2.6, -7.35], [4.8, -7.3], [pier.u0 + 0.3, pier.v]],
  [[-0.5, 1.5], [-0.6, 2.9], [-0.6, 5.7], [0.4, 5.9], front(1)],
  [[-0.6, 5.7], [-1.9, 5.25], front(2)],
  [[-2.0, -1.1], [-3.4, -1.5], [-6.5, -0.7], front(0)],
  [[-6.3, -0.6], [-6.0, 1.8], [-7.6, 2.9], [-7.3, 5.7], [-5.4, 4.95], front(2)],
  [[2.1, -0.4], bridgeStart],
  [bridgeEnd, front(3)],
  [[1.9, 0.3], [3.5, 1.4]],
];
const paths = pathDefs.map((p) => p.map(W));
export function pathDistance(x: number, z: number) {
  let d = Math.hypot(x - plaza.c[0], z - plaza.c[1]) - plaza.r;
  for (const p of paths) d = Math.min(d, polyline(x, z, p).d - 0.05);
  const { d: bd } = segment(x, z, bridge.a[0], bridge.a[1], bridge.b[0], bridge.b[1]);
  return Math.min(d, bd);
}

/* ----------------------------- Height ------------------------------ */
const lower = (h: number, target: number, m: number) =>
  h > target ? h + (target - h) * m : h;
export function height(x: number, z: number) {
  const [u, v] = toView(x, z);
  let h =
    tierAt(u, v) +
    0.07 * Math.sin(0.9 * x + 0.3) * Math.sin(0.7 * z + 1.1) +
    0.04 * Math.sin(1.7 * x - 1.3 * z);
  for (const r of ramps) {
    const dx = r.bx - r.ax,
      dz = r.bz - r.az;
    const raw = ((x - r.ax) * dx + (z - r.az) * dz) / (r.len * r.len);
    if (raw < -0.4 || raw > 1.4) continue;
    const t = clamp(raw, 0, 1);
    const lateral = Math.hypot(x - r.ax - dx * t, z - r.az - dz * t);
    const beyond = Math.abs(raw - t) * r.len;
    const m = (1 - smooth(r.w / 2 - 0.1, r.w / 2 + 0.3, lateral)) * (1 - smooth(0.05, 0.5, beyond));
    if (m > 0) h += (r.ha + (r.hb - r.ha) * t - h) * m;
  }
  for (const s of sites) {
    if (s.water) continue;
    const m = 1 - smooth(2.05, 2.75, Math.hypot(x - s.x, z - s.z));
    if (m > 0) h += (s.base - h) * m;
  }
  const r = Math.hypot(x, z),
    e = coast(Math.atan2(x, z));
  h += (-0.36 - h) * smooth(e - 2.3, e - 0.3, r);
  h += (-1.25 - h) * smooth(e - 0.5, e + 0.9, r);
  h = lower(h, -0.38, 1 - smooth(pond.r - 0.35, pond.r + 0.3, Math.hypot(x - pond.c[0], z - pond.c[1])));
  const st = polyline(x, z, stream);
  if (st.d < 0.85) h = lower(h, streamLevel(st.s) - 0.22, 1 - smooth(0.36, 0.8, st.d));
  h = lower(h, 1.55, 1 - smooth(0.5, 0.95, Math.hypot(x - spring.c[0], z - spring.c[1])));
  const ch = polyline(x, z, channel);
  if (ch.d < 0.5) h = lower(h, 1.62, 1 - smooth(0.2, 0.48, ch.d));
  return h;
}
export function inWater(x: number, z: number, margin = 0) {
  if (Math.hypot(x - pond.c[0], z - pond.c[1]) < pond.r + 0.1 + margin) return true;
  if (Math.hypot(x - spring.c[0], z - spring.c[1]) < 0.85 + margin) return true;
  if (polyline(x, z, stream).d < 0.62 + margin) return true;
  return polyline(x, z, channel).d < 0.36 + margin;
}
export function streamDistance(x: number, z: number) {
  return Math.min(
    polyline(x, z, stream).d,
    Math.hypot(x - pond.c[0], z - pond.c[1]) - pond.r + 0.6,
    Math.hypot(x - fallBottom[0], z - fallBottom[2]),
  );
}
export function bridgeAt(x: number, z: number) {
  const [ax, az] = bridge.a,
    [bx, bz] = bridge.b;
  const dx = bx - ax,
    dz = bz - az;
  const t = ((x - ax) * dx + (z - az) * dz) / (bridge.len * bridge.len);
  if (t < 0 || t > 1) return null;
  const lateral = Math.abs((x - ax) * dz - (z - az) * dx) / bridge.len;
  return lateral < 0.5 ? 0.1 + 0.42 * Math.sin(Math.PI * t) : null;
}
function dockAt(x: number, z: number) {
  const [u, v] = toView(x, z);
  return Math.abs(v - pier.v) < pier.half - 0.12 && u > pier.u0 + 0.05 && u < pier.u1 - 0.15
    ? pier.y
    : null;
}
export function groundAt(x: number, z: number) {
  return bridgeAt(x, z) ?? dockAt(x, z) ?? height(x, z);
}

export const obstacles: { x: number; z: number; r: number }[] = sites
  .filter((s) => !s.water)
  .map((s, i) => ({ x: s.x, z: s.z, r: houseRadius[i] }));
obstacles.push({ x: plaza.c[0], z: plaza.c[1], r: 0.72 });
const BODY = 0.42;
function clear(x: number, z: number) {
  for (const o of obstacles) if ((o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + BODY) ** 2) return false;
  return true;
}
export function walkable(x: number, z: number) {
  if (dockAt(x, z) !== null) return clear(x, z);
  if (bridgeAt(x, z) !== null) return true;
  const h = height(x, z);
  if (h < SEA + 0.1 || inWater(x, z)) return false;
  const e = 0.16;
  const gx = height(x + e, z) - height(x - e, z),
    gz = height(x, z + e) - height(x, z - e);
  if (Math.hypot(gx, gz) / (2 * e) > 1.2) return false;
  return clear(x, z);
}
export function slopeAt(x: number, z: number) {
  const e = 0.2;
  return (
    Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) /
    (2 * e)
  );
}

/* --------------------------- Pathfinding --------------------------- */
const CELL = 0.4,
  N = 72,
  ORIGIN = -14.4;
let grid: Uint8Array | null = null;
const cellCenter = (i: number) => ORIGIN + (i + 0.5) * CELL;
function navGrid() {
  if (grid) return grid;
  grid = new Uint8Array(N * N);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) grid[j * N + i] = walkable(cellCenter(i), cellCenter(j)) ? 1 : 0;
  return grid;
}
function nearestCell(x: number, z: number, g: Uint8Array) {
  const ci = Math.floor((x - ORIGIN) / CELL),
    cj = Math.floor((z - ORIGIN) / CELL);
  for (let ring = 0; ring < 8; ring++) {
    let best = -1,
      bestD = Infinity;
    for (let j = cj - ring; j <= cj + ring; j++)
      for (let i = ci - ring; i <= ci + ring; i++) {
        if (i < 0 || j < 0 || i >= N || j >= N || !g[j * N + i]) continue;
        const d = (cellCenter(i) - x) ** 2 + (cellCenter(j) - z) ** 2;
        if (d < bestD) {
          bestD = d;
          best = j * N + i;
        }
      }
    if (best >= 0) return best;
  }
  return -1;
}
export function lineClear(ax: number, az: number, bx: number, bz: number) {
  const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.18);
  for (let k = 1; k <= steps; k++)
    if (!walkable(ax + ((bx - ax) * k) / steps, az + ((bz - az) * k) / steps)) return false;
  return true;
}
export function findPath(sx: number, sz: number, tx: number, tz: number): P2[] | null {
  const g = navGrid();
  const start = nearestCell(sx, sz, g),
    goal = nearestCell(tx, tz, g);
  if (start < 0 || goal < 0) return null;
  const cost = new Float32Array(N * N).fill(Infinity);
  const from = new Int32Array(N * N).fill(-1);
  const closed = new Uint8Array(N * N);
  const heap: [number, number][] = [];
  const push = (f: number, n: number) => {
    heap.push([f, n]);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0],
      last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1,
          r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  const gi = goal % N,
    gj = Math.floor(goal / N);
  const guess = (n: number) => Math.hypot((n % N) - gi, Math.floor(n / N) - gj);
  cost[start] = 0;
  push(guess(start), start);
  while (heap.length) {
    const [, n] = pop();
    if (closed[n]) continue;
    closed[n] = 1;
    if (n === goal) break;
    const i = n % N,
      j = Math.floor(n / N);
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di,
          nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        const m = nj * N + ni;
        if (!g[m] || closed[m]) continue;
        if (di && dj && (!g[j * N + ni] || !g[nj * N + i])) continue;
        const c = cost[n] + (di && dj ? Math.SQRT2 : 1);
        if (c < cost[m]) {
          cost[m] = c;
          from[m] = n;
          push(c + guess(m), m);
        }
      }
  }
  if (from[goal] < 0 && goal !== start) return null;
  const cells: P2[] = [];
  for (let n = goal; n >= 0; n = from[n]) cells.push([cellCenter(n % N), cellCenter(Math.floor(n / N))]);
  cells.reverse();
  if (walkable(tx, tz)) cells.push([tx, tz]);
  // String-pull: skip ahead to the furthest waypoint in a straight walkable line.
  const out: P2[] = [];
  let cx = sx,
    cz = sz,
    k = 0;
  while (k < cells.length) {
    let far = k;
    for (let m = cells.length - 1; m > k; m--)
      if (lineClear(cx, cz, cells[m][0], cells[m][1])) {
        far = m;
        break;
      }
    out.push(cells[far]);
    [cx, cz] = cells[far];
    k = far + 1;
  }
  return out;
}

/* ----------------------------- Terrain ----------------------------- */
const SIZE = 30,
  SEG = 210;
const grassA = new Color("#79c257"),
  grassB = new Color("#5daa49"),
  grassTop = new Color("#9ad063"),
  meadow = new Color("#b5d86a"),
  rockA = new Color("#b9a48f"),
  rockB = new Color("#94816f"),
  rockDeep = new Color("#6f6058"),
  sand = new Color("#f3d9a0"),
  wetSand = new Color("#d6b47c"),
  dirt = new Color("#d8ae76"),
  dirtEdge = new Color("#b98e5a"),
  cobble = new Color("#d6cab2"),
  cobbleDark = new Color("#b6a88e"),
  pebble = new Color("#8f9f94");
function buildTerrain() {
  const g = new PlaneGeometry(SIZE, SIZE, SEG, SEG).rotateX(-Math.PI / 2);
  g.deleteAttribute("uv");
  const pos = g.attributes.position;
  const row = SEG + 1;
  const hs = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    hs[i] = height(pos.getX(i), pos.getZ(i));
    pos.setY(i, hs[i]);
  }
  g.computeVertexNormals();
  const normal = g.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const c = new Color(),
    tmp = new Color();
  const at = (ix: number, iy: number) =>
    hs[clamp(iy, 0, SEG) * row + clamp(ix, 0, SEG)];
  for (let iy = 0; iy <= SEG; iy++)
    for (let ix = 0; ix <= SEG; ix++) {
      const i = iy * row + ix;
      const x = pos.getX(i),
        z = pos.getZ(i),
        h = hs[i];
      const ny = normal.getY(i);
      const n1 = Math.sin(x * 1.3 + Math.sin(z * 0.7) * 2) * Math.sin(z * 1.1 - x * 0.4);
      c.copy(grassA).lerp(grassB, 0.5 + 0.5 * n1);
      if (h > 1.5) c.lerp(grassTop, 0.45);
      else if (h > 0.6) c.lerp(meadow, 0.35);
      const r = Math.hypot(x, z),
        e = coast(Math.atan2(x, z));
      const beach = smooth(e - 2.9, e - 2.2, r) * (1 - smooth(0.3, 0.9, h));
      c.lerp(tmp.copy(sand).lerp(wetSand, smooth(-0.2, -0.4, h)), beach);
      const pd = pathDistance(x, z);
      const onPath = 1 - smooth(0.42, 0.62, pd);
      const plazaD = Math.hypot(x - plaza.c[0], z - plaza.c[1]);
      if (plazaD < plaza.r + 0.2) {
        const checker = (Math.floor(x * 2.2 + 0.5 * Math.floor(z * 2.2)) + Math.floor(z * 2.2)) & 1;
        tmp.copy(checker ? cobble : cobbleDark);
        c.lerp(tmp, 1 - smooth(plaza.r - 0.1, plaza.r + 0.15, plazaD));
      } else if (onPath > 0) c.lerp(tmp.copy(dirt).lerp(dirtEdge, smooth(0.25, 0.55, pd)), onPath);
      if (inWater(x, z, 0.12)) c.lerp(pebble, 0.85);
      const steep = 1 - smooth(0.5, 0.78, ny);
      if (steep > 0) {
        const band = Math.sin(h * 7 + Math.sin(x * 0.8 + z * 0.6) * 1.5) > 0;
        tmp.copy(band ? rockA : rockB).lerp(rockDeep, smooth(1.2, -0.6, h) * 0.6);
        c.lerp(tmp, steep);
      }
      // Cheap ambient occlusion from the height grid: hollows darken, rims brighten.
      const avg =
        (at(ix - 4, iy) + at(ix + 4, iy) + at(ix, iy - 4) + at(ix, iy + 4)) / 4;
      const cavity = clamp((avg - h) * 0.45, -0.12, 0.32);
      c.multiplyScalar(1 - Math.max(0, cavity));
      if (cavity < 0) c.lerp(tmp.set("#fff4d6"), -cavity * 0.6);
      c.toArray(colors, i * 3);
    }
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return g;
}
export const ground = buildTerrain();

export const heightMap = (() => {
  const size = 256,
    data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = -16 + ((i + 0.5) / size) * 32,
        z = -16 + ((j + 0.5) / size) * 32;
      const value = clamp(((height(x, z) + 1.5) / 4) * 255, 0, 255);
      data.set([value, value, value, 255], (j * size + i) * 4);
    }
  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
})();

/* ------------------------------ Decor ------------------------------ */
export type Halo = { x: number; y: number; z: number; color: string; size: number; flicker: number };
export const halos: Halo[] = [];
export const trees: { x: number; z: number; s: number }[] = [];
export const bushes: { x: number; y: number; z: number; s: number; rot: number }[] = [];
export const tufts: { x: number; y: number; z: number; s: number; rot: number; tint: number }[] = [];
export const flowers: { x: number; y: number; z: number; color: string }[] = [];
const lampSpots: P2[] = [];
/** Lantern glass of every street lamp, with the ground height under it. */
export const lamps: { x: number; y: number; z: number; ground: number }[] = [];
const rand = random(7);

function lamp(b: Builder, glow: Builder, x: number, z: number, y = groundAt(x, z), arm = false) {
  b.cyl([x, y + 0.08, z], 0.16, 0.2, 0.16, palette.stoneDark, 8);
  b.cyl([x, y + 1.0, z], 0.045, 0.06, 1.8, palette.iron, 8);
  b.torus([x, y + 1.55, z], 0.08, 0.02, palette.iron, Math.PI * 2, [Math.PI / 2, 0, 0], [4, 10]);
  let lx = x,
    lz = z,
    ly = y + 2.02;
  if (arm) {
    b.box([x + 0.2, y + 1.88, z], [0.45, 0.04, 0.04], palette.iron);
    lx = x + 0.38;
    ly = y + 1.72;
  }
  b.box([lx, ly - 0.15, lz], [0.26, 0.04, 0.26], palette.iron);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]])
    b.box([lx + dx * 0.11, ly, lz + dz * 0.11], [0.03, 0.28, 0.03], palette.iron);
  b.cone([lx, ly + 0.24, lz], 0.2, 0.2, palette.iron, 4, [0, Math.PI / 4, 0]);
  b.ball([lx, ly + 0.36, lz], [0.04, 0.04, 0.04], palette.iron, undefined, [6, 4]);
  glow.box([lx, ly, lz], [0.17, 0.24, 0.17], "#ffd27a");
  halos.push({ x: lx, y: ly, z: lz, color: "#ffb35c", size: 1.5, flicker: 0.12 });
  lamps.push({ x: lx, y: ly, z: lz, ground: y });
  obstacles.push({ x, z, r: 0.18 });
  lampSpots.push([x, z]);
}

function rock(b: Builder, x: number, z: number, s: number, tint = "#a59b8f", solid = false) {
  const y = height(x, z);
  const rot: V3 = [rand() * 0.6, rand() * Math.PI, rand() * 0.5];
  b.push(
    createRock(s),
    [x, y + s * 0.25, z],
    shade(tint, (rand() - 0.5) * 0.08),
    rot,
  );
  if (solid && s > 0.3) obstacles.push({ x, z, r: s * 0.8 });
}
function createRock(s: number) {
  return new DodecahedronGeometry(s, 0).scale(1, 0.62 + rand() * 0.3, 0.8 + rand() * 0.3);
}

function tree(f: Builder, x: number, z: number, s: number, kind: number) {
  const y = height(x, z) - 0.05;
  trees.push({ x, z, s });
  obstacles.push({ x, z, r: 0.28 + 0.12 * s });
  const trunk = "#7b4a2d";
  if (kind === 1) {
    // Pine
    f.cyl([x, y + 0.5 * s, z], 0.1 * s, 0.17 * s, 1.0 * s, trunk, 7, undefined, 0);
    const greens = ["#2f7d4a", "#378c50", "#43a05a"];
    for (let k = 0; k < 3; k++)
      f.cone([x, y + (1.05 + k * 0.62) * s, z], (1.0 - k * 0.24) * s, 1.15 * s, greens[k], 9, [0, rand() * 2, 0], 0.4 + k * 0.3);
    return;
  }
  f.cyl([x, y + 0.62 * s, z], 0.12 * s, 0.22 * s, 1.3 * s, trunk, 7, undefined, 0);
  f.cyl([x + 0.22 * s, y + 1.05 * s, z], 0.04 * s, 0.07 * s, 0.6 * s, trunk, 5, [0, 0, -0.8], 0.2);
  const blossom = kind === 2;
  const tones = blossom
    ? ["#f49ac1", "#f7b6d2", "#e77fae"]
    : ["#2f9a57", "#56b84c", "#82ca45"];
  f.ball([x, y + 1.62 * s, z], [1.0 * s, 0.95 * s, 1.0 * s], tones[0], undefined, [10, 7], 0.8);
  f.ball([x - 0.34 * s, y + 2.12 * s, z - 0.1 * s], [0.78 * s, 0.8 * s, 0.78 * s], tones[1], undefined, [10, 7], 1);
  f.ball([x + 0.48 * s, y + 1.92 * s, z + 0.28 * s], [0.6 * s, 0.62 * s, 0.6 * s], tones[2], undefined, [9, 6], 1);
  if (!blossom && rand() < 0.5)
    for (let j = 0; j < 4; j++) {
      const a = rand() * Math.PI * 2;
      f.ball([x + Math.sin(a) * 0.85 * s, y + (1.5 + rand() * 0.7) * s, z + Math.cos(a) * 0.85 * s], [0.1, 0.1, 0.1], "#ff5d3a", undefined, [6, 4], 0.9);
    }
}

function fence(b: Builder, pts: P2[]) {
  // Sink the feet slightly into the triangulated ground at the cliff edges.
  function post(x: number, z: number) {
    const y = height(x, z);
    b.box([x, y + 0.26, z], [0.09, 0.76, 0.09], palette.wood);
    return y;
  }
  let [x, z] = pts[0];
  let y = post(x, z);
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1],
      [bx, bz] = pts[i];
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / 0.7));
    const yaw = Math.atan2(bx - ax, bz - az);
    for (let k = 1; k <= n; k++) {
      const nextX = ax + ((bx - ax) * k) / n;
      const nextZ = az + ((bz - az) * k) / n;
      const nextY = post(nextX, nextZ);
      const pitch = Math.atan2(y - nextY, len / n);
      const span = Math.hypot(len / n, nextY - y);
      for (const ry of [0.24, 0.5])
        b.box(
          [(x + nextX) / 2, (y + nextY) / 2 + ry, (z + nextZ) / 2],
          [0.05, 0.07, span + 0.06], palette.woodLight, [pitch, yaw, 0],
        );
      x = nextX;
      y = nextY;
      z = nextZ;
    }
  }
}

function stairs(b: Builder, r: (typeof ramps)[number], steps: number, tint: string, walls: boolean) {
  const yaw = Math.atan2(r.bx - r.ax, r.bz - r.az);
  for (let k = 0; k < steps; k++) {
    const t = (k + 0.5) / steps;
    const x = r.ax + (r.bx - r.ax) * t,
      z = r.az + (r.bz - r.az) * t;
    const y = r.ha + (r.hb - r.ha) * ((k + 1) / steps);
    b.box([x, y - 0.12, z], [r.w - 0.2, 0.24, r.len / steps + 0.02], shade(tint, k % 2 ? 0.03 : -0.02), [0, yaw, 0]);
    if (walls)
      for (const side of [-1, 1]) {
        const P = frameAt([x, y, z], yaw);
        b.box(P(side * (r.w / 2 + 0.05), 0.05, 0), [0.28, 0.5, r.len / steps + 0.03], shade(palette.stoneDark, (k % 3) * 0.02), [0, yaw, 0]);
      }
  }
}

function buildWell() {
  const b = new Builder();
  const rand = random(238);
  const { timber, wood, woodLight, iron } = palette;
  const half = Math.PI / 2;
  const across: V3 = [0, 0, half];

  // Staggered masonry with an open shaft. The water sits below the coping.
  for (let row = 0; row < 4; row++) {
    const cap = row === 3;
    const outer = cap ? 0.71 : row === 0 ? 0.68 : 0.64;
    const inner = cap ? 0.43 : 0.45;
    const step = Math.PI / 6;
    const w = (r: number) => r * Math.tan(step / 2) - 0.012;
    const wedge = new Shape();
    wedge.moveTo(-w(outer), outer);
    wedge.lineTo(w(outer), outer);
    wedge.lineTo(w(inner), inner);
    wedge.lineTo(-w(inner), inner);
    wedge.closePath();
    const block = new ExtrudeGeometry(wedge, {
      depth: 0.164, bevelSize: 0.01, bevelThickness: 0.012, bevelSegments: 1,
    }).rotateX(-half);
    for (let i = 0; i < 12; i++) {
      const color = shade(cap ? "#ead6b2" : "#b6a99c", rand() * 0.14 - 0.07);
      b.push(block.clone(), [0, row * 0.19 - 0.035, 0], color, [0, (i + (row % 2) / 2) * step, 0]);
    }
    block.dispose();
  }
  b.lathe([0, 0, 0], [[0.59, 0], [0.59, 0.68], [0.48, 0.68], [0.48, 0]], "#796555", 24);
  b.cyl([0, 0.535, 0], 0.49, 0.49, 0.03, "#319cb9", 24);
  b.torus([0, 0.551, 0], 0.26, 0.008, "#a3ebec", 4.6, [-half, 0.5, 0], [4, 16]);

  // Timber supports, winding drum and a suspended pail.
  const z = -0.16;
  for (const side of [-1, 1]) {
    const x = side * 0.57;
    b.box([x, 1.28, z], [0.13, 1.19, 0.14], wood);
    for (const y of [0.77, 1.55]) b.box([x, y, z], [0.16, 0.09, 0.17], timber);
    b.box([x, 1.62, z], [0.14, 0.1, 1.03], timber);
    for (const d of [-1, 1])
      b.box([x, 1.43, z + d * 0.19], [0.085, 0.48, 0.085], woodLight, [d * 0.83, 0, 0]);
  }
  b.cyl([0, 1.24, z], 0.064, 0.064, 1.48, timber, 10, across);
  b.box([-0.75, 1.13, z], [0.055, 0.29, 0.065], iron);
  b.cyl([-0.83, 1.02, z], 0.04, 0.04, 0.18, woodLight, 8, across);
  for (let i = -3; i <= 3; i++)
    b.cyl([i * 0.04, 1.24, z], 0.085, 0.085, 0.038, "#eac084", 10, across);
  b.cyl([0, 1.15, z + 0.08], 0.014, 0.014, 0.21, "#eac084", 6);
  b.torus([0, 0.93, z + 0.08], 0.14, 0.013, iron, Math.PI, undefined, [4, 10]);
  b.lathe([0, 0.73, z + 0.08], [[0.11, 0], [0.15, 0.22], [0.13, 0.22], [0.095, 0.02], [0, 0.02]], woodLight, 10);
  for (const h of [0.04, 0.19])
    b.torus([0, 0.73 + h, z + 0.08], 0.112 + h * 0.18, 0.014, iron, Math.PI * 2, [half, 0, 0], [4, 10]);

  // Overlapping terracotta tiles and a rounded ridge.
  for (const side of [-1, 1]) {
    const tilt: V3 = [side * Math.atan2(0.36, 0.54), 0, 0];
    b.box([0, 1.79, z + side * 0.27], [1.68, 0.09, 0.66], timber, tilt);
    for (let row = 0; row < 3; row++) {
      for (let i = -3; i <= 3; i++) {
        const at: V3 = [i * 0.25, 2 - row * 0.13, z + side * (0.11 + row * 0.18)];
        b.box(at, [0.246, 0.066, 0.245], shade("#ce593a", rand() * 0.09 - 0.045), tilt);
      }
    }
  }
  b.cyl([0, 2.06, z], 0.078, 0.078, 1.8, "#ed8951", 8, across);

  // Project a subtle grain in local coordinates across the merged pieces.
  const geometry = b.finish()!;
  const { position, normal } = geometry.attributes;
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    uv[i * 2] = Math.abs(normal.getX(i)) > 0.72 ? z : x;
    uv[i * 2 + 1] = Math.abs(normal.getY(i)) > 0.72 ? z : y;
  }
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  const grain = document.createElement("canvas");
  grain.width = grain.height = 128;
  const ctx = grain.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "rgba(100, 72, 53, 0.21)";
  for (let i = 0; i < 480; i++)
    ctx.fillRect(rand() * 128, rand() * 128, 1 + rand() * 6, 1 + rand() * 1.5);
  const texture = new CanvasTexture(grain);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  const [x, worldZ] = plaza.c;
  return { geometry, texture, at: [x, height(x, worldZ), worldZ] as V3, yaw: AZ + 0.46 };
}
export const well = buildWell();

function buildDecor() {
  const props = new Builder();
  const foliage = new Builder(true);
  const glow = new Builder();

  // Signpost on the plaza.
  {
    const [x, z] = W([1.5, -2.6]);
    const y = height(x, z);
    props.cyl([x, y + 0.8, z], 0.05, 0.06, 1.6, palette.wood, 6);
    sites.forEach((s, i) => {
      if (i > 3) return;
      const yaw = Math.atan2(s.x - x, s.z - z) + Math.PI / 2;
      props.box([x, y + 1.45 - i * 0.22, z], [0.75, 0.16, 0.05], s.color, [0, yaw, 0]);
    });
    obstacles.push({ x, z, r: 0.15 });
  }
  // Steps carved into the slopes.
  stairs(props, ramps[0], 12, "#cbbfab", true);
  stairs(props, ramps[2], 8, palette.woodLight, false);
  {
    const r = ramps[1];
    const yaw = Math.atan2(r.bx - r.ax, r.bz - r.az);
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const x = r.ax + (r.bx - r.ax) * t,
        z = r.az + (r.bz - r.az) * t;
      const P = frameAt([x, height(x, z), z], yaw);
      for (const side of [-1, 1])
        props.cyl(P(side * 0.86, 0.08, 0), 0.09, 0.09, 0.5, palette.wood, 6, [Math.PI / 2, yaw, 0]);
    }
  }
  // Fences along the cliff tops.
  const tEdge = (v: number): P2 => W([terraceEdge(v) - 0.25, v]);
  fence(props, [-3.1, -2.6, -2.2].map(tEdge));
  fence(props, [0.5, 1.5, 2.6, 3.5].map(tEdge));
  fence(props, [toWorld(-9.4, -3.15), toWorld(-6.4, -3.15)]);
  const pEdge = (u: number): P2 => W([u, plateauEdge(u) + 0.28]);
  fence(props, [-6.4, -5.2, -4, -2.8, -1.7].map(pEdge));
  fence(props, [0.5, 1.5, 2.5, 3.6].map(pEdge));

  // Bridge across the stream.
  {
    const { a, b, len, yaw } = bridge;
    const n = 14;
    for (let k = 0; k < n; k++) {
      const t0 = k / n,
        t1 = (k + 1) / n;
      const y0 = 0.1 + 0.42 * Math.sin(Math.PI * t0),
        y1 = 0.1 + 0.42 * Math.sin(Math.PI * t1);
      const t = (t0 + t1) / 2;
      const x = a[0] + (b[0] - a[0]) * t,
        z = a[1] + (b[1] - a[1]) * t;
      const pitch = -Math.atan2(y1 - y0, len / n);
      props.box([x, (y0 + y1) / 2 - 0.04, z], [1.3, 0.07, len / n - 0.02], shade(palette.woodLight, k % 2 ? 0.04 : -0.03), [pitch, yaw, 0]);
      const P = frameAt([x, (y0 + y1) / 2, z], yaw);
      for (const side of [-1, 1]) {
        props.box(P(side * 0.66, -0.1, 0), [0.1, 0.12, len / n + 0.02], palette.wood, [pitch, yaw, 0]);
        props.box(P(side * 0.62, 0.52, 0), [0.07, 0.07, len / n + 0.02], palette.wood, [pitch, yaw, 0]);
        if (k % 2 === 0) props.box(P(side * 0.62, 0.24, 0), [0.08, 0.56, 0.08], palette.timber, [0, yaw, 0]);
      }
    }
    for (const [px, pz] of [a, b]) {
      const P = frameAt([px, height(px, pz), pz], yaw);
      for (const side of [-1, 1]) props.cyl(P(side * 0.66, 0.35, 0), 0.09, 0.11, 0.8, palette.timber, 8);
    }
    const p1 = frameAt([a[0], 0, a[1]], yaw)(-1.05, 0, -0.35);
    lamp(props, glow, p1[0], p1[2]);
    const p2 = frameAt([b[0], 0, b[1]], yaw)(1.55, 0, 0);
    lamp(props, glow, p2[0], p2[2]);
  }

  // Pier along screen-right, with a T-head, moorings, lamps and cargo.
  {
    const yaw = Math.atan2(...(toWorld(1, 0) as P2));
    const at = (u: number, v: number, y: number): V3 => {
      const [x, z] = toWorld(u, v);
      return [x, y, z];
    };
    for (let u = pier.u0 + 0.12, k = 0; u < pier.u1; u += 0.24, k++)
      props.box(at(u, pier.v, pier.y - 0.03), [pier.half * 2, 0.07, 0.21], shade(palette.woodLight, k % 2 ? 0.04 : -0.03), [0, yaw, 0]);
    // T-head across the end of the pier.
    const head = pier.u1 - 0.75;
    for (let v = pier.v - 1.5; v < pier.v + 1.5; v += 0.24)
      if (Math.abs(v - pier.v) > pier.half - 0.05)
        props.box(at(head, v, pier.y - 0.03), [1.3, 0.07, 0.21], shade(palette.woodLight, Math.round(v * 4) % 2 ? 0.04 : -0.03), [0, yaw + Math.PI / 2, 0]);
    for (const side of [-1, 1]) {
      props.box(at((pier.u0 + pier.u1) / 2, pier.v + side * (pier.half - 0.02), pier.y - 0.1), [0.08, 0.1, pier.u1 - pier.u0], palette.timber, [0, yaw, 0]);
      for (let u = pier.u0 + 0.9; u <= pier.u1 - 0.2; u += 1.05) {
        const [x, y, z] = at(u, pier.v + side * (pier.half - 0.05), 0);
        props.cyl([x, -0.38, z], 0.08, 0.09, 1.3, palette.timber, 7);
        props.ball([x, 0.27, z], [0.09, 0.05, 0.09], palette.timber);
      }
      for (const dv of [0.9, 1.45]) {
        const [x, , z] = at(head + side * 0.55, pier.v + side * dv, 0);
        props.cyl([x, -0.38, z], 0.08, 0.09, 1.3, palette.timber, 7);
      }
    }
    // Bollards with rope, and a gangplank to the sloop.
    for (const u of [9.0, 11.6]) {
      const p = at(u, pier.v - pier.half + 0.14, pier.y + 0.14);
      props.cyl(p, 0.07, 0.09, 0.26, palette.iron, 8);
      props.torus([p[0], pier.y + 0.06, p[2]], 0.15, 0.035, "#d8c08a", Math.PI * 2, [Math.PI / 2, 0, 0], [5, 12]);
    }
    const gangwayLength = pier.v - pier.half - (shipV + 0.7);
    props.box(
      at(gangwayU, pier.v - pier.half - gangwayLength / 2, pier.y + 0.09),
      [0.5, 0.05, gangwayLength + 0.1],
      palette.woodLight,
      [0.15, yaw + Math.PI / 2, 0],
    );
    lamp(props, glow, ...(toWorld(pier.u0 + 0.35, pier.v + pier.half + 0.3) as P2));
    const [lx, lz] = toWorld(head + 0.4, pier.v + 1.3);
    lamp(props, glow, lx, lz, pier.y, true);
    const cargo: [number, number, string][] = [
      [5.9, -8.0, "crate"],
      [5.5, -8.45, "barrel"],
      [6.2, -8.5, "barrel"],
      [5.6, -5.9, "crate"],
      [5.95, -6.25, "crate"],
      [10.9, -6.62, "barrel"],
    ];
    for (const [u, v, kind] of cargo) {
      const [x, z] = toWorld(u, v);
      const y = groundAt(x, z);
      if (kind === "crate") {
        props.box([x, y + 0.22, z], [0.44, 0.44, 0.44], palette.woodLight, [0, rand(), 0]);
        props.box([x, y + 0.22, z], [0.47, 0.08, 0.47], palette.wood, [0, rand(), 0]);
      } else {
        props.cyl([x, y + 0.27, z], 0.2, 0.18, 0.54, palette.wood, 10);
        for (const ry of [0.1, 0.44]) props.torus([x, y + ry, z], 0.2, 0.02, palette.iron, Math.PI * 2, [Math.PI / 2, 0, 0], [4, 12]);
      }
      obstacles.push({ x, z, r: 0.25 });
    }
    // Mailbox at the head of the pier: this is the contact desk.
    {
      const [x, z] = toWorld(pier.u0 - 0.2, pier.v - 1.05);
      const y = height(x, z);
      const P = frameAt([x, y, z], yaw - Math.PI / 2);
      const rot: V3 = [0, yaw - Math.PI / 2, 0];
      props.box(P(0, 0.5, 0), [0.08, 1.0, 0.08], palette.wood, rot);
      props.box(P(0, 1.08, 0), [0.3, 0.22, 0.44], "#ea538b", rot);
      props.push(new CylinderGeometry(0.15, 0.15, 0.44, 12), P(0, 1.19, 0), "#ea538b", [Math.PI / 2, yaw - Math.PI / 2, 0]);
      props.box(P(0.17, 1.22, -0.05), [0.02, 0.22, 0.05], "#ffd23f", rot);
      props.box(P(0.17, 1.33, 0.02), [0.02, 0.07, 0.16], "#ffd23f", rot);
      obstacles.push({ x, z, r: 0.2 });
    }
  }

  // Bench and reeds by the pond, lily pads on top.
  {
    const [x, z] = W([3.35, 1.25]);
    const y = height(x, z);
    const yaw = Math.atan2(pond.c[0] - x, pond.c[1] - z);
    const P = frameAt([x, y, z], yaw);
    props.box(P(0, 0.38, 0), [1.1, 0.07, 0.36], palette.woodLight, [0, yaw, 0]);
    props.box(P(0, 0.62, -0.18), [1.1, 0.24, 0.06], palette.woodLight, [0, yaw, 0]);
    for (const side of [-1, 1]) props.box(P(side * 0.45, 0.18, 0), [0.08, 0.36, 0.3], palette.wood, [0, yaw, 0]);
    obstacles.push({ x, z, r: 0.45 });
    for (let k = 0; k < 6; k++) {
      const a = rand() * Math.PI * 2,
        rr = rand() * 0.9;
      props.cyl([pond.c[0] + Math.sin(a) * rr, -0.1, pond.c[1] + Math.cos(a) * rr], 0.18, 0.18, 0.015, "#4fa64a", 10);
      if (k % 2) props.ball([pond.c[0] + Math.sin(a) * rr, -0.06, pond.c[1] + Math.cos(a) * rr], [0.06, 0.05, 0.06], "#ffb0d0");
    }
    for (let k = 0; k < 26; k++) {
      const a = rand() * Math.PI * 2;
      const pts = k < 14 ? pond.c : stream[1 + (k % 3)];
      const rr = k < 14 ? pond.r + 0.15 + rand() * 0.25 : 0.7 + rand() * 0.2;
      const rx = pts[0] + Math.sin(a) * rr,
        rz = pts[1] + Math.cos(a) * rr;
      const ry = height(rx, rz);
      if (ry < -0.2) continue;
      const hgt = 0.4 + rand() * 0.35;
      const tilt: V3 = [rand() * 0.2, 0, rand() * 0.2];
      if (pathDistance(rx, rz) < 0.8) continue;
      foliage.cyl([rx, ry + hgt / 2, rz], 0.012, 0.02, hgt, "#5b8f3a", 4, tilt, 0.6);
      if (k % 3 === 0) foliage.cyl([rx, ry + hgt, rz], 0.035, 0.035, 0.14, "#7a4a2a", 6, undefined, 0.8);
    }
  }
  // Rocks around the waterfall and the spring.
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    const rr = spring.r + 0.25 + rand() * 0.2;
    rock(props, spring.c[0] + Math.sin(a) * rr, spring.c[1] + Math.cos(a) * rr, 0.22 + rand() * 0.15, "#a9a7a0");
  }
  for (const [u, v, s] of [[4.05, 4.1, 0.42], [5.55, 4.0, 0.45], [4.0, 3.3, 0.35], [5.85, 3.35, 0.4], [4.5, 3.95, 0.26], [5.2, 4.05, 0.28]] as V3[]) {
    const [x, z] = toWorld(u, v);
    rock(props, x, z, s, "#9d9a94", true);
  }

  // Lamps along every path.
  for (const p of paths) {
    let carry = 1.6;
    for (let i = 1; i < p.length; i++) {
      const [ax, az] = p[i - 1],
        [bx, bz] = p[i];
      const len = Math.hypot(bx - ax, bz - az);
      for (let d = carry; d < len; d += 3.6) {
        const t = d / len;
        const side = lampSpots.length % 2 ? 1 : -1;
        const nx = (-(bz - az) / len) * side * 0.9,
          nz = ((bx - ax) / len) * side * 0.9;
        const x = ax + (bx - ax) * t + nx,
          z = az + (bz - az) * t + nz;
        if (
          lampSpots.some(([lx, lz]) => Math.hypot(lx - x, lz - z) < 2.6) ||
          inWater(x, z, 0.3) ||
          slopeAt(x, z) > 0.35 ||
          bridgeAt(x, z) !== null ||
          pathDistance(x, z) < 0.5 ||
          !clear(x, z) ||
          height(x, z) < -0.2
        )
          continue;
        lamp(props, glow, x, z);
      }
      carry = Math.max(0.6, carry - len);
    }
  }
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.6;
    const x = plaza.c[0] + Math.sin(a) * (plaza.r + 0.25),
      z = plaza.c[1] + Math.cos(a) * (plaza.r + 0.25);
    if (paths.every((p) => polyline(x, z, p).d > 0.75) && !lampSpots.some(([lx, lz]) => Math.hypot(lx - x, lz - z) < 1.6))
      lamp(props, glow, x, z, undefined, k % 2 === 0);
  }

  // Scatter: trees, bushes, boulders, grass and flowers.
  const keepOut = (x: number, z: number, pathGap: number, houseGap: number) => {
    if (pathDistance(x, z) < pathGap) return true;
    if (inWater(x, z, 0.5)) return true;
    if (sites.some((s) => Math.hypot(s.x - x, s.z - z) < houseGap || Math.hypot(s.frontX - x, s.frontZ - z) < 1.3)) return true;
    if (ramps.some((r) => segment(x, z, r.ax, r.az, r.bx, r.bz).d < r.w / 2 + 0.5)) return true;
    if (lampSpots.some(([lx, lz]) => Math.hypot(lx - x, lz - z) < 0.8)) return true;
    const [u, v] = toView(x, z);
    if (Math.abs(u - 0.6) < 2.0 && v < -7.8) return true;
    if (Math.abs(v - pier.v) < 1.9 && u > pier.u0 - 1.6) return true;
    return Math.hypot(x - bridge.a[0], z - bridge.a[1]) < 1.4 || Math.hypot(x - bridge.b[0], z - bridge.b[1]) < 1.4;
  };
  for (let attempt = 0; attempt < 2600 && trees.length < 58; attempt++) {
    const a = rand() * Math.PI * 2,
      rr = Math.sqrt(rand()) * 12.5;
    const x = Math.sin(a) * rr,
      z = Math.cos(a) * rr;
    const h = height(x, z);
    if (h < 0.02 || slopeAt(x, z) > 0.45) continue;
    const edge = coast(a) - rr;
    if (rand() > 0.3 + 0.7 * smooth(5, 1.5, edge) + (h > 1.5 ? 0.3 : 0)) continue;
    const s = 0.62 + rand() * 0.5;
    if (keepOut(x, z, 1.1 + s * 0.3, 2.85 + s * 0.4)) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.1 * (t.s + s))) continue;
    if (Math.hypot(x - plaza.c[0], z - plaza.c[1]) < 3.4) continue;
    const [, v] = toView(x, z);
    const small = v < -6 ? 0.78 : 1;
    const kind = h > 1.5 ? (rand() < 0.6 ? 1 : 0) : rand() < 0.22 ? 2 : rand() < 0.2 ? 1 : 0;
    tree(foliage, x, z, s * small, kind);
  }
  for (let attempt = 0; attempt < 1600 && bushes.length < 30; attempt++) {
    const a = rand() * Math.PI * 2,
      rr = Math.sqrt(rand()) * 11.5;
    const x = Math.sin(a) * rr,
      z = Math.cos(a) * rr;
    const h = height(x, z);
    if (h < 0.02 || slopeAt(x, z) > 0.4) continue;
    const pd = pathDistance(x, z);
    if (pd > 2.8 || keepOut(x, z, 0.85, 2.5)) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.0) || bushes.some((t) => Math.hypot(t.x - x, t.z - z) < 1.3)) continue;
    if (!clear(x, z)) continue;
    bushes.push({ x, y: h, z, s: 0.38 + rand() * 0.2, rot: rand() * Math.PI });
  }
  for (let u = -9; u <= 9; u += 1.1) {
    const v = plateauEdge(u) - 0.55 - rand() * 0.3;
    const [x, z] = toWorld(u + rand() * 0.4, v);
    if (keepOut(x, z, 0.8, 2.6) || height(x, z) > 0.4 || height(x, z) < 0) continue;
    rock(props, x, z, 0.22 + rand() * 0.28, "#a89d90", true);
  }
  for (let attempt = 0; attempt < 400; attempt++) {
    const a = rand() * Math.PI * 2,
      rr = 4 + Math.sqrt(rand()) * 8.5;
    const x = Math.sin(a) * rr,
      z = Math.cos(a) * rr;
    const h = height(x, z);
    if (h < -0.3 || keepOut(x, z, 0.7, 2.4) || rand() < 0.75) continue;
    rock(props, x, z, 0.1 + rand() * 0.16, h < 0.1 ? "#c9b896" : "#a59b8f");
  }
  for (let attempt = 0; attempt < 5000 && tufts.length < 900; attempt++) {
    const x = (rand() - 0.5) * 26,
      z = (rand() - 0.5) * 26;
    const h = height(x, z);
    if (h < 0.05 || slopeAt(x, z) > 0.55 || pathDistance(x, z) < 0.45 || inWater(x, z, 0.15)) continue;
    if (sites.some((s) => Math.hypot(s.x - x, s.z - z) < 2.0)) continue;
    tufts.push({ x, y: h, z, s: 0.7 + rand() * 0.6, rot: rand() * Math.PI * 2, tint: rand() });
  }
  for (let cluster = 0; cluster < 34; cluster++) {
    const cx = (rand() - 0.5) * 22,
      cz = (rand() - 0.5) * 22;
    const color = ["#ff6f91", "#ffd166", "#f4f1ff", "#b28dff", "#ff9a5a"][cluster % 5];
    for (let k = 0; k < 9; k++) {
      const x = cx + (rand() - 0.5) * 1.6,
        z = cz + (rand() - 0.5) * 1.6;
      const h = height(x, z);
      if (h < 0.05 || slopeAt(x, z) > 0.5 || pathDistance(x, z) < 0.4 || inWater(x, z, 0.2)) continue;
      if (sites.some((s) => Math.hypot(s.x - x, s.z - z) < 2.0)) continue;
      flowers.push({ x, y: h, z, color });
    }
  }
  return { props: props.finish()!, foliage: foliage.finish()!, glow: glow.finish()! };
}
export const decor = buildDecor();

const canvas = document.createElement("canvas");
canvas.width = canvas.height = 64;
const context = canvas.getContext("2d")!;
const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
gradient.addColorStop(0, "#fff");
gradient.addColorStop(0.55, "#ffffffc0");
gradient.addColorStop(1, "#ffffff00");
context.fillStyle = gradient;
context.fillRect(0, 0, 64, 64);
export const contactMap = new CanvasTexture(canvas);
