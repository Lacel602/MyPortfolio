import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  Euler,
  Float32BufferAttribute,
  OctahedronGeometry,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import {
  Builder,
  addWindow,
  coneRoof,
  doorFrame,
  doorLeaf,
  frameAt,
  gableRoof,
  palette,
  random,
  shade,
  type V3,
} from "./geo";
import { DOOR_Z, sites } from "./village";

export const SILL = 0.15;

export type Spin = { geometry: BufferGeometry; at: V3; yaw: number; speed: number };
export type House = {
  solid: BufferGeometry;
  glow: BufferGeometry;
  // Null for the ship, which has no door to swing.
  door: BufferGeometry | null;
  doorGlow: BufferGeometry | null;
  sail: BufferGeometry | null;
  doorW: number;
  doorH: number;
  doorZ: number;
  sill: number;
  ship: boolean;
  top: number;
  spins: Spin[];
  smoke: V3[];
  halos: { at: V3; color: string; size: number }[];
};
type Parts = {
  b: Builder;
  g: Builder;
  color: string;
  spins: Spin[];
  smoke: V3[];
  halos: { at: V3; color: string; size: number }[];
};
const { stone, stoneDark, plaster, timber, wood, woodLight, iron, gold } = palette;
const pale = (tint: string, k = 0.72) =>
  "#" + new Color(tint).lerp(new Color("#fff8ec"), k).getHexString();
const rand = random(42);

// The doorway being built: decoration that would sit in front of it is skipped.
const zone = { z: 0, w: 0, h: 0, on: false };
const inDoor = (x: number, y: number, z: number) =>
  zone.on && z > zone.z - 0.75 && Math.abs(x) < zone.w / 2 + 0.36 && y < SILL + zone.h + zone.w / 2 + 0.32;

function stoneBumps(b: Builder, radius: number, y0: number, rows: number, count: number) {
  for (let k = 0; k < rows; k++)
    for (let j = 0; j < count; j++) {
      const a = ((j + (k % 2) * 0.5) / count) * Math.PI * 2;
      if (inDoor(Math.sin(a) * radius, y0 + k * 0.32, Math.cos(a) * radius)) continue;
      b.box(
        [Math.sin(a) * radius, y0 + k * 0.32, Math.cos(a) * radius],
        [0.34 + rand() * 0.12, 0.2, 0.08],
        shade(stone, (rand() - 0.5) * 0.12),
        [0, a, 0],
      );
    }
}
function wallStones(b: Builder, P: (x: number, y: number, z: number) => V3, w: number, h: number, rotY: number) {
  for (let y = 0.15; y < h; y += 0.3)
    for (let x = -w / 2 + 0.2 + ((y * 10) % 2) * 0.12; x < w / 2 - 0.15; x += 0.42) {
      const at = P(x, y, 0.02);
      if (inDoor(at[0], at[1], at[2])) continue;
      b.box(at, [0.34, 0.2, 0.06], shade(stone, (rand() - 0.5) * 0.12), [0, rotY, 0]);
    }
}

/* 0 · Studio — windmill with balcony and lean-to */
function windmill({ b, g, color, spins, halos }: Parts) {
  b.cyl([0, -0.1, 0], 1.78, 1.86, 0.4, stoneDark, 18);
  b.cyl([0, 0.8, 0], 1.5, 1.62, 1.6, stone, 18);
  stoneBumps(b, 1.58, 0.25, 4, 14);
  b.cyl([0, 1.64, 0], 1.6, 1.6, 0.12, timber, 18);
  b.cyl([0, 1.72, 0], 1.98, 1.98, 0.1, woodLight, 22);
  for (let j = 0; j < 18; j++) {
    const a = (j / 18) * Math.PI * 2;
    b.box([Math.sin(a) * 1.9, 1.96, Math.cos(a) * 1.9], [0.05, 0.44, 0.05], wood);
  }
  b.torus([0, 2.18, 0], 1.9, 0.035, wood, Math.PI * 2, [Math.PI / 2, 0, 0], [5, 32]);
  b.cyl([0, 2.55, 0], 1.15, 1.38, 1.7, plaster, 18);
  for (let j = 0; j < 8; j++) {
    const a = (j / 8) * Math.PI * 2 + 0.2;
    b.box([Math.sin(a) * 1.28, 2.55, Math.cos(a) * 1.28], [0.1, 1.72, 0.08], timber, [-0.135, a, 0]);
  }
  b.cyl([0, 3.42, 0], 1.22, 1.22, 0.12, timber, 18);
  coneRoof(b, [0, 3.44, 0], 1.55, 1.6, color, 6, 18);
  b.cyl([0, 5.2, 0], 0.03, 0.03, 0.4, iron, 6);
  b.ball([0, 5.42, 0], [0.09, 0.09, 0.09], gold);
  for (const a of [-0.95, 0.95])
    addWindow(b, g, [Math.sin(a) * 1.58, 0.95, Math.cos(a) * 1.58], a, 0.44, 0.52, {
      shutter: shade(color, -0.05),
      flowers: true,
    });
  for (const a of [-1.3, 1.25, Math.PI])
    addWindow(b, g, [Math.sin(a) * 1.28, 2.6, Math.cos(a) * 1.28], a, 0.38, 0.46, { shutter: pale(color, 0.3) });
  // Lean-to shed.
  b.box([-1.95, 0.55, -0.55], [0.9, 1.1, 1.4], pale(color, 0.85));
  b.box([-1.95, 1.12, -0.55], [1.15, 0.08, 1.6], shade(color, -0.12), [0, 0, 0.35]);
  b.box([-2.38, 0.5, -0.1], [0.04, 0.8, 0.5], wood);
  for (let k = 0; k < 3; k++) b.ball([1.55 + k * 0.28, 0.22, 1.05 - k * 0.2], [0.2, 0.24, 0.18], "#e7d3a8");
  b.torus([1.95, 0.45, 0.2], 0.42, 0.05, wood, Math.PI * 2, [0.3, 1.2, 0], [5, 16]);
  // Blades: a separate spinning part on the front-left.
  const blades = new Builder();
  blades.cyl([0, 0, -0.5], 0.08, 0.08, 1.0, timber, 8, [Math.PI / 2, 0, 0]);
  blades.cyl([0, 0, 0], 0.2, 0.2, 0.24, wood, 10, [Math.PI / 2, 0, 0]);
  blades.ball([0, 0, 0.14], [0.13, 0.13, 0.13], gold);
  for (let k = 0; k < 4; k++) {
    const r = (k * Math.PI) / 2;
    const P = (d: number, side: number): V3 => [
      -Math.sin(r) * d + Math.cos(r) * side,
      Math.cos(r) * d + Math.sin(r) * side,
      0.06,
    ];
    blades.box(P(1.0, 0), [0.1, 2.0, 0.08], timber, [0, 0, r]);
    blades.box(P(1.2, 0.3), [0.5, 1.45, 0.025], k % 2 ? "#fff3dc" : pale(color, 0.55), [0, 0, r]);
    for (const d of [0.55, 1.0, 1.45, 1.9]) blades.box(P(d, 0.3), [0.56, 0.04, 0.05], wood, [0, 0, r]);
    blades.box(P(1.2, 0.56), [0.04, 1.5, 0.05], wood, [0, 0, r]);
  }
  const yaw = -1.15;
  spins.push({ geometry: blades.finish()!, at: [Math.sin(yaw) * 1.85, 3.0, Math.cos(yaw) * 1.85], yaw, speed: 0.9 });
  b.cyl([Math.sin(yaw) * 1.45, 3.0, Math.cos(yaw) * 1.45], 0.16, 0.2, 0.5, timber, 8, [Math.PI / 2, yaw, 0]);
  halos.push({ at: [0.78, 1.5, 1.9], color: "#ffbf6a", size: 1.0 });
  b.box([0.78, 1.66, 1.74], [0.04, 0.04, 0.3], iron);
  b.cyl([0.78, 1.6, 1.88], 0.012, 0.012, 0.12, iron, 4);
  g.box([0.78, 1.47, 1.88], [0.14, 0.18, 0.14], "#ffd27a");
  return { top: 5.5 };
}

/* 1 · Optimization — timber hall with a clock tower */
function clockTower({ b, g, color, spins }: Parts) {
  b.box([0, -0.05, 0], [3.35, 0.4, 3.15], stoneDark);
  b.box([0, 0.32, 0], [3.06, 0.64, 2.86], stone);
  wallStones(b, (x, y, z) => [x, y, 1.43 + z], 3.0, 0.62, 0);
  b.box([0, 1.1, 0], [3.0, 0.92, 2.8], plaster);
  for (const [x, z] of [[-1.5, 1.4], [1.5, 1.4], [-1.5, -1.4], [1.5, -1.4]])
    b.box([x, 0.85, z], [0.14, 1.4, 0.14], timber);
  b.box([0, 1.58, 1.43], [3.1, 0.12, 0.12], timber);
  // Jettied upper floor.
  const upper = pale(color, 0.8);
  b.box([0, 2.2, 0], [3.3, 1.2, 3.1], upper);
  for (const x of [-1.65, -0.55, 0.55, 1.65]) b.box([x, 2.2, 1.56], [0.12, 1.22, 0.08], timber);
  for (const y of [1.62, 2.78]) b.box([0, y, 1.57], [3.36, 0.12, 0.1], timber);
  for (const x of [-1.1, 1.1]) {
    b.box([x, 2.2, 1.58], [0.07, 1.1, 0.04], timber, [0, 0, 0.75]);
    b.box([x, 2.2, 1.58], [0.07, 1.1, 0.04], timber, [0, 0, -0.75]);
  }
  for (const x of [-1.4, 0, 1.4]) b.box([x, 1.55, 1.5], [0.1, 0.1, 0.3], timber, [0.6, 0, 0]);
  coneRoof(b, [0, 2.78, 0], 2.72, 1.05, color, 4, 4, Math.PI / 4, false);
  // Tower.
  b.box([0, 3.95, 0], [1.7, 2.6, 1.7], stone);
  for (let y = 2.85; y < 5.2; y += 0.42)
    for (const [x, z] of [[-0.86, 0.86], [0.86, 0.86], [-0.86, -0.86], [0.86, -0.86]])
      b.box([x, y, z], [0.26, 0.2, 0.26], shade(stone, -0.06));
  for (let k = 0; k < 4; k++) {
    const yaw = (k * Math.PI) / 2;
    const P = frameAt([0, 4.45, 0], yaw);
    b.cyl(P(0, 0, 0.86), 0.52, 0.52, 0.06, "#fff7e4", 24, [Math.PI / 2, yaw, 0]);
    b.torus(P(0, 0, 0.9), 0.53, 0.05, gold, Math.PI * 2, [0, yaw, 0], [6, 24]);
    for (let n = 0; n < 12; n++) {
      const a = (n / 12) * Math.PI * 2;
      b.box(P(Math.sin(a) * 0.42, Math.cos(a) * 0.42, 0.9), [0.04, n % 3 ? 0.06 : 0.12, 0.02], iron, [0, yaw, -a]);
    }
    b.box(P(0, 0.85, 0.86), [0.5, 0.42, 0.04], "#2c2232", [0, yaw, 0]);
    b.torus(P(0, 1.06, 0.86), 0.25, 0.04, stoneDark, Math.PI, [0, yaw, 0], [4, 10]);
  }
  g.box([0, 5.25, 0], [0.3, 0.3, 0.3], "#ffcf6a");
  b.box([0, 5.32, 0], [1.92, 0.14, 1.92], timber);
  coneRoof(b, [0, 5.38, 0], 1.48, 1.9, color, 5, 4, Math.PI / 4, false);
  b.cyl([0, 7.55, 0], 0.03, 0.03, 0.6, iron, 6);
  b.ball([0, 7.85, 0], [0.1, 0.1, 0.1], gold);
  b.box([0.12, 7.62, 0], [0.42, 0.04, 0.03], iron);
  b.cone([0.36, 7.62, 0], 0.06, 0.12, iron, 4, [0, 0, -Math.PI / 2]);
  // Side annex.
  b.box([-2.0, 0.6, -0.4], [1.0, 1.2, 1.7], pale(color, 0.9));
  gableRoof(b, [-2.0, 1.2, -0.4], 1.25, 1.9, 0.55, shade(color, -0.06), 3, 0);
  b.prism([-2.0, 1.2, 0.47], 0.5, 0.45, 0.06, pale(color, 0.9));
  addWindow(b, g, [-2.0, 0.72, 0.47], 0, 0.36, 0.42, { flowers: true });
  // Windows.
  for (const x of [-1.02, 1.02]) addWindow(b, g, [x, 1.05, 1.42], 0, 0.46, 0.52, { flowers: true });
  for (const x of [-1.1, 0, 1.1]) addWindow(b, g, [x, 2.18, 1.56], 0, 0.42, 0.5, {});
  for (const z of [-0.6, 0.6]) {
    addWindow(b, g, [1.66, 2.18, z], Math.PI / 2, 0.42, 0.5, {});
    addWindow(b, g, [1.51, 1.05, z], Math.PI / 2, 0.42, 0.5, { shutter: shade(color, -0.08) });
  }
  // Clock hands spin in front of the main face.
  const hand = (length: number, width: number) => {
    const h = new Builder();
    h.box([0, length / 2 - 0.05, 0], [width, length, 0.025], iron);
    h.ball([0, 0, 0], [0.05, 0.05, 0.03], gold);
    return h.finish()!;
  };
  spins.push({ geometry: hand(0.42, 0.04), at: [0, 4.45, 0.93], yaw: 0, speed: -0.55 });
  spins.push({ geometry: hand(0.28, 0.06), at: [0, 4.45, 0.95], yaw: 0, speed: -0.05 });
  return { top: 7.9 };
}

/* 2 · Rendering — observatory with dome, telescope and crystal turret */
function observatory({ b, g, color, halos }: Parts) {
  b.cyl([0, -0.1, 0], 1.95, 2.0, 0.4, stoneDark, 20);
  b.cyl([0, 1.05, 0], 1.68, 1.72, 2.1, stone, 20);
  stoneBumps(b, 1.7, 0.25, 6, 16);
  b.cyl([0, 2.12, 0], 1.8, 1.8, 0.14, timber, 20);
  for (const a of [-0.85, 0.85, -2.3, 2.3]) {
    const P = frameAt([Math.sin(a) * 1.82, 0, Math.cos(a) * 1.82], a);
    b.box(P(0, 0.85, 0), [0.34, 1.7, 0.42], stoneDark, [0, a, 0]);
    b.box(P(0, 1.75, -0.05), [0.3, 0.3, 0.3], stoneDark, [0.6, a, 0]);
  }
  b.dome([0, 2.18, 0], [1.75, 1.62, 1.75], color, 24);
  for (let k = 0; k < 10; k++) {
    const rib = new TorusGeometry(1, 0.025, 4, 18, Math.PI / 2).scale(1.77, 1.64, 1.77);
    b.push(rib, [0, 2.18, 0], shade(color, -0.15), [0, (k / 10) * Math.PI * 2, 0]);
  }
  const slit = new TorusGeometry(1, 0.17, 4, 14, Math.PI * 0.46).scale(1.76, 1.63, 1.76);
  b.push(slit, [0, 2.18, 0], "#1f1830", [0, 0.55 - Math.PI / 2, 0]);
  const t = frameAt([0, 0, 0], 0.55);
  b.cyl(t(0, 3.35, 1.15), 0.15, 0.2, 1.9, "#d0a54c", 12, [0.85, 0.55, 0]);
  for (const d of [0.35, 0.95]) b.cyl(t(0, 3.0 + d * 0.65, 0.75 + d * 0.75), 0.22, 0.22, 0.08, iron, 12, [0.85, 0.55, 0]);
  g.cyl(t(0, 4.0, 1.88), 0.15, 0.15, 0.03, "#8ff3ff", 12, [0.85, 0.55, 0]);
  halos.push({ at: t(0, 4.0, 1.9), color: "#8ff3ff", size: 0.9 });
  b.cyl([0, 3.85, 0], 0.03, 0.05, 0.35, iron, 6);
  b.ball([0, 4.08, 0], [0.1, 0.1, 0.1], gold);
  for (let k = 0; k < 7; k++) {
    const a = rand() * Math.PI * 2,
      el = 0.4 + rand() * 0.8;
    g.ball([Math.sin(a) * Math.cos(el) * 1.76, 2.18 + Math.sin(el) * 1.63, Math.cos(a) * Math.cos(el) * 1.76], [0.05, 0.05, 0.05], "#fff2a0");
  }
  // Turret.
  const tx = 1.45,
    tz = -0.85;
  b.cyl([tx, 1.55, tz], 0.55, 0.6, 3.1, pale(stone, 0.3), 12);
  b.cyl([tx, 3.12, tz], 0.66, 0.66, 0.1, timber, 12);
  coneRoof(b, [tx, 3.15, tz], 0.72, 1.15, shade(color, -0.05), 4, 12);
  addWindow(b, g, [tx + 0.2, 2.4, tz + 0.55], 0.35, 0.22, 0.34, { round: true });
  const crystal = new OctahedronGeometry(0.22).scale(1, 1.7, 1);
  g.push(crystal, [tx, 4.6, tz], "#c79bff");
  halos.push({ at: [tx, 4.6, tz], color: "#b98cff", size: 1.6 });
  for (const a of [-0.95, 0.95, Math.PI])
    addWindow(b, g, [Math.sin(a) * 1.72, 1.2, Math.cos(a) * 1.72], a, 0.46, 0.46, { round: true, frame: stoneDark });
  // Rune stones.
  for (const side of [-1, 1]) {
    b.box([side * 0.95, 0.35, 2.15], [0.22, 0.7, 0.16], stoneDark, [0, side * 0.2, side * 0.06]);
    g.box([side * 0.95, 0.42, 2.24], [0.08, 0.32, 0.02], "#b58cff", [0, side * 0.2, side * 0.06]);
  }
  return { top: 4.9 };
}

/* 3 · Physics — two-storey timber lodge with steep roof and chimney */
function lodge({ b, g, color, smoke, halos }: Parts) {
  b.box([0, -0.05, 0], [3.55, 0.4, 3.35], stoneDark);
  b.box([0, 0.7, 0], [3.2, 1.4, 3.0], stone);
  wallStones(b, (x, y, z) => [x, y, 1.5 + z], 3.2, 1.35, 0);
  wallStones(b, (x, y, z) => [1.6 + z, y, -x], 3.0, 1.35, Math.PI / 2);
  b.box([0, 2.05, 0], [3.5, 1.3, 3.3], plaster);
  for (const x of [-1.75, -0.9, 0, 0.9, 1.75]) b.box([x, 2.05, 1.66], [0.12, 1.32, 0.08], timber);
  for (const y of [1.45, 2.66]) b.box([0, y, 1.67], [3.56, 0.13, 0.1], timber);
  for (const x of [-1.32, 1.32]) b.box([x, 2.05, 1.68], [0.07, 1.25, 0.04], timber, [0, 0, x > 0 ? -0.6 : 0.6]);
  for (const z of [-1.0, 0, 1.0]) b.box([1.76, 2.05, z], [0.08, 1.32, 0.12], timber);
  b.box([1.77, 2.66, 0], [0.1, 0.13, 3.36], timber);
  gableRoof(b, [0, 2.7, 0], 4.15, 3.95, 1.9, color, 7, 0);
  for (const z of [1.66, -1.66]) b.prism([0, 2.7, z], 1.72, 1.58, 0.12, plaster);
  b.box([0, 3.35, 1.73], [0.1, 1.25, 0.06], timber);
  b.box([0, 3.02, 1.73], [2.4, 0.1, 0.06], timber);
  for (const s of [-1, 1]) b.box([s * 0.62, 3.25, 1.73], [0.07, 0.9, 0.05], timber, [0, 0, s * 0.95]);
  addWindow(b, g, [0, 3.65, 1.72], 0, 0.38, 0.38, { round: true });
  // Gear emblem.
  b.torus([0, 3.65, 1.79], 0.3, 0.05, "#c9a24a", Math.PI * 2, undefined, [5, 18]);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    b.box([Math.sin(a) * 0.36, 3.65 + Math.cos(a) * 0.36, 1.79], [0.09, 0.09, 0.05], "#c9a24a", [0, 0, -a]);
  }
  // Chimney.
  b.box([1.1, 3.5, -0.75], [0.55, 2.4, 0.55], stone);
  for (let y = 2.5; y < 4.6; y += 0.35) b.box([1.1, y, -0.75], [0.6, 0.06, 0.6], shade(stone, -0.08));
  b.box([1.1, 4.75, -0.75], [0.7, 0.12, 0.7], stoneDark);
  smoke.push([1.1, 4.9, -0.75]);
  // Porch.
  gableRoof(b, [0, 1.7, 2.0], 2.3, 1.0, 0.5, shade(color, -0.04), 3, 0);
  for (const s of [-1, 1]) {
    b.box([s * 1.02, 0.85, 2.38], [0.11, 1.7, 0.11], timber);
    b.box([s * 0.84, 1.52, 2.38], [0.07, 0.42, 0.06], timber, [0, 0, s * 0.75]);
  }
  b.cyl([0.62, 1.55, 2.3], 0.01, 0.01, 0.22, iron, 4);
  g.box([0.62, 1.37, 2.3], [0.13, 0.18, 0.13], "#ffd27a");
  halos.push({ at: [0.62, 1.37, 2.3], color: "#ffbf6a", size: 1.0 });
  for (const x of [-1.12, 1.12]) addWindow(b, g, [x, 0.85, 1.6], 0, 0.42, 0.52, { flowers: true });
  for (const x of [-1.32, 1.32]) addWindow(b, g, [x, 2.05, 1.66], 0, 0.4, 0.5, {});
  for (const z of [-0.5, 0.5]) addWindow(b, g, [1.76, 2.05, z], Math.PI / 2, 0.36, 0.48, {});
  addWindow(b, g, [1.6, 0.85, 0.4], Math.PI / 2, 0.42, 0.48, { shutter: shade(color, -0.1) });
  // Log pile.
  for (let r = 0; r < 3; r++)
    for (let k = 0; k < 3 - r; k++)
      b.cyl([-2.0, 0.17 + r * 0.29, 0.1 + (k - (2 - r) / 2) * 0.32], 0.15, 0.15, 0.9, k % 2 ? "#a76b3f" : "#8f5a33", 10, [0, 0, Math.PI / 2]);
  return { top: 4.9 };
}

/* 4 · LiveOps — octagonal market hall with striped awning and stalls */
function market({ b, g, color, halos }: Parts) {
  const o = Math.PI / 8;
  b.cyl([0, -0.05, 0], 1.98, 2.02, 0.4, stoneDark, 8, [0, o, 0]);
  b.cyl([0, 0.8, 0], 1.8, 1.8, 1.6, "#fff0d0", 8, [0, o, 0]);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    b.box([Math.sin(a) * 1.8, 0.8, Math.cos(a) * 1.8], [0.14, 1.62, 0.14], timber, [0, a, 0]);
  }
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2 + Math.PI / 16;
    b.box([Math.sin(a) * 2.0, 1.66, Math.cos(a) * 2.0], [0.78, 0.05, 0.62], k % 2 ? color : "#fff6e0", [0.42, a, 0]);
    if (!inDoor(Math.sin(a) * 2.27, 1.0, Math.cos(a) * 2.27))
      b.ball([Math.sin(a) * 2.27, 1.52, Math.cos(a) * 2.27], [0.22, 0.12, 0.08], k % 2 ? color : "#fff6e0", [0, a, 0], [8, 5]);
  }
  b.cyl([0, 2.25, 0], 1.32, 1.42, 1.1, pale(color, 0.7), 8, [0, o, 0]);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    b.box([Math.sin(a) * 1.4, 2.25, Math.cos(a) * 1.4], [0.1, 1.12, 0.1], timber, [0, a, 0]);
  }
  for (const a of [0, Math.PI / 2, -Math.PI / 2])
    addWindow(b, g, [Math.sin(a) * 1.32, 2.25, Math.cos(a) * 1.32], a, 0.34, 0.42, {});
  coneRoof(b, [0, 2.78, 0], 1.72, 1.5, color, 6, 8, o, true);
  b.cyl([0, 4.65, 0], 0.03, 0.03, 0.9, iron, 6);
  b.box([0.28, 4.88, 0], [0.5, 0.3, 0.02], "#ff5350");
  b.ball([0, 5.12, 0], [0.07, 0.07, 0.07], gold);
  for (const a of [-Math.PI / 4, Math.PI / 4])
    addWindow(b, g, [Math.sin(a) * 1.66, 0.95, Math.cos(a) * 1.66], a, 0.46, 0.5, { flowers: true, shutter: shade(color, -0.1) });
  // Stalls with fruit crates and little canopies.
  for (const side of [-1, 1]) {
    const P = frameAt([side * 1.98, 0, -0.95], side * 0.5);
    b.box(P(0, 0.62, 0), [0.95, 0.07, 0.55], woodLight, [0, side * 0.5, 0]);
    for (const dx of [-0.42, 0.42]) for (const dz of [-0.22, 0.22]) b.box(P(dx, 0.3, dz), [0.06, 0.6, 0.06], wood, [0, side * 0.5, 0]);
    for (let k = 0; k < 3; k++) {
      const fruit = ["#ff5d4a", "#ffd23f", "#7dd35a"][k];
      b.box(P(-0.3 + k * 0.3, 0.74, 0), [0.26, 0.14, 0.4], wood, [0, side * 0.5, 0]);
      for (let m = 0; m < 4; m++) b.ball(P(-0.36 + k * 0.3 + (m % 2) * 0.12, 0.84, -0.08 + Math.floor(m / 2) * 0.16), [0.065, 0.065, 0.065], fruit, undefined, [6, 5]);
    }
    for (const dx of [-0.45, 0.45]) b.box(P(dx, 0.95, -0.28), [0.05, 1.1, 0.05], wood, [0, side * 0.5, 0]);
    for (let k = 0; k < 4; k++)
      b.box(P(-0.36 + k * 0.24, 1.45, 0), [0.24, 0.04, 0.8], k % 2 ? color : "#fff6e0", [0.3, side * 0.5, 0]);
  }
  // Bunting of lights from the awning to a pole.
  const pole: V3 = [2.25, 0, 1.25];
  b.cyl([pole[0], 1.0, pole[2]], 0.04, 0.05, 2.0, wood, 6);
  for (let k = 0; k <= 7; k++) {
    const t = k / 7;
    const x = 1.2 + (pole[0] - 1.2) * t,
      z = 1.3 + (pole[2] - 1.3) * t;
    const y = 1.95 - Math.sin(Math.PI * t) * 0.25;
    g.ball([x, y, z], [0.05, 0.05, 0.05], ["#ffd27a", "#ff8ab0", "#8fe3ff"][k % 3], undefined, [6, 4]);
    if (k % 2 === 0) halos.push({ at: [x, y, z], color: "#ffcf8a", size: 0.45 });
  }
  return { top: 5.2 };
}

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
function ship({ b, g, color, halos }: Parts) {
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

type Spec = { w: number; h: number; arch: boolean; tint: string };
const doorSpecs: (Spec | null)[] = [
  { w: 0.78, h: 1.15, arch: true, tint: timber },
  { w: 0.8, h: 1.2, arch: false, tint: timber },
  { w: 0.82, h: 1.22, arch: true, tint: stoneDark },
  { w: 0.8, h: 1.2, arch: false, tint: timber },
  { w: 0.8, h: 1.2, arch: false, tint: timber },
  null,
];
const designs = [windmill, clockTower, observatory, lodge, market, ship];
export const houses: House[] = sites.map((site, i) => {
  const parts: Parts = {
    b: new Builder(),
    g: new Builder(),
    color: site.color,
    spins: [],
    smoke: [],
    halos: [],
  };
  const spec = doorSpecs[i];
  const frameZ = DOOR_Z[i] - 0.02;
  Object.assign(zone, { z: frameZ, w: spec?.w ?? 0, h: spec?.h ?? 0, on: !!spec });
  const { top } = designs[i](parts);
  zone.on = false;
  const doorGlow = new Builder();
  if (spec) doorFrame(parts.b, doorGlow, frameZ, spec.w, spec.h, SILL, spec.tint, spec.arch);
  let sail: BufferGeometry | null = null;
  if (!spec) {
    const pos: number[] = [],
      col: number[] = [];
    sailCloth(pos, col, [0.24, 4.15, 0], [0.24, 1.16, 0], [-1.8, 1.16, 0], -0.32, site.color, 12);
    sailCloth(pos, col, [0.38, 3.75, 0], [2.9, 0.98, 0], [0.82, 1.05, 0], -0.22, site.color, 9);
    sail = new BufferGeometry();
    sail.setAttribute("position", new Float32BufferAttribute(pos, 3));
    sail.setAttribute("color", new Float32BufferAttribute(col, 3));
    sail.computeVertexNormals();
  }
  return {
    solid: parts.b.finish()!,
    glow: parts.g.finish()!,
    door: spec ? doorLeaf(spec.w, spec.h, i === 2 ? "#5b3d6e" : "#7a4426") : null,
    doorGlow: doorGlow.finish(),
    sail,
    doorW: spec?.w ?? 1,
    doorH: spec?.h ?? 1.3,
    doorZ: DOOR_Z[i],
    sill: spec ? SILL : 0.35,
    ship: !spec,
    top,
    spins: parts.spins,
    smoke: parts.smoke,
    halos: parts.halos,
  };
});
// Local house coordinates to world space.
export function houseToWorld(i: number, local: V3): V3 {
  const s = sites[i];
  const c = Math.cos(s.yaw),
    n = Math.sin(s.yaw);
  return [s.x + local[0] * c + local[2] * n, s.base + local[1], s.z - local[0] * n + local[2] * c];
}
