import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Matrix4,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export type V3 = [number, number, number];
const matrix = new Matrix4();
const euler = new Euler();
const quaternion = new Quaternion();
const scale = new Vector3(1, 1, 1);
const offset = new Vector3();

export const clamp = (x: number, a: number, b: number) =>
  Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export function random(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shade(tint: string, lightness: number, hue = 0) {
  return "#" + new Color(tint).offsetHSL(hue, 0, lightness).getHexString();
}

// Collects primitives into one vertex-colored geometry (one draw call).
export class Builder {
  parts: BufferGeometry[] = [];
  constructor(private swayAttribute = false) {}
  push(
    source: BufferGeometry,
    at: V3,
    tint: string,
    rotation?: V3,
    sway = 0,
  ) {
    const geometry = source.index ? source.toNonIndexed() : source;
    if (geometry !== source) source.dispose();
    geometry.deleteAttribute("uv");
    const count = geometry.attributes.position.count;
    const colors = new Float32Array(count * 3);
    const color = new Color(tint);
    for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    if (this.swayAttribute)
      geometry.setAttribute(
        "sway",
        new Float32BufferAttribute(new Float32Array(count).fill(sway), 1),
      );
    const [rx, ry, rz] = rotation ?? [0, 0, 0];
    euler.set(rx, ry, rz, "YXZ");
    matrix.compose(offset.set(...at), quaternion.setFromEuler(euler), scale);
    geometry.applyMatrix4(matrix);
    this.parts.push(geometry);
    return this;
  }
  box(at: V3, size: V3, tint: string, rotation?: V3, sway = 0) {
    return this.push(new BoxGeometry(...size), at, tint, rotation, sway);
  }
  cyl(
    at: V3,
    top: number,
    bottom: number,
    height: number,
    tint: string,
    segments = 14,
    rotation?: V3,
    sway = 0,
  ) {
    return this.push(
      new CylinderGeometry(top, bottom, height, segments),
      at,
      tint,
      rotation,
      sway,
    );
  }
  ball(
    at: V3,
    size: V3,
    tint: string,
    rotation?: V3,
    detail: [number, number] = [12, 8],
    sway = 0,
  ) {
    return this.push(
      new SphereGeometry(1, detail[0], detail[1]).scale(...size),
      at,
      tint,
      rotation,
      sway,
    );
  }
  dome(at: V3, size: V3, tint: string, segments = 18) {
    return this.push(
      new SphereGeometry(1, segments, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(
        ...size,
      ),
      at,
      tint,
    );
  }
  cone(
    at: V3,
    radius: number,
    height: number,
    tint: string,
    segments = 14,
    rotation?: V3,
    sway = 0,
  ) {
    return this.push(
      new ConeGeometry(radius, height, segments),
      at,
      tint,
      rotation,
      sway,
    );
  }
  torus(
    at: V3,
    radius: number,
    tube: number,
    tint: string,
    arc = Math.PI * 2,
    rotation?: V3,
    segments: [number, number] = [6, 24],
  ) {
    return this.push(
      new TorusGeometry(radius, tube, segments[0], segments[1], arc),
      at,
      tint,
      rotation,
    );
  }
  lathe(at: V3, profile: [number, number][], tint: string, segments = 20) {
    return this.push(
      new LatheGeometry(
        profile.map(([r, y]) => new Vector2(r, y)),
        segments,
      ),
      at,
      tint,
    );
  }
  // Triangular prism, apex up, extruded along z and centered.
  prism(at: V3, half: number, rise: number, depth: number, tint: string, rotY = 0) {
    const shape = new Shape();
    shape.moveTo(-half, 0);
    shape.lineTo(half, 0);
    shape.lineTo(0, rise);
    shape.closePath();
    const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    g.translate(0, 0, -depth / 2);
    return this.push(g, at, tint, [0, rotY, 0]);
  }
  finish() {
    if (!this.parts.length) return null;
    const merged = mergeGeometries(this.parts);
    this.parts.forEach((part) => part.dispose());
    this.parts = [];
    merged.computeBoundingSphere();
    return merged;
  }
}

// Local frame helper: offsets (dx, dy, dz) in a frame rotated by rotY around `at`.
export function frameAt(at: V3, rotY: number) {
  const c = Math.cos(rotY),
    s = Math.sin(rotY);
  return (dx: number, dy: number, dz: number): V3 => [
    at[0] + dx * c + dz * s,
    at[1] + dy,
    at[2] - dx * s + dz * c,
  ];
}

export const palette = {
  stone: "#cfc4b3",
  stoneDark: "#9e958a",
  plaster: "#fdf1d8",
  timber: "#6a3f2a",
  wood: "#9c5d37",
  woodLight: "#c58a55",
  iron: "#3b3540",
  gold: "#ffc94a",
  glass: "#ffcf7d",
  leaf: "#4caf50",
};

type WindowOptions = {
  shutter?: string;
  flowers?: boolean;
  round?: boolean;
  frame?: string;
};
export function addWindow(
  b: Builder,
  glow: Builder,
  at: V3,
  rotY: number,
  w = 0.48,
  h = 0.6,
  options: WindowOptions = {},
) {
  const P = frameAt(at, rotY);
  const rot: V3 = [0, rotY, 0];
  const frame = options.frame ?? palette.timber;
  if (options.round) {
    glow.cyl(P(0, 0, 0.02), w / 2, w / 2, 0.05, palette.glass, 16, [Math.PI / 2, rotY, 0]);
    b.torus(P(0, 0, 0.05), w / 2 + 0.03, 0.05, frame, Math.PI * 2, [0, rotY, 0], [6, 18]);
    b.box(P(0, 0, 0.06), [0.04, w, 0.04], frame, rot);
    b.box(P(0, 0, 0.06), [w, 0.04, 0.04], frame, rot);
    return;
  }
  glow.box(P(0, 0, 0.02), [w, h, 0.04], palette.glass, rot);
  b.box(P(0, h / 2 + 0.04, 0.06), [w + 0.14, 0.08, 0.09], frame, rot);
  b.box(P(0, -h / 2 - 0.05, 0.08), [w + 0.22, 0.08, 0.14], frame, rot);
  for (const side of [-1, 1])
    b.box(P((side * (w + 0.06)) / 2, 0, 0.06), [0.06, h, 0.08], frame, rot);
  b.box(P(0, 0, 0.06), [0.035, h, 0.04], frame, rot);
  b.box(P(0, h * 0.1, 0.06), [w, 0.035, 0.04], frame, rot);
  if (options.shutter)
    for (const side of [-1, 1]) {
      const s = options.shutter;
      b.box(P(side * (w / 2 + 0.17), 0, 0.07), [0.26, h + 0.04, 0.05], s, [
        0,
        rotY - side * 0.25,
        0,
      ]);
      b.box(P(side * (w / 2 + 0.17), h * 0.2, 0.11), [0.22, 0.03, 0.02], shade(s, -0.12), [
        0,
        rotY - side * 0.25,
        0,
      ]);
    }
  if (options.flowers) {
    b.box(P(0, -h / 2 - 0.16, 0.16), [w + 0.12, 0.16, 0.2], palette.wood, rot);
    const tints = ["#ff6f91", "#ffd166", "#ff9a5a", "#f4f1ff"];
    for (let i = 0; i < 4; i++) {
      const x = -w / 2 + 0.05 + (i * (w - 0.1)) / 3;
      b.ball(P(x, -h / 2 - 0.04, 0.17), [0.09, 0.08, 0.09], "#4f9e3a", rot, [6, 5]);
      b.ball(P(x + 0.02, -h / 2 + 0.03, 0.2), [0.06, 0.06, 0.06], tints[i], rot, [6, 5]);
    }
  }
}

// Shingled cone roof: stacked frusta, each lip stepping out like a tile row.
export function coneRoof(
  b: Builder,
  at: V3,
  radius: number,
  height: number,
  tint: string,
  rows = 6,
  segments = 18,
  rotY = 0,
  scallops = true,
) {
  for (let i = 0; i < rows; i++) {
    const t0 = i / rows,
      t1 = (i + 1) / rows;
    const bottom = radius * (1 - t0) + 0.06;
    const top = Math.max(0.02, radius * (1 - t1) - 0.02);
    const y0 = at[1] + height * t0;
    const y1 = at[1] + height * t1 + (i < rows - 1 ? 0.04 : 0);
    b.cyl(
      [at[0], (y0 + y1) / 2, at[2]],
      top,
      bottom,
      y1 - y0,
      shade(tint, i % 2 ? 0.035 : -0.03),
      segments,
      [0, rotY, 0],
    );
  }
  if (scallops) {
    const count = Math.max(8, Math.round(radius * 9));
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + rotY;
      b.ball(
        [at[0] + Math.sin(a) * (radius + 0.04), at[1] + 0.02, at[2] + Math.cos(a) * (radius + 0.04)],
        [0.17, 0.08, 0.17],
        shade(tint, -0.09),
        undefined,
        [6, 4],
      );
    }
  }
}

// Gable roof with its ridge along local z, built from overlapping tile rows.
export function gableRoof(
  b: Builder,
  at: V3,
  width: number,
  depth: number,
  rise: number,
  tint: string,
  rows = 6,
  rotY = 0,
) {
  const P = frameAt(at, rotY);
  const half = width / 2;
  const angle = Math.atan2(rise, half);
  const slope = Math.hypot(half, rise);
  for (const side of [-1, 1]) {
    for (let i = 0; i < rows; i++) {
      const t = (i + 0.5) / rows;
      const lift = 0.07 + (i % 2) * 0.025;
      const nx = Math.sin(angle) * side,
        ny = Math.cos(angle);
      b.box(
        P(side * half * (1 - t) + nx * lift, rise * t + ny * lift, 0),
        [(slope / rows) * 1.18, 0.07, depth],
        shade(tint, i % 2 ? 0.04 : -0.025),
        [0, rotY, -side * angle],
      );
    }
    // Scalloped eave tiles.
    const count = Math.round(depth / 0.26);
    for (let k = 0; k <= count; k++)
      b.ball(
        P(side * (half + 0.02), 0.02, -depth / 2 + (k * depth) / count),
        [0.1, 0.06, 0.15],
        shade(tint, -0.1),
        [0, rotY, -side * angle],
        [6, 4],
      );
  }
  b.cyl(P(0, rise + 0.08, 0), 0.09, 0.09, depth + 0.1, shade(tint, -0.14), 8, [
    Math.PI / 2,
    rotY,
    0,
  ]);
}

// A plank door built around its hinge (x from 0 to w, y from 0 to h).
export function doorLeaf(w: number, h: number, tint = "#7a4426") {
  const d = new Builder();
  const planks = 4;
  for (let i = 0; i < planks; i++)
    d.box(
      [((i + 0.5) * w) / planks, h / 2, 0],
      [w / planks - 0.012, h, 0.06],
      shade(tint, i % 2 ? 0.03 : -0.02),
    );
  for (const y of [0.22, h - 0.25])
    d.box([w / 2, y, 0.035], [w * 0.96, 0.07, 0.02], palette.iron);
  d.box([w * 0.5, h * 0.55, 0.035], [0.06, h * 0.75, 0.02], palette.iron, [0, 0, 0.62]);
  d.torus([w - 0.13, h * 0.48, 0.06], 0.055, 0.014, palette.gold, Math.PI * 2, undefined, [
    5, 12,
  ]);
  d.ball([w - 0.13, h * 0.53, 0.05], [0.03, 0.03, 0.03], palette.gold);
  return d.finish()!;
}

// A doorway that stands proud of the wall: posts and lintel (or arch) in
// front, a lit opening behind the leaf, and steps up to the sill.
export function doorFrame(
  b: Builder,
  glow: Builder,
  z: number,
  w: number,
  h: number,
  sill: number,
  tint = palette.timber,
  arch = true,
) {
  const top = sill + h;
  for (const side of [-1, 1]) {
    b.box([side * (w / 2 + 0.09), sill + h / 2, z + 0.05], [0.16, h, 0.2], tint);
    b.box([side * (w / 2 + 0.09), sill + 0.06, z + 0.07], [0.22, 0.12, 0.24], shade(tint, -0.08));
  }
  if (arch) {
    b.torus([0, top, z + 0.05], w / 2 + 0.09, 0.085, tint, Math.PI, undefined, [6, 16]);
    b.box([0, top + w / 2 + 0.16, z + 0.07], [0.16, 0.12, 0.14], shade(tint, 0.08));
  } else {
    b.box([0, top + 0.07, z + 0.06], [w + 0.4, 0.15, 0.22], tint);
    b.box([0, top + 0.17, z + 0.03], [w + 0.5, 0.06, 0.26], shade(tint, -0.08));
  }
  // The lit opening seen once the leaf swings out.
  glow.box([0, sill + h / 2, z - 0.005], [w, h, 0.01], "#ffb15a");
  if (arch) glow.dome([0, top, z - 0.005], [w / 2, w / 2, 0.01], "#ffb15a", 12);
  // Steps up to the sill.
  b.box([0, sill / 2, z + 0.3], [w + 0.46, sill, 0.56], palette.stoneDark);
  b.box([0, sill / 2 - 0.04, z + 0.7], [w + 0.2, sill - 0.04, 0.28], palette.stone);
}
