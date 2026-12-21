import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  Euler,
  Float32BufferAttribute,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import { Builder, palette, shade, type V3 } from "./geo";

const { timber, wood, woodLight, iron, gold } = palette;
type ShipParts = {
  b: Builder;
  g: Builder;
  color: string;
  halos: { at: V3; color: string; size: number }[];
};

/* 5 · Contact — a moored sloop. Local origin sits at sea level, bow toward +x. */
const SHIP = { length: 2.2, beam: 0.82 };
// Narrow the hull toward the bow and a little toward the stern.
const taper = (x: number) =>
  x > 0 ? 1 - 0.55 * Math.pow(Math.min(1, x / 2.25), 1.7) : 1 - 0.16 * Math.pow(Math.min(1, -x / 2.25), 2);
function hullPiece(g: BufferGeometry, y: number) {
  g.translate(0, y, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * taper(p.getX(i)));
  g.computeVertexNormals();
  return g;
}
const hullZ = (x: number, scale = 1) =>
  SHIP.beam * scale * Math.sqrt(Math.max(0, 1 - (x / (SHIP.length * scale)) ** 2)) * taper(x);
const up = new Vector3(0, 1, 0);
function rod(b: Builder, a: V3, c: V3, r: number, tint: string) {
  const dir = new Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
  const len = dir.length();
  const q = new Quaternion().setFromUnitVectors(up, dir.normalize());
  const e = new Euler().setFromQuaternion(q, "YXZ");
  b.push(new CylinderGeometry(r, r, len, 5), [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2], tint, [e.x, e.y, e.z]);
}
// A billowed triangular sail between head a, tack b and clew c.
function sailCloth(out: number[], colors: number[], a: V3, b: V3, c: V3, billow: number, stripe: string, rows = 10) {
  const pt = (r: number, k: number): number[] => {
    const t = r / rows,
      s = r ? k / r : 0;
    const wa = 1 - t,
      wb = t * (1 - s),
      wc = t * s;
    const bulge = 27 * wa * wb * wc * billow;
    return [a[0] * wa + b[0] * wb + c[0] * wc, a[1] * wa + b[1] * wb + c[1] * wc, a[2] * wa + b[2] * wb + c[2] * wc - bulge];
  };
  const cream = new Color("#fff7e8"),
    band = new Color(stripe);
  const push = (v: number[]) => {
    out.push(...v);
    const t = (v[1] - Math.min(a[1], b[1], c[1])) / (Math.max(a[1], b[1], c[1]) - Math.min(a[1], b[1], c[1]));
    (t > 0.3 && t < 0.4 ? band : cream).toArray(colors, colors.length);
  };
  for (let r = 0; r < rows; r++)
    for (let k = 0; k <= r; k++) {
      push(pt(r, k));
      push(pt(r + 1, k));
      push(pt(r + 1, k + 1));
      if (k < r) {
        push(pt(r, k));
        push(pt(r + 1, k + 1));
        push(pt(r, k + 1));
      }
    }
}
export function ship({ b, g, color, halos }: ShipParts) {
  const L = SHIP.length,
    B = SHIP.beam;
  b.push(hullPiece(new SphereGeometry(1, 36, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(L, 0.82, B), 0.34), [0, 0, 0], "#7a4127");
  b.push(hullPiece(new CylinderGeometry(1, 1, 0.16, 40, 1, true).scale(L + 0.02, 1, B + 0.01), 0.3), [0, 0, 0], color);
  b.push(hullPiece(new CylinderGeometry(1, 0.99, 0.28, 40, 1, true).scale(L - 0.02, 1, B - 0.01), 0.5), [0, 0, 0], "#f6ead0");
  b.push(hullPiece(new CylinderGeometry(1, 1, 0.05, 40).scale(L - 0.06, 1, B - 0.04), 0.4), [0, 0, 0], "#c98d58");
  b.push(hullPiece(new TorusGeometry(1, 0.035, 5, 48).rotateX(Math.PI / 2).scale(L - 0.02, 1, B - 0.01), 0.65), [0, 0, 0], timber);
  // Portholes along the camera side of the hull.
  for (const x of [-0.85, 0, 0.85]) {
    const z = hullZ(x) * 0.96 + 0.02;
    const yaw = Math.atan2(x * 0.18, 1);
    b.torus([x, 0.2, z], 0.085, 0.025, gold, Math.PI * 2, [0, yaw, 0], [5, 14]);
    g.cyl([x, 0.2, z - 0.01], 0.07, 0.07, 0.02, "#ffd89a", 12, [Math.PI / 2, yaw, 0]);
  }
  // Cabin.
  b.box([-1.1, 0.72, 0], [1.15, 0.62, 0.92], "#f2e6c8");
  b.box([-1.1, 1.07, 0], [1.34, 0.09, 1.1], shade(color, -0.2));
  b.box([-1.1, 1.13, 0], [1.2, 0.05, 0.96], shade(color, -0.1));
  for (const x of [-1.42, -0.8]) {
    g.box([x, 0.76, 0.47], [0.22, 0.2, 0.02], "#ffd89a");
    b.box([x, 0.76, 0.475], [0.03, 0.22, 0.03], timber);
    b.box([x, 0.64, 0.49], [0.28, 0.04, 0.05], timber);
  }
  b.box([-0.52, 0.66, 0], [0.03, 0.5, 0.34], wood);
  // Mast, boom, bowsprit and rigging.
  b.cyl([0.3, 2.42, 0], 0.05, 0.075, 4.1, timber, 8);
  b.cyl([0.3, 3.55, 0], 0.2, 0.17, 0.14, wood, 10);
  b.ball([0.3, 4.52, 0], [0.07, 0.07, 0.07], gold);
  b.box([0.62, 4.32, 0], [0.62, 0.13, 0.015], color, [0, 0, -0.12]);
  rod(b, [0.32, 1.1, 0], [-1.85, 1.1, 0], 0.04, timber);
  rod(b, [1.95, 0.6, 0], [3.0, 0.92, 0], 0.045, timber);
  rod(b, [0.3, 4.3, 0], [3.0, 0.92, 0], 0.01, iron);
  rod(b, [0.3, 4.3, 0], [-2.0, 0.85, 0], 0.01, iron);
  for (const side of [-1, 1]) rod(b, [0.3, 3.5, 0], [0.3, 0.66, side * hullZ(0.3)], 0.01, iron);
  // Stern and bow lanterns, a flag and a life ring.
  for (const [x, y] of [[-2.05, 1.18], [1.95, 1.05]] as [number, number][]) {
    b.cyl([x, (y + 0.6) / 2, 0], 0.025, 0.025, y - 0.6, iron, 5);
    b.cone([x, y + 0.14, 0], 0.09, 0.1, iron, 6);
    g.box([x, y, 0], [0.12, 0.16, 0.12], "#ffd27a");
    halos.push({ at: [x, y, 0], color: "#ffbf6a", size: 1.2 });
  }
  b.cyl([-2.0, 1.45, -0.2], 0.02, 0.02, 1.2, timber, 5);
  b.box([-2.22, 1.88, -0.2], [0.42, 0.26, 0.015], color);
  b.box([-2.22, 1.88, -0.19], [0.42, 0.06, 0.015], "#fff7e8");
  const ringX = 0.95;
  b.torus([ringX, 0.5, hullZ(ringX) + 0.04], 0.13, 0.04, "#fff7e8", Math.PI * 2, [0, 0.2, 0], [6, 16]);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    b.box([ringX + Math.cos(a) * 0.13, 0.5 + Math.sin(a) * 0.13, hullZ(ringX) + 0.06], [0.07, 0.07, 0.05], "#e9483a", [0, 0.2, a]);
  }
  // Anchor on the bow and some cargo on deck.
  const ax = 1.6,
    az = hullZ(ax) + 0.04;
  b.cyl([ax, 0.38, az], 0.02, 0.02, 0.36, iron, 5);
  b.torus([ax, 0.24, az], 0.12, 0.022, iron, Math.PI, [0, 0, Math.PI], [4, 10]);
  b.torus([ax, 0.58, az], 0.04, 0.015, iron, Math.PI * 2, undefined, [4, 8]);
  b.cyl([0.95, 0.62, -0.25], 0.15, 0.13, 0.4, wood, 10);
  b.box([1.3, 0.58, 0.18], [0.3, 0.3, 0.3], woodLight, [0, 0.3, 0]);
  b.torus([-1.85, 0.9, 0], 0.18, 0.025, wood, Math.PI * 2, [0, Math.PI / 2, 0], [4, 14]);
  return { top: 4.45 };
}

export function sails(color: string) {
  const pos: number[] = [],
    col: number[] = [];
  sailCloth(pos, col, [0.24, 4.15, 0], [0.24, 1.16, 0], [-1.8, 1.16, 0], -0.32, color, 12);
  sailCloth(pos, col, [0.38, 3.75, 0], [2.9, 0.98, 0], [0.82, 1.05, 0], -0.22, color, 9);
  const sail = new BufferGeometry();
  sail.setAttribute("position", new Float32BufferAttribute(pos, 3));
  sail.setAttribute("color", new Float32BufferAttribute(col, 3));
  sail.computeVertexNormals();
  return sail;
}
