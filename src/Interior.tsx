import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import {
  AdditiveBlending,
  BackSide,
  DirectionalLight,
  DoubleSide,
  Euler,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PointLight,
  Quaternion,
  SpotLight,
  Vector3,
} from "three";
import { Builder, doorLeaf, palette, random, shade, type V3 } from "./geo";
import { Halos, LightBurst, Motes, type Glow, shareUniforms } from "./fx";
import Slime, { type Activity } from "./Slime";
import { sound } from "./audio";
import { Bookcase, EmailTag, Gallery, PerchedGull } from "./Exhibits";
import { read, studiesFor } from "./roomView";
import { buildGull } from "./Scenery";
import { profile } from "./content";

export const ROOM = { w: 10, d: 7.5, h: 4.1, back: -4, front: 3.5 };
// The way out: a plank door set into the back wall.
export const EXIT = { x: 3.35, w: 1.1, h: 2.0 };
const CAULDRON = { x: 3.05, z: 1.15 };

const shaftVertex = `
 varying vec2 vUv;
 void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const shaftFragment = `
 varying vec2 vUv;
 uniform float time;
 void main(){
   float a = (1. - vUv.y) * smoothstep(0., .25, vUv.x) * smoothstep(1., .75, vUv.x);
   a *= .5 + .5 * sin(vUv.y * 18. + time * .6) * .25 + .25;
   gl_FragColor = vec4(vec3(.62, .74, 1.), a * .22);
   #include <colorspace_fragment>
 }`;

function buildRoom(index: number, accent: string) {
  const b = new Builder();
  const g = new Builder();
  const glows: Glow[] = [];
  const rand = random(100 + index);
  const { w, back, front, h } = ROOM;
  const woodA = "#7a4a2c",
    woodB = "#6a3f25",
    woodC = "#8b5a35",
    dark = "#3e2416",
    beam = "#4a2b19";
  // Floor planks with staggered seams.
  for (let z = back + 0.16, row = 0; z < front + 1.2; z += 0.32, row++) {
    let x = -w / 2;
    while (x < w / 2) {
      const len = Math.min(w / 2 - x, 1.4 + rand() * 1.8);
      b.box([x + len / 2, -0.04, z], [len - 0.02, 0.08, 0.3], shade([woodA, woodB, woodC][(row + Math.floor(x)) % 3], (rand() - 0.5) * 0.05));
      x += len;
    }
  }
  b.box([0, 0.02, front + 1.25], [w, 0.12, 0.2], dark);
  // Walls: vertical boards with a darker wainscot.
  for (let x = -w / 2 + 0.17; x < w / 2; x += 0.34)
    b.box([x, h / 2, back - 0.05], [0.33, h, 0.1], shade(woodC, (rand() - 0.5) * 0.08 + 0.02));
  for (const side of [-1, 1])
    for (let z = back + 0.17; z < front + 1.3; z += 0.34)
      b.box([side * (w / 2 + 0.05), h / 2, z], [0.1, h, 0.33], shade(woodC, (rand() - 0.5) * 0.08 - 0.02));
  b.box([0, 0.55, back + 0.02], [w, 1.1, 0.08], woodB);
  b.box([0, 1.12, back + 0.06], [w, 0.1, 0.12], beam);
  for (const side of [-1, 1]) {
    b.box([side * (w / 2 - 0.02), 0.55, 0], [0.08, 1.1, 9], woodB);
    b.box([side * (w / 2 - 0.06), 1.12, 0], [0.12, 0.1, 9], beam);
  }
  // Timber frame: posts, top beams, ceiling joists.
  for (const x of [-w / 2 + 0.15, -2.6, 2.6, w / 2 - 0.15]) b.box([x, h / 2, back + 0.1], [0.3, h, 0.25], beam);
  for (const side of [-1, 1])
    for (const z of [back + 0.15, -0.6, 2.6]) b.box([side * (w / 2 - 0.1), h / 2, z], [0.25, h, 0.3], beam);
  b.box([0, h - 0.4, back + 0.15], [w, 0.32, 0.3], beam);
  for (const side of [-1, 1]) b.box([side * (w / 2 - 0.12), h - 0.4, 0], [0.3, 0.32, 9], beam);
  for (const z of [-3, -1.2, 0.6, 2.4]) b.box([0, h - 0.2, z], [w, 0.34, 0.3], beam);
  for (let x = -w / 2; x < w / 2; x += 0.5) b.box([x + 0.25, h + 0.02, 0], [0.48, 0.06, 9], shade(woodB, (rand() - 0.5) * 0.06));
  for (const x of [-2.6, 2.6])
    for (const s of [-1, 1]) b.box([x + s * 0.45, h - 0.75, back + 0.16], [0.12, 0.9, 0.1], beam, [0, 0, s * 0.8]);

  // Fireplace.
  const fx = -2.3,
    fz = back + 0.55;
  // Solid stone mass first, then slightly proud stones so there are no gaps.
  b.box([fx, (h + 1.2) / 2, fz - 0.05], [2.0, h - 1.2, 0.5], "#7f766c");
  for (const s of [-1, 1]) b.box([fx + s * 0.88, 0.6, fz - 0.05], [0.26, 1.2, 0.5], "#7f766c");
  for (let row = 0; row * 0.3 < h; row++) {
    const y = 0.15 + row * 0.3;
    const offset = row % 2 ? 0.2 : 0;
    for (let x = -1.0 + offset; x < 0.99; x += 0.4) {
      const w2 = Math.min(0.37, 1.0 - x - 0.01);
      if (w2 < 0.12) continue;
      if (y < 1.2 && x + w2 > -0.75 && x < 0.75) continue;
      b.box([fx + x + w2 / 2, y, fz + 0.22], [w2, 0.26, 0.06], shade("#958a7d", (rand() - 0.5) * 0.16));
    }
  }
  b.box([fx, 0.6, fz - 0.1], [1.5, 1.2, 0.5], "#1b1210");
  b.box([fx, 1.42, fz + 0.4], [2.3, 0.16, 0.42], beam);
  b.box([fx, 0.06, fz + 0.65], [2.2, 0.12, 0.8], "#7d746a");
  for (const [dx, rot] of [[-0.2, 0.3], [0.2, -0.3], [0, 0]] as [number, number][])
    b.cyl([fx + dx, 0.2, fz], 0.09, 0.09, 0.8, "#5a3520", 8, [Math.PI / 2, rot, 0]);
  g.ball([fx, 0.18, fz], [0.45, 0.08, 0.2], "#ff6a1f");
  glows.push({ at: [fx, 0.55, fz + 0.1], color: "#ff7a2a", size: 2.6, flicker: 0.35 });
  // Mantel decor: candles, potions, a crystal.
  for (const dx of [-0.85, 0.85]) {
    b.cyl([fx + dx, 1.62, fz + 0.4], 0.05, 0.05, 0.24, "#f2e6c8", 8);
    g.ball([fx + dx, 1.8, fz + 0.4], [0.035, 0.07, 0.035], "#ffd27a");
    glows.push({ at: [fx + dx, 1.8, fz + 0.4], color: "#ffb35c", size: 0.7, flicker: 0.3 });
  }
  g.push(new IcosahedronGeometry(0.14, 0).scale(0.8, 1.4, 0.8), [fx + 0.3, 1.66, fz + 0.4], accent);
  glows.push({ at: [fx + 0.3, 1.66, fz + 0.4], color: accent, size: 0.9, flicker: 0.05 });
  b.cyl([fx - 0.35, 1.62, fz + 0.4], 0.07, 0.09, 0.22, "#5b3d6e", 8);

  // Bookshelf on the right wall (the studio hangs its gameplay studies there instead).
  const sx = w / 2 - 0.35;
  if (index !== 0) for (const z of [-3.6, -0.7]) b.box([sx, 1.5, z], [0.5, 3, 0.1], beam);
  if (index !== 0) b.box([sx + 0.2, 1.5, -2.15], [0.1, 3, 3], woodB);
  for (let k = 0; k < 5 && index !== 0; k++) {
    const y = 0.1 + k * 0.72;
    b.box([sx, y, -2.15], [0.52, 0.06, 3], beam);
    if (k === 4) continue;
    let z = -3.5;
    while (z < -0.85) {
      const t = 0.07 + rand() * 0.07,
        bh = 0.42 + rand() * 0.2;
      if (k === 2 && z > -1.9 && z < -1.2) {
        const tint = ["#7dffb0", "#ff7ad9", "#7ad7ff"][Math.floor(rand() * 3)];
        g.cyl([sx - 0.05, y + 0.15, z + 0.06], 0.06, 0.07, 0.22, tint, 8);
        b.cyl([sx - 0.05, y + 0.3, z + 0.06], 0.025, 0.025, 0.08, "#c9a46a", 6);
        glows.push({ at: [sx - 0.05, y + 0.15, z + 0.06], color: tint, size: 0.45, flicker: 0.05 });
        z += 0.17;
        continue;
      }
      const lean = rand() < 0.1 ? 0.25 : 0;
      b.box([sx - 0.02, y + bh / 2 + 0.03, z + t / 2], [0.4, bh, t - 0.01], shade(["#8e2f2f", "#2f5d3a", "#2d4778", "#7a5a2a", "#5b2d5e", "#a67b38"][Math.floor(rand() * 6)], (rand() - 0.5) * 0.1), [lean, 0, 0]);
      z += t + (lean ? 0.06 : 0);
    }
  }
  // Banner in the house colour; the middle of the back wall holds the exhibits.
  for (const x of [-4.0]) {
    b.box([x, 2.6, back + 0.12], [0.62, 1.4, 0.03], shade(accent, -0.08));
    b.prism([x, 1.65, back + 0.12], 0.31, -0.3, 0.03, shade(accent, -0.08));
  }
  // Moonlit window on the left wall.
  const wz = -2.0;
  g.box([-w / 2 + 0.02, 2.1, wz], [0.04, 1.3, 0.9], "#8fb0ff");
  g.dome([-w / 2 + 0.02, 2.75, wz], [0.04, 0.45, 0.45], "#8fb0ff", 12);
  b.box([-w / 2 + 0.06, 2.1, wz], [0.06, 1.3, 0.05], beam);
  b.box([-w / 2 + 0.06, 2.2, wz], [0.06, 0.05, 0.9], beam);
  b.box([-w / 2 + 0.1, 1.42, wz], [0.2, 0.08, 1.1], beam);
  b.torus([-w / 2 + 0.06, 2.75, wz], 0.47, 0.06, beam, Math.PI, [0, Math.PI / 2, 0], [5, 12]);
  for (const s of [-1, 1]) b.box([-w / 2 + 0.06, 2.1, wz + s * 0.5], [0.08, 1.4, 0.08], beam);
  glows.push({ at: [-w / 2 + 0.1, 2.3, wz], color: "#7f9cff", size: 2.2, flicker: 0 });

  // Rug with a glowing rune circle under the table.
  b.cyl([0, 0.012, -0.5], 2.1, 2.1, 0.02, shade(accent, -0.25), 40);
  b.cyl([0, 0.016, -0.5], 1.85, 1.85, 0.02, "#5a2a3c", 40);
  b.cyl([0, 0.02, -0.5], 1.2, 1.2, 0.02, shade(accent, -0.32), 40);
  g.torus([0, 0.035, -0.5], 1.55, 0.025, "#9ff3ff", Math.PI * 2, [Math.PI / 2, 0, 0], [4, 64]);
  g.torus([0, 0.035, -0.5], 1.3, 0.015, "#9ff3ff", Math.PI * 2, [Math.PI / 2, 0, 0], [4, 64]);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    g.box([Math.sin(a) * 1.43, 0.035, -0.5 + Math.cos(a) * 1.43], [0.1, 0.01, 0.04 + (k % 3) * 0.04], "#9ff3ff", [0, a + (k % 2) * 0.6, 0]);
  }
  // Round table with stools.
  b.cyl([0, 0.86, -0.5], 1.05, 1.05, 0.1, woodC, 28);
  b.torus([0, 0.86, -0.5], 1.05, 0.05, beam, Math.PI * 2, [Math.PI / 2, 0, 0], [5, 32]);
  b.cyl([0, 0.42, -0.5], 0.12, 0.2, 0.8, beam, 10);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    b.box([Math.sin(a) * 0.4, 0.05, -0.5 + Math.cos(a) * 0.4], [0.12, 0.1, 0.8], beam, [0, a, 0]);
  }
  for (const a of [Math.PI * 0.75, -Math.PI * 0.75, Math.PI * 0.05]) {
    const x = Math.sin(a) * 1.55,
      z = -0.5 + Math.cos(a) * 1.55;
    b.cyl([x, 0.48, z], 0.32, 0.3, 0.08, woodA, 14);
    for (let k = 0; k < 3; k++) {
      const la = (k / 3) * Math.PI * 2;
      b.cyl([x + Math.sin(la) * 0.2, 0.22, z + Math.cos(la) * 0.2], 0.03, 0.04, 0.46, beam, 6, [Math.sin(la) * 0.12, 0, -Math.cos(la) * 0.12]);
    }
  }
  // Candles on the table.
  for (const [dx, dz, hh] of [[-0.7, -0.1, 0.3], [-0.55, 0.25, 0.2], [0.75, 0.05, 0.25]]) {
    b.cyl([dx, 0.92 + hh / 2, -0.5 + dz], 0.045, 0.05, hh, "#f2e6c8", 8);
    g.ball([dx, 0.98 + hh, -0.5 + dz], [0.03, 0.06, 0.03], "#ffd27a");
    glows.push({ at: [dx, 0.98 + hh, -0.5 + dz], color: "#ffb35c", size: 0.6, flicker: 0.3 });
  }
  // Chandelier.
  b.torus([0, 3.0, -0.5], 0.8, 0.06, beam, Math.PI * 2, [Math.PI / 2, 0, 0], [6, 28]);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    b.cyl([Math.sin(a) * 0.4, 3.45, -0.5 + Math.cos(a) * 0.4], 0.012, 0.012, 1.0, palette.iron, 4, [Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4]);
  }
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const x = Math.sin(a) * 0.8,
      z = -0.5 + Math.cos(a) * 0.8;
    b.cyl([x, 3.12, z], 0.04, 0.04, 0.18, "#f2e6c8", 6);
    g.ball([x, 3.27, z], [0.028, 0.06, 0.028], "#ffd27a");
    glows.push({ at: [x, 3.27, z], color: "#ffb35c", size: 0.6, flicker: 0.3 });
  }
  // Cauldron.
  const cx = CAULDRON.x,
    cz = CAULDRON.z;
  b.lathe([cx, 0.12, cz], [[0.01, 0], [0.45, 0.06], [0.58, 0.3], [0.55, 0.62], [0.48, 0.68], [0.5, 0.72], [0.44, 0.72]], "#2c2a33", 20);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    b.cyl([cx + Math.sin(a) * 0.38, 0.08, cz + Math.cos(a) * 0.38], 0.05, 0.04, 0.2, "#2c2a33", 6);
  }
  g.cyl([cx, 0.74, cz], 0.44, 0.44, 0.03, "#64ff9a", 20);
  glows.push({ at: [cx, 0.95, cz], color: "#58ff8f", size: 2.0, flicker: 0.12 });
  // Crates, barrels and sacks in the front-right corner.
  for (const [x, z, s] of [[4.2, 1.6, 0.55], [3.6, 2.1, 0.45], [4.3, 2.4, 0.4]]) {
    b.box([x, s / 2, z], [s, s, s], palette.woodLight, [0, rand(), 0]);
    b.box([x, s / 2, z], [s + 0.03, 0.06, s + 0.03], palette.wood, [0, rand(), 0]);
  }
  b.box([4.2, 0.55 + 0.2, 1.6], [0.4, 0.4, 0.4], palette.woodLight, [0, 0.3, 0]);
  b.cyl([4.3, 0.38, 0.35], 0.3, 0.27, 0.76, palette.wood, 12);
  for (const y of [0.1, 0.66]) b.torus([4.3, y, 0.35], 0.3, 0.025, palette.iron, Math.PI * 2, [Math.PI / 2, 0, 0], [4, 14]);
  b.ball([2.9, 0.25, 2.6], [0.32, 0.28, 0.28], "#cdb48a");
  // Dried herbs from the beams.
  for (let k = 0; k < 5; k++) {
    const x = -3.4 + k * 0.45;
    b.cyl([x, 3.55, 0.6], 0.008, 0.008, 0.4, "#a08560", 4);
    b.cone([x, 3.25, 0.6], 0.09, 0.32, ["#6f8f3a", "#8a6a3a", "#5d7f45"][k % 3], 6, [Math.PI, 0, 0]);
  }
  return { solid: b.finish()!, glow: g.finish()!, glows };
}

function Centerpiece({ index, accent }: { index: number; accent: string }) {
  const spin = useRef<Group>(null!);
  const pulse = useRef<Mesh>(null!);
  useFrame((_, dt) => {
    if (spin.current) spin.current.rotation.y += dt * 0.6;
    if (pulse.current) pulse.current.scale.setScalar(1 + Math.sin(performance.now() / 400) * 0.04);
  });
  const geometry = useMemo(() => {
    const b = new Builder();
    const g = new Builder();
    const top = 0.91;
    if (index === 0) {
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++)
          b.box([-0.36 + i * 0.24, top + 0.03, -0.86 + j * 0.24], [0.24, 0.05, 0.24], (i + j) % 2 ? "#f3e2c0" : "#4a2b19");
      for (const [i, j, c] of [[0, 0, "#e9483a"], [1, 2, "#3a7be9"], [3, 1, "#e9483a"], [2, 3, "#3a7be9"]] as [number, number, string][]) {
        b.cyl([-0.36 + i * 0.24, top + 0.12, -0.86 + j * 0.24], 0.04, 0.07, 0.14, c, 10);
        b.ball([-0.36 + i * 0.24, top + 0.21, -0.86 + j * 0.24], [0.05, 0.05, 0.05], c);
      }
      b.push(new IcosahedronGeometry(0.11, 0), [0.6, top + 0.1, -0.2], "#e94b5a", [0.3, 0.5, 0]);
      g.box([0.45, top + 0.06, 0.1], [0.3, 0.05, 0.18], accent);
    } else if (index === 1) {
      b.cyl([0, top + 0.03, -0.5], 0.2, 0.2, 0.04, palette.wood, 12);
      b.cyl([0, top + 0.67, -0.5], 0.2, 0.2, 0.04, palette.wood, 12);
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        b.cyl([Math.sin(a) * 0.17, top + 0.35, -0.5 + Math.cos(a) * 0.17], 0.015, 0.015, 0.64, palette.wood, 6);
      }
      g.cone([0, top + 0.2, -0.5], 0.14, 0.3, "#ffd27a", 14);
      b.cone([0, top + 0.5, -0.5], 0.14, 0.3, "#cfe9ff", 14, [Math.PI, 0, 0]);
    } else if (index === 2) {
      b.cyl([0, top + 0.08, -0.5], 0.14, 0.2, 0.16, palette.gold, 12);
      g.ball([0.55, top + 0.08, -0.1], [0.04, 0.04, 0.04], "#ff7ad9");
      b.cone([-0.55, top + 0.12, -0.2], 0.12, 0.24, "#cfe9ff", 3);
    } else if (index === 3) {
      b.cyl([0, top + 0.1, -0.5], 0.12, 0.18, 0.2, palette.gold, 10);
      b.cyl([0, top + 0.35, -0.5], 0.02, 0.02, 0.4, palette.gold, 6);
    } else if (index === 4) {
      b.box([0.05, top + 0.02, -0.55], [1.1, 0.02, 0.75], "#f1dfb5", [0, 0.2, 0]);
      for (const s of [-1, 1]) b.cyl([0.05 + s * 0.58, top + 0.05, -0.55 + s * 0.11], 0.05, 0.05, 0.8, "#e2cc98", 10, [Math.PI / 2, 0.2, 0]);
      for (const [x, z, c] of [[-0.2, -0.6, "#e9483a"], [0.25, -0.4, "#3a7be9"], [0.1, -0.75, "#2fae6a"]] as [number, number, string][]) {
        b.cyl([x, top + 0.12, z], 0.008, 0.008, 0.2, palette.iron, 4);
        b.box([x + 0.05, top + 0.19, z], [0.1, 0.06, 0.01], c);
      }
      b.lathe([0.7, top, 0.0], [[0.01, 0.0], [0.12, 0.0], [0.1, 0.12], [0.03, 0.2], [0.01, 0.22]], palette.gold, 14);
    } else {
      for (let k = 0; k < 4; k++) b.box([-0.25 + k * 0.03, top + 0.02 + k * 0.012, -0.5 + k * 0.02], [0.5, 0.01, 0.34], "#fbf4e6", [0, 0.2 * k, 0]);
      b.box([0.35, top + 0.025, -0.35], [0.45, 0.02, 0.3], "#f3e3c6", [0, -0.3, 0]);
      b.cyl([0.35, top + 0.04, -0.35], 0.05, 0.05, 0.02, "#c0262f", 12);
      b.cyl([-0.55, top + 0.07, -0.1], 0.08, 0.1, 0.14, "#1d1d2b", 12);
      b.cone([-0.5, top + 0.32, -0.12], 0.04, 0.45, "#f7f2ea", 6, [0, 0, -0.35]);
    }
    return { solid: b.finish(), glow: g.finish() };
  }, [index, accent]);
  return (
    <group>
      {geometry.solid && (
        <mesh geometry={geometry.solid} castShadow receiveShadow>
          <meshStandardMaterial vertexColors roughness={0.7} />
        </mesh>
      )}
      {geometry.glow && (
        <mesh geometry={geometry.glow}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </mesh>
      )}
      {index === 1 && (
        <group ref={spin} position={[0.6, 1.05, -0.2]} rotation={[Math.PI / 2, 0, 0]}>
          {[0, 1].map((k) => (
            <mesh key={k} position={[k * 0.27, 0, 0]} rotation={[0, 0, k * 0.4]}>
              <torusGeometry args={[0.12, 0.035, 6, 16]} />
              <meshStandardMaterial color="#c9a24a" metalness={0.6} roughness={0.35} />
            </mesh>
          ))}
        </group>
      )}
      {index === 2 && (
        <mesh ref={pulse} position={[0, 1.27, -0.5]}>
          <sphereGeometry args={[0.24, 32, 20]} />
          <meshStandardMaterial color="#d7b5ff" emissive="#9b5cff" emissiveIntensity={1.4} roughness={0.05} transparent opacity={0.88} />
        </mesh>
      )}
      {index === 3 && (
        <group ref={spin} position={[0, 1.27, -0.5]}>
          <mesh>
            <sphereGeometry args={[0.1, 16, 12]} />
            <meshBasicMaterial color="#ffd27a" toneMapped={false} />
          </mesh>
          {[0.22, 0.34, 0.46].map((r, k) => (
            <group key={k} rotation={[0.3 * k, k * 2, 0.15 * k]}>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[r, 0.006, 4, 48]} />
                <meshStandardMaterial color="#c9a24a" metalness={0.7} roughness={0.3} />
              </mesh>
              <mesh position={[r, 0, 0]}>
                <sphereGeometry args={[0.035 + k * 0.012, 10, 8]} />
                <meshStandardMaterial color={["#7ad7ff", "#ff8a5c", "#9cf27a"][k]} />
              </mesh>
            </group>
          ))}
        </group>
      )}
    </group>
  );
}

/* ------------------------------ Exit door ----------------------------- *
 * A real door in a wall. Light leaks round its edges; hovering eases it
 * ajar, clicking swings it wide in a burst of light and then leaves.
 * ---------------------------------------------------------------------- */
function ExitDoor({
  at,
  w,
  h,
  stone,
  hover,
  setHover,
  onExit,
}: {
  at: V3;
  w: number;
  h: number;
  stone: boolean;
  hover: boolean;
  setHover: (value: boolean) => void;
  onExit: () => void;
}) {
  const leaf = useRef<Group>(null!);
  const opening = useRef(0);
  const light = useRef<PointLight>(null!);
  const leak = useRef<MeshBasicMaterial>(null!);
  const parts = useMemo(() => {
    const b = new Builder();
    const g = new Builder();
    const rand = random(5);
    if (stone) {
      for (const side of [-1, 1])
        for (let y = 0.17, k = 0; y < h + 0.1; y += 0.34, k++)
          b.box([side * (w / 2 + 0.2 + (k % 2) * 0.03), y, 0.12], [0.34 + (k % 2) * 0.08, 0.32, 0.3], shade("#9a9086", (rand() - 0.5) * 0.14));
      b.box([0, h + 0.16, 0.14], [w + 0.9, 0.34, 0.32], shade("#8e857b", -0.02));
      b.box([0, h + 0.2, 0.31], [0.26, 0.4, 0.06], "#b0a597");
    } else {
      for (const side of [-1, 1]) b.box([side * (w / 2 + 0.1), h / 2, 0.08], [0.18, h, 0.18], "#4a2b19");
      b.box([0, h + 0.1, 0.09], [w + 0.5, 0.2, 0.2], "#4a2b19");
      b.box([0, h + 0.24, 0.12], [w + 0.62, 0.07, 0.24], "#6a3f25");
    }
    b.box([0, 0.03, 0.3], [w + 0.5, 0.06, 0.5], "#7d746a");
    // Light leaking round the closed door.
    for (const side of [-1, 1]) g.box([side * (w / 2 - 0.01), h / 2, 0.012], [0.035, h, 0.01], "#ffd59a");
    g.box([0, h - 0.01, 0.012], [w, 0.035, 0.01], "#ffd59a");
    g.box([0, 0.03, 0.03], [w, 0.03, 0.06], "#ffd59a");
    // Iron sconce with a lantern beside the door.
    const sx = -(w / 2 + 0.72);
    b.box([sx, 1.75, 0.08], [0.06, 0.32, 0.08], palette.iron);
    b.box([sx, 1.9, 0.2], [0.04, 0.04, 0.26], palette.iron);
    b.box([sx, 1.62, 0.3], [0.2, 0.04, 0.2], palette.iron);
    b.cone([sx, 1.94, 0.3], 0.16, 0.14, palette.iron, 4, [0, Math.PI / 4, 0]);
    g.box([sx, 1.76, 0.3], [0.13, 0.22, 0.13], "#ffd27a");
    // Leaf extras: a small barred window.
    const lb = new Builder();
    const lg = new Builder();
    for (let k = 0; k < 3; k++) lb.box([w / 2 - 0.08 + k * 0.08, h * 0.74, 0.045], [0.025, 0.3, 0.025], palette.iron);
    lb.box([w / 2, h * 0.74 + 0.17, 0.04], [0.34, 0.05, 0.04], palette.iron);
    lb.box([w / 2, h * 0.74 - 0.17, 0.04], [0.34, 0.05, 0.04], palette.iron);
    lg.box([w / 2, h * 0.74, 0.032], [0.28, 0.3, 0.01], "#ffd59a");
    return {
      frame: b.finish()!,
      glow: g.finish()!,
      leaf: doorLeaf(w, h, "#6e3c22"),
      bars: lb.finish()!,
      window: lg.finish()!,
      sconce: [at[0] + sx, at[1] + 1.76, at[2] + 0.3] as V3,
    };
  }, [w, h, stone, at]);
  useFrame(({ clock }, dt) => {
    const target = opening.current > 0 ? 1.4 : hover ? 0.2 : 0;
    const l = leaf.current;
    l.rotation.y += (-target - l.rotation.y) * (1 - Math.exp(-(opening.current > 0 ? 6 : 9) * dt));
    const ajar = Math.min(1, -l.rotation.y / 1.2);
    const t = clock.elapsedTime;
    leak.current.color.setScalar(1.1 + ajar * 2.4 + (hover ? 0.6 : 0) + Math.sin(t * 2.3) * 0.12);
    light.current.intensity = 2.5 + ajar * 14 + (hover ? 2 : 0);
  });
  const enter = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHover(true);
  };
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (opening.current) return;
    opening.current = 1;
    sound.doorOpen();
    window.setTimeout(onExit, 520);
  };
  return (
    <group position={at}>
      <mesh geometry={parts.frame} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.85} />
      </mesh>
      <mesh geometry={parts.glow}>
        <meshBasicMaterial ref={leak} vertexColors toneMapped={false} />
      </mesh>
      {/* Daylight behind the door. */}
      <mesh position={[0, h / 2, 0.005]} onPointerOver={enter} onPointerOut={() => setHover(false)} onClick={click}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial color={[2.2, 1.9, 1.4]} toneMapped={false} />
      </mesh>
      <group ref={leaf} position={[-w / 2, 0, 0.05]}>
        <mesh geometry={parts.leaf} castShadow onPointerOver={enter} onPointerOut={() => setHover(false)} onClick={click}>
          <meshStandardMaterial vertexColors roughness={0.7} emissive="#ffb45a" emissiveIntensity={hover ? 0.18 : 0} />
        </mesh>
        <mesh geometry={parts.bars}>
          <meshStandardMaterial vertexColors roughness={0.5} />
        </mesh>
        <mesh geometry={parts.window}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </mesh>
      </group>
      <group position={[0, 0, 0.08]}>
        <LightBurst width={w} height={h} open={() => (opening.current ? 1 : hover ? 0.3 : 0)} color="#ffd08a" />
      </group>
      <pointLight ref={light} position={[0, h * 0.6, 0.9]} color="#ffc27a" distance={6} decay={1.7} />
      <Halos
        glows={[
          { at: [parts.sconce[0] - at[0], parts.sconce[1] - at[1], parts.sconce[2] - at[2]], color: "#ffb35c", size: 1.3, flicker: 0.25 },
          { at: [0, h * 0.74, 0.2], color: "#ffd08a", size: 1.1, flicker: 0.05 },
        ]}
      />
    </group>
  );
}

/* ------------------------------ The resident --------------------------- */
const still = { current: { speed: 0, jump: false, airborne: 0 } };
const noop = () => {};
function Resident({ activity, at, yaw, rich, accent }: { activity: Activity; at: V3; yaw: number; rich: boolean; accent: string }) {
  return (
    <group position={at} rotation={[0, yaw, 0]}>
      <mesh position={[0, 0.06, 0]} receiveShadow>
        <cylinderGeometry args={[0.72, 0.78, 0.12, 24]} />
        <meshStandardMaterial color={shade(accent, -0.12)} roughness={0.9} />
      </mesh>
      <group position={[0, 0.1, 0]}>
        <Slime motion={still} onLand={noop} rich={rich} paused={false} activity={activity} xray={false} />
      </group>
      {activity === "read" && <FloatingBook accent={accent} />}
    </group>
  );
}

// An open book hovering in front of the slime, turning its own pages.
function FloatingBook({ accent }: { accent: string }) {
  const book = useRef<Group>(null!);
  const page = useRef<Group>(null!);
  const parts = useMemo(() => {
    const b = new Builder();
    const g = new Builder();
    for (const side of [-1, 1]) {
      b.box([side * 0.2, -0.015, 0], [0.42, 0.02, 0.56], shade(accent, -0.25), [0, 0, side * 0.12]);
      b.box([side * 0.19, 0.012, 0], [0.38, 0.04, 0.52], "#f8f0dc", [0, 0, side * 0.12]);
      for (let k = 0; k < 6; k++) g.box([side * 0.19, 0.036, -0.18 + k * 0.07], [0.26 - (k % 3) * 0.05, 0.005, 0.018], "#7a5cff", [0, 0, side * 0.12]);
    }
    b.cyl([0, -0.01, 0], 0.03, 0.03, 0.56, shade(accent, -0.3), 8, [Math.PI / 2, 0, 0]);
    return { solid: b.finish()!, glow: g.finish()! };
  }, [accent]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    book.current.position.y = 0.42 + Math.sin(t * 1.4) * 0.035;
    book.current.rotation.z = Math.sin(t * 0.9) * 0.04;
    // A page lifts and turns every few seconds.
    const cycle = (t % 4.5) / 4.5;
    const turn = cycle < 0.25 ? cycle / 0.25 : 0;
    page.current.rotation.z = -Math.PI * (turn * turn * (3 - 2 * turn)) + 0.12;
    page.current.visible = cycle < 0.25;
  });
  return (
    <group ref={book} position={[0, 0.42, 0.95]}>
      <group rotation={[0.7, 0, 0]}>
        <mesh geometry={parts.solid} castShadow>
          <meshStandardMaterial vertexColors roughness={0.75} />
        </mesh>
        <mesh geometry={parts.glow}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </mesh>
        <group ref={page}>
          <mesh position={[0.19, 0.04, 0]}>
            <boxGeometry args={[0.38, 0.006, 0.5]} />
            <meshStandardMaterial color="#fffaf0" roughness={0.9} />
          </mesh>
        </group>
        <pointLight position={[0, 0.25, 0]} color="#b69bff" intensity={1.6} distance={2} decay={1.8} />
      </group>
      <Halos glows={[{ at: [0, 0.05, 0], color: "#a68cff", size: 1.1, flicker: 0.08 }]} />
    </group>
  );
}

const BOOKCASE: V3 = [0.35, 0, ROOM.back + 0.06];
const EXHIBIT_DOMAINS = ["gameplay", "optimization", "rendering", "physics", "liveops"];
const ACTIVITIES: Activity[] = ["warm", "read", "read", "warm", "read", "steer"];
const SPOTS: Record<"warm" | "read", { at: V3; yaw: number }> = {
  warm: { at: [-2.45, 0, -2.0], yaw: -0.3 },
  read: { at: [-3.5, 0, 0.55], yaw: 0.8 },
};

export default function Interior(props: {
  index: number;
  accent: string;
  hover: boolean;
  rich: boolean;
  setHover: (value: boolean) => void;
  onExit: () => void;
}) {
  if (props.index === 5) return <Deck {...props} />;
  return <Room {...props} />;
}

function Room({
  index,
  accent,
  hover,
  rich,
  setHover,
  onExit,
}: {
  index: number;
  accent: string;
  hover: boolean;
  rich: boolean;
  setHover: (value: boolean) => void;
  onExit: () => void;
}) {
  const room = useMemo(() => buildRoom(index, accent), [index, accent]);
  const fire = useRef<PointLight>(null!);
  const flames = useRef<Group>(null!);
  const spot = useRef<SpotLight>(null!);
  const bubbles = useRef<Group>(null!);
  const uniforms = useMemo(() => ({ time: { value: 0 } }), []);
  const motes = useMemo(() => {
    const r = random(9 + index);
    return Array.from({ length: 90 }, () => [(r() - 0.5) * 9, 0.3 + r() * 3.4, -3.6 + r() * 6] as [number, number, number]);
  }, [index]);
  useLayoutEffect(() => {
    spot.current.target.position.set(0, 0, -0.5);
    spot.current.target.updateMatrixWorld();
  }, []);
  useFrame((_, dt) => {
    const t = (uniforms.time.value += dt);
    const flicker = 0.75 + 0.15 * Math.sin(t * 11) + 0.1 * Math.sin(t * 23.7 + 1) + 0.08 * Math.sin(t * 5.3);
    fire.current.intensity = 26 * flicker;
    spot.current.intensity = 34 * (0.95 + 0.05 * Math.sin(t * 9.1));
    flames.current.children.forEach((f, i) => {
      f.scale.set(1, 0.8 + 0.35 * Math.sin(t * (9 + i * 3) + i) + 0.15 * Math.sin(t * 17 + i * 2), 1);
      f.rotation.z = Math.sin(t * 6 + i) * 0.12;
    });
    bubbles.current.children.forEach((b, i) => {
      const life = (t * 0.7 + i * 0.37) % 1;
      b.position.set(Math.sin(i * 2.3) * 0.25, 0.76 + life * 0.15, Math.cos(i * 1.9) * 0.25);
      b.scale.setScalar(Math.sin(life * Math.PI) * 1.2);
    });
  });
  const fx = -2.3,
    fz = ROOM.back + 0.55;
  const activity = ACTIVITIES[index];
  const spotAt = SPOTS[activity as "warm" | "read"];
  return (
    <group>
      <ambientLight intensity={0.25} color="#6a5590" />
      <hemisphereLight intensity={0.8} color="#b6a4dc" groundColor="#4a2e1a" />
      <directionalLight position={[-8, 5, -1]} intensity={0.55} color="#9fb8ff" />
      <pointLight ref={fire} position={[fx, 0.9, fz + 0.6]} color="#ff8a3d" distance={11} decay={1.7} />
      <pointLight position={[CAULDRON.x, 1.2, CAULDRON.z]} color="#58ff8f" intensity={4} distance={3.5} decay={1.8} />
      <spotLight
        ref={spot}
        position={[0, 3.1, -0.5]}
        angle={1.05}
        penumbra={0.7}
        color="#ffcf8a"
        distance={9}
        decay={1.6}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
      />
      <mesh geometry={room.solid} receiveShadow castShadow>
        <meshStandardMaterial vertexColors roughness={0.82} />
      </mesh>
      <mesh geometry={room.glow}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
      <Centerpiece index={index} accent={accent} />
      {index === 0 ? (
        <>
          <Bookcase at={BOOKCASE} accent={accent} />
          <Gallery entries={studiesFor("gameplay")} look="frame" at={[ROOM.w / 2 - 0.1, 1.0, -2.2]} yaw={-Math.PI / 2} width={2.6} height={2.2} accent={accent} />
        </>
      ) : (
        <Gallery
          entries={studiesFor(EXHIBIT_DOMAINS[index])}
          look={index === 1 || index === 4 ? "screen" : "frame"}
          at={[0.35, 0.95, ROOM.back + 0.08]}
          width={2.8}
          height={2.3}
          accent={accent}
        />
      )}
      <Resident activity={activity} at={spotAt.at} yaw={spotAt.yaw} rich={rich} accent={accent} />
      <ExitDoor at={[EXIT.x, 0, ROOM.back + 0.13]} w={EXIT.w} h={EXIT.h} stone hover={hover} setHover={setHover} onExit={onExit} />
      <group ref={flames} position={[fx, 0.25, fz]}>
        {[
          [-0.18, "#ff6a1f", 0.17],
          [0.18, "#ff8a2a", 0.15],
          [0, "#ffc94a", 0.13],
          [0.02, "#fff1a8", 0.07],
        ].map(([x, c, r], i) => (
          <mesh key={i} position={[x as number, 0.22, i > 1 ? 0.06 : 0]}>
            <coneGeometry args={[r as number, 0.6 - i * 0.08, 8]} />
            <meshBasicMaterial color={c as string} toneMapped={false} transparent opacity={0.92} />
          </mesh>
        ))}
      </group>
      <group ref={bubbles} position={[CAULDRON.x, 0.12, CAULDRON.z]}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i}>
            <sphereGeometry args={[0.06, 8, 6]} />
            <meshBasicMaterial color="#9dffbf" toneMapped={false} />
          </mesh>
        ))}
      </group>
      <mesh position={[-ROOM.w / 2 + 1.6, 1.15, -2.0]} rotation={[0, Math.PI / 2, 0.72]} renderOrder={6}>
        <planeGeometry args={[1.2, 3.6]} />
        <shaderMaterial
          vertexShader={shaftVertex}
          fragmentShader={shaftFragment}
          uniforms={uniforms} ref={shareUniforms(uniforms)}
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
          side={2}
        />
      </mesh>
      <Halos
        glows={[
          ...room.glows,
          ...(index === 2 ? [{ at: [0, 1.27, -0.5] as V3, color: "#b98cff", size: 1.6, flicker: 0.05 }] : []),
          ...(index === 3 ? [{ at: [0, 1.27, -0.5] as V3, color: "#ffcf6a", size: 1.0, flicker: 0.05 }] : []),
          ...(index === 1 ? [{ at: [0, 1.1, -0.5] as V3, color: "#ffcf6a", size: 0.8, flicker: 0.05 }] : []),
        ]}
      />
      <Motes positions={motes} colors={["#ffd9a0", "#9ff3ff", shade(accent, 0.15)]} size={0.09} />
    </group>
  );
}

/* --------------------------------- Deck -------------------------------- *
 * Contact: on board the sloop at sunset, the slime at the wheel. The bow
 * points at the camera; the cabin with the way out sits at the stern.
 * ---------------------------------------------------------------------- */
const skyVertex = `
 varying vec3 vDir;
 void main(){
   vDir = normalize(position);
   gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
 }`;
const skyFragment = `
 uniform vec3 sun;
 varying vec3 vDir;
 void main(){
   float h = clamp(vDir.y, -.2, 1.);
   vec3 top = vec3(.36, .55, .9), mid = vec3(.98, .72, .62), low = vec3(1., .82, .6);
   vec3 c = mix(low, mid, smoothstep(0., .12, h));
   c = mix(c, top, smoothstep(.1, .6, h));
   float s = max(dot(vDir, normalize(sun)), 0.);
   c += vec3(1., .75, .45) * (pow(s, 12.) * .5 + pow(s, 400.) * 2.5);
   gl_FragColor = vec4(c, 1.);
   #include <colorspace_fragment>
 }`;
const seaVertex = `
 varying vec3 vWorld;
 void main(){
   vec4 w = modelMatrix * vec4(position, 1.);
   vWorld = w.xyz;
   gl_Position = projectionMatrix * viewMatrix * w;
 }`;
const seaFragment = `
 uniform float time;
 uniform vec3 sun;
 varying vec3 vWorld;
 void main(){
   vec2 p = vWorld.xz;
   float far = smoothstep(10., 90., length(p));
   // The ship sails toward the camera, so the sea streams away from it.
   vec2 q = p + vec2(0., time * 1.6);
   float w = sin(q.x * .9 + sin(q.y * .4) * 1.5) * .5 + sin(q.y * 1.3 + q.x * .3) * .5;
   vec3 deep = vec3(.06, .3, .55), shallow = vec3(.12, .52, .72), horizon = vec3(.98, .76, .64);
   vec3 c = mix(shallow, deep, .5 + .3 * w);
   float crest = smoothstep(.82, 1., sin(q.y * 2.2 + sin(q.x * 1.1) * 2.) * .5 + .5);
   c = mix(c, vec3(.9, .97, 1.), crest * .35 * (1. - far));
   // Glitter path toward the low sun.
   vec2 sd = normalize(sun.xz);
   float lane = exp(-pow(dot(normalize(p + 1e-3), vec2(-sd.y, sd.x)) * 6., 2.)) * smoothstep(5., 40., dot(p, sd));
   float glint = smoothstep(.75, 1., sin(q.x * 7. + time * 2.) * sin(q.y * 5. - time * 1.4));
   c += vec3(1., .78, .5) * lane * (.25 + glint * .9);
   c = mix(c, horizon, far);
   gl_FragColor = vec4(c, 1.);
   #include <colorspace_fragment>
 }`;
const DECK_SUN = new Vector3(-0.55, 0.13, -1);
const halfWidth = (z: number) => (z < 1.0 ? 3.15 : Math.max(0.12, 3.15 - (z - 1.0) * 0.82));
function buildDeck(accent: string) {
  const b = new Builder();
  const g = new Builder();
  const glows: Glow[] = [];
  const rand = random(77);
  const plank = ["#b9824f", "#a8723f", "#c58a55"];
  // Deck planks run fore and aft, cut to the tapering bow.
  for (let x = -3.05, k = 0; x < 3.1; x += 0.3, k++) {
    let z = -4.5;
    const end = 1.0 + (3.15 - Math.abs(x)) / 0.82;
    while (z < Math.min(end, 4.6)) {
      const len = Math.min(Math.min(end, 4.6) - z, 1.6 + rand() * 1.8);
      b.box([x, -0.04, z + len / 2], [0.28, 0.08, len - 0.02], shade(plank[k % 3], (rand() - 0.5) * 0.05));
      z += len;
    }
  }
  // Bulwarks and the hull falling away to the sea along both sides.
  for (const side of [-1, 1])
    for (let z = -4.5; z < 4.5; z += 0.45) {
      const z2 = z + 0.45;
      const x1 = halfWidth(z) * side,
        x2 = halfWidth(z2) * side;
      const len = Math.hypot(x2 - x1, z2 - z);
      const yaw = Math.atan2(x2 - x1, z2 - z);
      const mx = (x1 + x2) / 2,
        mz = (z + z2) / 2;
      b.box([mx, 0.38, mz], [0.14, 0.76, len + 0.02], "#8a5232", [0, yaw, 0]);
      b.box([mx, 0.8, mz], [0.24, 0.08, len + 0.03], "#5e3520", [0, yaw, 0]);
      const out = side * 0.16;
      b.box([mx + out, -0.4, mz], [0.12, 1.5, len + 0.03], "#6b3a22", [0, yaw, 0]);
      b.box([mx + out * 1.05, 0.1, mz], [0.13, 0.16, len + 0.04], accent, [0, yaw, 0]);
      if (Math.round(z / 0.45) % 3 === 0) b.box([x1, 0.45, z], [0.12, 0.9, 0.12], "#5e3520");
    }
  // Cabin at the stern.
  const cz = -2.7,
    cw = 3.0,
    ch = 2.3;
  for (let x = -cw + 0.15; x < cw; x += 0.3) b.box([x, ch / 2, cz - 0.95], [0.29, ch, 1.9], shade("#f0dfc0", (rand() - 0.5) * 0.04));
  for (let x = -cw + 0.15; x < cw; x += 0.3) b.box([x, ch / 2, cz - 0.02], [0.28, ch, 0.05], shade("#9c6a43", (rand() - 0.5) * 0.08));
  for (const x of [-cw, -1.05, 0.75, cw]) b.box([x, ch / 2, cz + 0.04], [0.2, ch, 0.14], "#4a2b19");
  b.box([0, ch, cz + 0.05], [cw * 2 + 0.3, 0.2, 0.2], "#4a2b19");
  b.box([0, ch + 0.13, cz - 1.0], [cw * 2 + 0.4, 0.08, 2.2], "#7a4a2c");
  for (let x = -cw; x <= cw; x += 0.5) b.box([x, ch + 0.45, cz + 0.05], [0.07, 0.6, 0.07], "#5e3520");
  b.box([0, ch + 0.76, cz + 0.05], [cw * 2, 0.07, 0.1], "#5e3520");
  for (const x of [-2.05, -0.15]) {
    g.box([x, 1.35, cz + 0.02], [0.7, 0.62, 0.02], "#ffcf86");
    b.box([x, 1.35, cz + 0.05], [0.05, 0.66, 0.05], "#4a2b19");
    b.box([x, 1.35, cz + 0.05], [0.72, 0.05, 0.05], "#4a2b19");
    b.box([x, 0.99, cz + 0.1], [0.86, 0.07, 0.16], "#4a2b19");
    for (const s of [-1, 1]) b.box([x + s * 0.48, 1.35, cz + 0.06], [0.22, 0.68, 0.04], accent, [0, s * 0.35, 0]);
    glows.push({ at: [x, 1.35, cz + 0.2], color: "#ffbf6a", size: 1.4, flicker: 0.06 });
  }
  // Lanterns on the cabin roof corners and the bulwarks.
  for (const [x, y, z] of [[-cw + 0.1, ch + 1.05, cz + 0.05], [cw - 0.1, ch + 1.05, cz + 0.05], [-3.0, 1.25, 0.6], [3.0, 1.25, 0.6]] as V3[]) {
    b.box([x, y - 0.17, z], [0.22, 0.04, 0.22], palette.iron);
    b.cone([x, y + 0.2, z], 0.18, 0.16, palette.iron, 4, [0, Math.PI / 4, 0]);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box([x + dx * 0.09, y, z + dz * 0.09], [0.025, 0.3, 0.025], palette.iron);
    g.box([x, y, z], [0.14, 0.24, 0.14], "#ffd27a");
    glows.push({ at: [x, y, z], color: "#ffb35c", size: 1.6, flicker: 0.2 });
    if (y < 2) b.cyl([x, 0.95, z], 0.03, 0.03, 0.3, palette.iron, 5);
  }
  // Mast, yard and a billowing square sail on the left.
  const mx = -1.75,
    mz = 2.1;
  b.cyl([mx, 4.5, mz], 0.11, 0.16, 9, "#6a3f2a", 10);
  b.cyl([mx, 0.3, mz], 0.3, 0.34, 0.6, "#5e3520", 10);
  b.cyl([mx, 4.75, mz], 0.06, 0.06, 4.2, "#6a3f2a", 6, [0, 0, Math.PI / 2]);
  for (const [x, z] of [[-3.1, 0.6], [-3.05, 3.4], [-0.6, 3.6]] as [number, number][]) {
    const len = Math.hypot(x - mx, 4.6, z - mz);
    const dir = new Vector3(x - mx, -4.6, z - mz).normalize();
    const e = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir), "YXZ");
    b.cyl([(x + mx) / 2, 0.8 + 2.3, (z + mz) / 2], 0.012, 0.012, len, palette.iron, 4, [e.x, e.y, e.z]);
  }
  // Helm: pedestal and binnacle; the wheel itself turns.
  b.cyl([-0.4, 0.5, -1.55], 0.13, 0.18, 1.0, "#5e3520", 10);
  b.box([-0.4, 1.05, -1.6], [0.26, 0.18, 0.26], "#5e3520");
  // Barrels, crates, a coil of rope and a bell.
  for (const [x, z] of [[2.55, -1.75], [2.95, -1.3], [2.5, -1.05]] as [number, number][]) {
    b.cyl([x, 0.36, z], 0.28, 0.25, 0.72, palette.wood, 12);
    for (const y of [0.12, 0.6]) b.torus([x, y, z], 0.28, 0.022, palette.iron, Math.PI * 2, [Math.PI / 2, 0, 0], [4, 14]);
  }
  for (const [x, z, s] of [[-2.6, 0.2, 0.55], [-2.55, 0.85, 0.42], [-2.1, 0.45, 0.38]] as V3[]) {
    b.box([x, s / 2, z], [s, s, s], palette.woodLight, [0, rand(), 0]);
    b.box([x, s / 2, z], [s + 0.03, 0.06, s + 0.03], palette.wood, [0, rand(), 0]);
  }
  for (let k = 0; k < 4; k++) b.torus([1.15, 0.05 + k * 0.06, 2.6], 0.32 - k * 0.04, 0.045, "#d8c08a", Math.PI * 2, [Math.PI / 2, 0, 0], [5, 20]);
  b.box([0.45, 2.0, cz + 0.12], [0.06, 0.06, 0.3], palette.iron);
  b.lathe([0.45, 1.6, cz + 0.27], [[0.01, 0], [0.17, 0], [0.15, 0.08], [0.1, 0.28], [0.03, 0.33]], palette.gold, 16);
  // Chart table for the contact desk.
  b.cyl([2.15, 0.86, 1.0], 0.72, 0.72, 0.08, "#8b5a35", 22);
  b.cyl([2.15, 0.42, 1.0], 0.1, 0.18, 0.82, "#4a2b19", 10);
  b.box([2.15, 0.905, 1.0], [0.95, 0.01, 0.7], "#f1dfb5", [0, 0.2, 0]);
  return { solid: b.finish()!, glow: g.finish()!, glows };
}

function Deck({
  accent,
  hover,
  rich,
  setHover,
  onExit,
}: {
  index: number;
  accent: string;
  hover: boolean;
  rich: boolean;
  setHover: (value: boolean) => void;
  onExit: () => void;
}) {
  const deck = useMemo(() => buildDeck(accent), [accent]);
  const gull = useMemo(buildGull, []);
  const ship = useRef<Group>(null!);
  const wheel = useRef<Group>(null!);
  const sail = useRef<Mesh>(null!);
  const sun = useRef<DirectionalLight>(null!);
  const gulls = useRef<Group>(null!);
  const uniforms = useMemo(() => ({ time: { value: 0 }, sun: { value: DECK_SUN } }), []);
  const sailGeometry = useMemo(() => {
    const g = new PlaneGeometry(3.6, 2.4, 10, 6);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i);
      p.setZ(i, Math.cos((x / 3.6) * Math.PI) * 0.55 * (0.4 + 0.6 * (1 - Math.abs(y / 1.2))));
    }
    g.computeVertexNormals();
    return g;
  }, []);
  useLayoutEffect(() => {
    sun.current.target.position.set(0, 0, 0);
    sun.current.target.updateMatrixWorld();
  }, []);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    uniforms.time.value += dt;
    ship.current.rotation.z = Math.sin(t * 0.55) * 0.028;
    ship.current.rotation.x = Math.sin(t * 0.8 + 1) * 0.014;
    ship.current.position.y = Math.sin(t * 1.1) * 0.06;
    wheel.current.rotation.z = Math.sin(t * 0.8) * 1.1;
    sail.current.scale.z = 1 + Math.sin(t * 1.3) * 0.12;
    gulls.current.children.forEach((bird, i) => {
      const a = t * (0.25 + i * 0.07) + i * 2.5;
      bird.position.set(-4 + Math.sin(a) * 6, 6.5 + i * 0.8 + Math.sin(t + i) * 0.3, -9 + Math.cos(a) * 4);
      bird.rotation.set(0, a + Math.PI / 2, 0);
      bird.children[1].rotation.z = Math.sin(t * 7 + i) * 0.5;
      bird.children[2].rotation.z = -Math.sin(t * 7 + i) * 0.5;
    });
  });
  return (
    <group>
      <mesh scale={150} renderOrder={-1}>
        <sphereGeometry args={[1, 32, 16]} />
        <shaderMaterial vertexShader={skyVertex} fragmentShader={skyFragment} uniforms={uniforms} ref={shareUniforms(uniforms)} side={BackSide} depthWrite={false} fog={false} />
      </mesh>
      <mesh position={[0, -1.15, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[400, 400]} />
        <shaderMaterial vertexShader={seaVertex} fragmentShader={seaFragment} uniforms={uniforms} ref={shareUniforms(uniforms)} />
      </mesh>
      <hemisphereLight intensity={1.0} color="#ffe2c8" groundColor="#3f4d6e" />
      <ambientLight intensity={0.18} color="#ffd9c0" />
      <directionalLight
        ref={sun}
        position={[-6, 4.5, -10]}
        color="#ffb27a"
        intensity={2.6}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-bias={-0.0005}
      />
      <group ref={ship}>
        <mesh geometry={deck.solid} castShadow receiveShadow>
          <meshStandardMaterial vertexColors roughness={0.8} />
        </mesh>
        <mesh geometry={deck.glow}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </mesh>
        <mesh ref={sail} geometry={sailGeometry} position={[-1.75, 3.5, 2.25]} castShadow>
          <meshStandardMaterial color="#fff4e2" roughness={0.9} side={DoubleSide} emissive="#ffb27a" emissiveIntensity={0.12} />
        </mesh>
        <mesh position={[-1.75, 3.15, 2.42]}>
          <boxGeometry args={[3.5, 0.3, 0.02]} />
          <meshStandardMaterial color={accent} roughness={0.9} />
        </mesh>
        <group ref={wheel} position={[-0.4, 1.32, -1.42]}>
          <mesh>
            <torusGeometry args={[0.46, 0.04, 6, 28]} />
            <meshStandardMaterial color="#7a4a2c" roughness={0.6} />
          </mesh>
          <mesh>
            <cylinderGeometry args={[0.09, 0.09, 0.12, 12]} />
            <meshStandardMaterial color={palette.gold} metalness={0.5} roughness={0.35} />
          </mesh>
          {Array.from({ length: 8 }, (_, k) => (
            <group key={k} rotation={[0, 0, (k / 8) * Math.PI * 2]}>
              <mesh position={[0, 0.36, 0]}>
                <boxGeometry args={[0.04, 0.72, 0.04]} />
                <meshStandardMaterial color="#6a3f2a" roughness={0.6} />
              </mesh>
              <mesh position={[0, 0.58, 0]}>
                <cylinderGeometry args={[0.03, 0.04, 0.2, 6]} />
                <meshStandardMaterial color="#6a3f2a" roughness={0.6} />
              </mesh>
            </group>
          ))}
        </group>
        <Resident activity="steer" at={[-0.4, 0, -2.0]} yaw={0} rich={rich} accent={accent} />
        <group
          position={[2.15, 0, 1.5]}
          onClick={(e) => {
            e.stopPropagation();
            sound.unlock();
            read({ kind: "about" });
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            document.documentElement.classList.add("exhibit-hover");
          }}
          onPointerOut={() => document.documentElement.classList.remove("exhibit-hover")}
        >
          <Centerpiece index={5} accent={accent} />
          <mesh position={[0, 1.0, -0.5]} visible={false}>
            <cylinderGeometry args={[0.72, 0.72, 0.3, 16]} />
          </mesh>
        </group>
        <Halos glows={[{ at: [2.15, 1.1, 1.0], color: "#ffe2a8", size: 1.2, flicker: 0.15 }]} />
        <PerchedGull at={[1.22, 1.05, 3.35]} yaw={-0.9} body={gull.body} wing={gull.wing} phone={profile.phone} />
        <EmailTag at={[0, 1.24, 4.2]} email={profile.email} />
        <ExitDoor at={[1.75, 0, -2.66]} w={0.95} h={1.85} stone={false} hover={hover} setHover={setHover} onExit={onExit} />
        <pointLight position={[2.15, 1.5, 1.0]} color="#ffc27a" intensity={3} distance={4} decay={1.8} />
        <pointLight position={[-1.1, 1.6, -2.2]} color="#ffb35c" intensity={4} distance={5} decay={1.8} />
        <Halos glows={deck.glows} />
      </group>
      <group ref={gulls}>
        {[0, 1].map((i) => (
          <group key={i} scale={1.4}>
            <mesh scale={[0.12, 0.1, 0.32]}>
              <sphereGeometry args={[1, 8, 6]} />
              <meshStandardMaterial color="#ffffff" />
            </mesh>
            {[-1, 1].map((s) => (
              <mesh key={s} position={[s * 0.38, 0, 0]}>
                <boxGeometry args={[0.7, 0.02, 0.2]} />
                <meshStandardMaterial color="#f5f7fa" />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    </group>
  );
}
