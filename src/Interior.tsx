import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  AdditiveBlending,
  Color,
  Group,
  IcosahedronGeometry,
  Mesh,
  PointLight,
  ShaderMaterial,
  SpotLight,
} from "three";
import { Builder, frameAt, palette, random, shade, type V3 } from "./geo";
import { Halos, Motes, type Glow } from "./fx";

export const ROOM = { w: 10, d: 7.5, h: 4.1, back: -4, front: 3.5 };
export const PORTAL = { x: -4.35, z: 0.35, yaw: Math.PI / 2 - 0.42, w: 1.25, h: 2.25 };
const CAULDRON = { x: 3.05, z: 1.15 };

const portalVertex = `
 varying vec2 vUv;
 void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const portalFragment = `
 uniform float time;
 uniform float hover;
 uniform vec3 colorA;
 uniform vec3 colorB;
 uniform float aspect;
 varying vec2 vUv;
 void main(){
   vec2 p = vec2((vUv.x - .5) * 2., vUv.y * aspect * 2.);
   float top = aspect * 2. - 1.;
   float d = p.y < top ? abs(p.x) : length(p - vec2(0., top));
   if (d > 1.) discard;
   vec2 c = p - vec2(0., top * .62);
   float r = length(c * vec2(1., .7));
   float a = atan(c.y, c.x);
   float swirl = .5 + .5 * sin(a * 4. - r * 9. + time * 2.6);
   float swirl2 = .5 + .5 * sin(a * 7. + r * 14. - time * 3.4);
   vec3 col = mix(colorA, colorB, swirl * .7 + swirl2 * .3);
   float core = exp(-r * 1.6);
   col = col * (.4 + core * .75) + vec3(1.) * pow(core, 4.) * .3;
   float rim = smoothstep(.75, 1., d);
   col += colorB * rim * .8;
   col *= .85 + hover * .45;
   gl_FragColor = vec4(col, 1.);
   #include <colorspace_fragment>
 }`;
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

  // Bookshelf on the right wall.
  const sx = w / 2 - 0.35;
  for (const z of [-3.6, -0.7]) b.box([sx, 1.5, z], [0.5, 3, 0.1], beam);
  b.box([sx + 0.2, 1.5, -2.15], [0.1, 3, 3], woodB);
  for (let k = 0; k < 5; k++) {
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
  // Tapestry and banners in the house colour.
  b.box([1.0, 2.35, back + 0.12], [1.7, 2.1, 0.04], accent);
  b.box([1.0, 2.35, back + 0.1], [1.86, 2.26, 0.03], shade(accent, -0.2));
  b.cyl([1.0, 3.45, back + 0.18], 0.04, 0.04, 2.0, palette.gold, 8, [0, 0, Math.PI / 2]);
  b.torus([1.0, 2.45, back + 0.16], 0.45, 0.05, palette.gold, Math.PI * 2, undefined, [5, 24]);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    b.box([1.0 + Math.sin(a) * 0.22, 2.45 + Math.cos(a) * 0.22, back + 0.16], [0.06, 0.32, 0.02], palette.gold, [0, 0, -a]);
  }
  for (const x of [3.5, -4.0]) {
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
  // Exit archway framing the portal.
  const P = frameAt([PORTAL.x, 0, PORTAL.z], PORTAL.yaw);
  const rot: V3 = [0, PORTAL.yaw, 0];
  for (const s of [-1, 1])
    for (let y = 0.2; y < PORTAL.h - PORTAL.w / 2 + 0.1; y += 0.34)
      b.box(P(s * (PORTAL.w / 2 + 0.16), y, 0), [0.3 + (Math.round(y * 3) % 2) * 0.06, 0.3, 0.42], shade("#9a9086", (rand() - 0.5) * 0.12), rot);
  for (let k = 0; k <= 8; k++) {
    const a = Math.PI * (k / 8);
    const r = PORTAL.w / 2 + 0.16;
    b.box(P(Math.cos(a) * r, PORTAL.h - PORTAL.w / 2 + Math.sin(a) * r, 0), [0.3, 0.26, 0.44], shade("#9a9086", (k % 2) * 0.05), [0, PORTAL.yaw, a - Math.PI / 2]);
  }
  b.box(P(0, 0.05, 0.1), [PORTAL.w + 0.7, 0.1, 0.7], "#7d746a", rot);
  for (let k = 0; k < 5; k++) g.box(P(-0.5 + k * 0.25, 0.11, 0.3), [0.08, 0.01, 0.08], "#9ff3ff", [0, PORTAL.yaw + k, 0]);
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

export default function Interior({
  index,
  accent,
  hover,
  setHover,
  onExit,
}: {
  index: number;
  accent: string;
  hover: boolean;
  setHover: (value: boolean) => void;
  onExit: () => void;
}) {
  const room = useMemo(() => buildRoom(index, accent), [index, accent]);
  const fire = useRef<PointLight>(null!);
  const portalLight = useRef<PointLight>(null!);
  const flames = useRef<Group>(null!);
  const spot = useRef<SpotLight>(null!);
  const portal = useRef<ShaderMaterial>(null!);
  const shaft = useRef<ShaderMaterial>(null!);
  const bubbles = useRef<Group>(null!);
  const portalColors = useMemo(() => {
    const a = new Color(accent).lerp(new Color("#3cc8ff"), 0.45);
    return { colorA: { value: a }, colorB: { value: new Color("#8fe8ff") } };
  }, [accent]);
  const uniforms = useMemo(
    () => ({ time: { value: 0 }, hover: { value: 0 }, aspect: { value: PORTAL.h / PORTAL.w }, ...portalColors }),
    [portalColors],
  );
  const shaftUniforms = useMemo(() => ({ time: uniforms.time }), [uniforms]);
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
    uniforms.hover.value += ((hover ? 1 : 0) - uniforms.hover.value) * (1 - Math.exp(-10 * dt));
    portalLight.current.intensity = 9 + uniforms.hover.value * 6 + Math.sin(t * 3) * 1.5;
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
      <pointLight
        ref={portalLight}
        position={[PORTAL.x + Math.sin(PORTAL.yaw) * 0.6, 1.2, PORTAL.z + Math.cos(PORTAL.yaw) * 0.6]}
        color={portalColors.colorA.value}
        distance={6}
        decay={1.6}
      />
      <mesh geometry={room.solid} receiveShadow castShadow>
        <meshStandardMaterial vertexColors roughness={0.82} />
      </mesh>
      <mesh geometry={room.glow}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
      <Centerpiece index={index} accent={accent} />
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
          ref={shaft}
          vertexShader={portalVertex}
          fragmentShader={shaftFragment}
          uniforms={shaftUniforms}
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
          side={2}
        />
      </mesh>
      <mesh
        position={[PORTAL.x, PORTAL.h / 2 + 0.06, PORTAL.z]}
        rotation={[0, PORTAL.yaw, 0]}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
        }}
        onPointerOut={() => setHover(false)}
        onClick={(e) => {
          e.stopPropagation();
          onExit();
        }}
      >
        <planeGeometry args={[PORTAL.w, PORTAL.h]} />
        <shaderMaterial ref={portal} vertexShader={portalVertex} fragmentShader={portalFragment} uniforms={uniforms} />
      </mesh>
      <Halos
        glows={[
          ...room.glows,
          { at: [PORTAL.x + Math.sin(PORTAL.yaw) * 0.2, 1.2, PORTAL.z + Math.cos(PORTAL.yaw) * 0.2], color: "#7fe3ff", size: 3.4, flicker: 0.05 },
          ...(index === 2 ? [{ at: [0, 1.27, -0.5] as V3, color: "#b98cff", size: 1.6, flicker: 0.05 }] : []),
          ...(index === 3 ? [{ at: [0, 1.27, -0.5] as V3, color: "#ffcf6a", size: 1.0, flicker: 0.05 }] : []),
          ...(index === 1 ? [{ at: [0, 1.1, -0.5] as V3, color: "#ffcf6a", size: 0.8, flicker: 0.05 }] : []),
        ]}
      />
      <Motes positions={motes} colors={["#ffd9a0", "#9ff3ff", shade(accent, 0.15)]} size={0.09} />
    </group>
  );
}
