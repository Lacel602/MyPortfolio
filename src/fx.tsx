import { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  NormalBlending,
  PerspectiveCamera,
  Points,
  ShaderMaterial,
  type Camera,
} from "three";
import { sky } from "./daylight";

export type Glow = { at: [number, number, number]; color: string; size: number; flicker?: number };

const pixelScale = (height: number, camera: Camera) => {
  const fov = (camera as PerspectiveCamera).fov ?? 30;
  return height / (2 * Math.tan(((fov / 2) * Math.PI) / 180));
};

const haloVertex = `
 uniform float time;
 uniform float scale;
 uniform float boost;
 attribute float size;
 attribute float flicker;
 attribute float seed;
 attribute vec3 tint;
 varying vec3 vColor;
 varying float vAlpha;
 void main(){
   vec4 mv = modelViewMatrix * vec4(position, 1.);
   float f = 1. - flicker * (.5 + .5 * sin(time * 9. + seed * 20.)) * (.6 + .4 * sin(time * 13.7 + seed * 7.));
   gl_PointSize = size * scale * (.85 + .15 * f) / -mv.z;
   vColor = tint;
   vAlpha = f * boost;
   gl_Position = projectionMatrix * mv;
 }`;
const haloFragment = `
 varying vec3 vColor;
 varying float vAlpha;
 void main(){
   float d = length(gl_PointCoord - .5) * 2.;
   float a = pow(max(1. - d, 0.), 2.4) * vAlpha;
   gl_FragColor = vec4(vColor, a);
   #include <colorspace_fragment>
 }`;

// Soft additive halos that stand in for bloom around lamps, windows and crystals.
export function Halos({ glows, boost = 0.85, nightly = false }: { glows: Glow[]; boost?: number; nightly?: boolean }) {
  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    const pos: number[] = [],
      size: number[] = [],
      tint: number[] = [],
      flicker: number[] = [],
      seed: number[] = [];
    const c = new Color();
    glows.forEach((h, i) => {
      pos.push(...h.at);
      size.push(h.size);
      c.set(h.color).toArray(tint, i * 3);
      flicker.push(h.flicker ?? 0.08);
      seed.push(Math.random());
    });
    g.setAttribute("position", new Float32BufferAttribute(pos, 3));
    g.setAttribute("size", new Float32BufferAttribute(size, 1));
    g.setAttribute("tint", new Float32BufferAttribute(tint, 3));
    g.setAttribute("flicker", new Float32BufferAttribute(flicker, 1));
    g.setAttribute("seed", new Float32BufferAttribute(seed, 1));
    return g;
  }, [glows]);
  const uniforms = useMemo(() => ({ time: { value: 0 }, scale: { value: 400 }, boost: { value: boost } }), [boost]);
  useFrame(({ size, camera }, dt) => {
    uniforms.time.value += dt;
    uniforms.scale.value = pixelScale(size.height, camera);
    // Lamps and windows bloom after dark and fade back in daylight.
    if (nightly) uniforms.boost.value = boost * (0.6 + 0.9 * sky.night.value);
  });
  return (
    <points geometry={geometry} frustumCulled={false} renderOrder={5}>
      <shaderMaterial
        ref={shareUniforms(uniforms)}
        vertexShader={haloVertex}
        fragmentShader={haloFragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
      />
    </points>
  );
}

const smokeVertex = `
 uniform float time;
 uniform float scale;
 attribute float seed;
 varying float vAlpha;
 void main(){
   float life = fract(time * .16 + seed);
   vec3 p = position + vec3(life * 1.1 + sin(seed * 30. + time) * .12, life * 2.6, life * .5 + cos(seed * 17. + time * .8) * .1);
   vAlpha = smoothstep(0., .12, life) * (1. - life) * .55;
   vec4 mv = modelViewMatrix * vec4(p, 1.);
   gl_PointSize = (.35 + life * 1.5) * scale / -mv.z;
   gl_Position = projectionMatrix * mv;
 }`;
const smokeFragment = `
 varying float vAlpha;
 void main(){
   float d = length(gl_PointCoord - .5) * 2.;
   gl_FragColor = vec4(vec3(.93, .93, .96), vAlpha * (1. - smoothstep(.35, 1., d)));
   #include <colorspace_fragment>
 }`;
export function Smoke({ sources }: { sources: [number, number, number][] }) {
  const geometry = useMemo(() => {
    const pos: number[] = [],
      seed: number[] = [];
    for (const s of sources)
      for (let k = 0; k < 14; k++) {
        pos.push(...s);
        seed.push(k / 14 + Math.random() * 0.05);
      }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3));
    g.setAttribute("seed", new Float32BufferAttribute(seed, 1));
    return g;
  }, [sources]);
  const uniforms = useMemo(() => ({ time: { value: 0 }, scale: { value: 400 } }), []);
  useFrame(({ size, camera }, dt) => {
    uniforms.time.value += dt;
    uniforms.scale.value = pixelScale(size.height, camera);
  });
  return (
    <points geometry={geometry} frustumCulled={false} renderOrder={4}>
      <shaderMaterial
        vertexShader={smokeVertex}
        fragmentShader={smokeFragment}
        uniforms={uniforms} ref={shareUniforms(uniforms)}
        transparent
        depthWrite={false}
        blending={NormalBlending}
      />
    </points>
  );
}

const moteVertex = `
 uniform float time;
 uniform float scale;
 uniform float size;
 attribute float seed;
 attribute vec3 tint;
 varying vec3 vColor;
 varying float vAlpha;
 void main(){
   float t = time * (.25 + seed * .35) + seed * 50.;
   vec3 p = position + vec3(sin(t * 1.3) * .5, sin(t * .9 + seed * 9.) * .35, cos(t * 1.1) * .5);
   vAlpha = pow(.5 + .5 * sin(time * (1.5 + seed * 2.) + seed * 40.), 3.);
   vColor = tint;
   vec4 mv = modelViewMatrix * vec4(p, 1.);
   gl_PointSize = size * scale / -mv.z;
   gl_Position = projectionMatrix * mv;
 }`;
const moteFragment = `
 uniform float level;
 varying vec3 vColor;
 varying float vAlpha;
 void main(){
   float d = length(gl_PointCoord - .5) * 2.;
   float a = (pow(max(1. - d, 0.), 3.) + smoothstep(.25, 0., d)) * vAlpha * level;
   gl_FragColor = vec4(vColor, a);
   #include <colorspace_fragment>
 }`;
// Drifting, blinking points: fireflies outside, magic motes inside.
export function Motes({
  positions,
  colors,
  size = 0.35,
  nightly = false,
}: {
  positions: [number, number, number][];
  colors: string[];
  size?: number;
  nightly?: boolean;
}) {
  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    const tint: number[] = [];
    const c = new Color();
    positions.forEach((_, i) => c.set(colors[i % colors.length]).toArray(tint, i * 3));
    g.setAttribute("position", new Float32BufferAttribute(positions.flat(), 3));
    g.setAttribute("seed", new Float32BufferAttribute(positions.map(() => Math.random()), 1));
    g.setAttribute("tint", new Float32BufferAttribute(tint, 3));
    return g;
  }, [positions, colors]);
  const uniforms = useMemo(
    () => ({ time: { value: 0 }, scale: { value: 400 }, size: { value: size }, level: { value: 1 } }),
    [size],
  );
  useFrame(({ size: s, camera }, dt) => {
    uniforms.time.value += dt;
    uniforms.scale.value = pixelScale(s.height, camera);
    // Fireflies come out at dusk.
    if (nightly) uniforms.level.value = 0.2 + 0.8 * sky.night.value;
  });
  return (
    <points geometry={geometry} frustumCulled={false} renderOrder={5}>
      <shaderMaterial
        vertexShader={moteVertex}
        fragmentShader={moteFragment}
        uniforms={uniforms} ref={shareUniforms(uniforms)}
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
      />
    </points>
  );
}

/* --------------------------- Door light burst -------------------------- *
 * Built in the door's own frame: origin at the bottom centre of the opening,
 * +z pointing out of the doorway. `open` (0..1) drives everything.
 * ---------------------------------------------------------------------- */
const rayVertex = `
 attribute vec3 ray;
 varying vec3 vRay;
 void main(){
   vRay = ray;
   gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
 }`;
const rayFragment = `
 uniform float time;
 uniform float open;
 uniform vec3 tint;
 varying vec3 vRay;
 void main(){
   float along = vRay.x, across = vRay.y, seed = vRay.z;
   float beat = .55 + .45 * sin(time * (1.3 + seed * 1.7) + seed * 30.);
   float a = pow(1. - along, 1.6) * (1. - across * across) * beat * open;
   a *= smoothstep(0., .08, along);
   gl_FragColor = vec4(tint * (1.4 + (1. - along) * 1.2), a * .55);
   #include <colorspace_fragment>
 }`;
const spillFragment = `
 uniform float open;
 uniform vec3 tint;
 varying vec3 vRay;
 void main(){
   float a = pow(1. - vRay.x, 1.4) * (1. - vRay.y * vRay.y) * open;
   gl_FragColor = vec4(tint * 1.6, a * .5);
   #include <colorspace_fragment>
 }`;
const orbVertex = `
 uniform float time;
 uniform float open;
 uniform float scale;
 uniform vec2 door;
 attribute float seed;
 varying float vAlpha;
 void main(){
   float life = fract(time * (.22 + seed * .22) + seed * 9.);
   float side = fract(seed * 37.) - .5;
   vec3 p = vec3(side * door.x, .1 + fract(seed * 71.) * door.y, 0.);
   p += vec3(sin(life * 6. + seed * 20.) * .18 + side * life * 1.2, life * .9, life * (1.4 + fract(seed * 13.) * 1.2));
   vAlpha = sin(life * 3.14159) * open;
   vec4 mv = modelViewMatrix * vec4(p, 1.);
   gl_PointSize = (.07 + fract(seed * 5.) * .09) * (1. - life * .4) * scale / -mv.z;
   gl_Position = projectionMatrix * mv;
 }`;
const orbFragment = `
 uniform vec3 tint;
 varying float vAlpha;
 void main(){
   float d = length(gl_PointCoord - .5) * 2.;
   float a = (pow(max(1. - d, 0.), 2.) + smoothstep(.35, 0., d)) * vAlpha;
   gl_FragColor = vec4(mix(tint, vec3(1.), smoothstep(.4, 0., d)) * 1.5, a);
   #include <colorspace_fragment>
 }`;
function burstGeometry(w: number, h: number) {
  const pos: number[] = [],
    ray: number[] = [];
  const cy = h * 0.55;
  const quad = (a: number[], b: number[], c: number[], d: number[], ra: number[], rb: number[], rc: number[], rd: number[]) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    ray.push(...ra, ...rb, ...rc, ...ra, ...rc, ...rd);
  };
  // Sunburst streaks in the door plane, fanning out over the top and sides.
  const count = 13;
  for (let k = 0; k < count; k++) {
    const seed = (k * 0.618) % 1;
    const ang = -1.75 + (3.5 * (k + 0.5)) / count + (seed - 0.5) * 0.12;
    const len = 1.5 + seed * 1.6;
    const r0 = 0.25;
    const dx = Math.sin(ang),
      dy = Math.cos(ang);
    const nx = -dy,
      ny = dx;
    const w0 = 0.05,
      w1 = 0.16 + seed * 0.2;
    const z = 0.05 + seed * 0.05;
    const p = (r: number, s: number, wd: number) => [dx * r + nx * s * wd, cy + dy * r + ny * s * wd, z];
    quad(p(r0, -1, w0), p(r0, 1, w0), p(r0 + len, 1, w1), p(r0 + len, -1, w1), [0, -1, seed], [0, 1, seed], [1, 1, seed], [1, -1, seed]);
  }
  // Beams that pour out of the doorway towards the viewer.
  for (let k = 0; k < 5; k++) {
    const seed = (k * 0.37 + 0.2) % 1;
    const x = (k / 4 - 0.5) * w * 0.8;
    const len = 2.2 + seed * 1.2;
    const spread = 0.35 + seed * 0.3;
    const y0 = 0.15 + seed * (h - 0.3);
    quad(
      [x - 0.08, y0, 0.02],
      [x + 0.08, y0, 0.02],
      [x * (1 + spread) + 0.3, y0 + 0.25, len],
      [x * (1 + spread) - 0.3, y0 + 0.25, len],
      [0, -1, seed],
      [0, 1, seed],
      [1, 1, seed],
      [1, -1, seed],
    );
  }
  const rays = new BufferGeometry();
  rays.setAttribute("position", new Float32BufferAttribute(pos, 3));
  rays.setAttribute("ray", new Float32BufferAttribute(ray, 3));
  // A warm pool of light on the ground in front of the door.
  const spill = new BufferGeometry();
  const sp = [
    [-w / 2, 0.03, 0.05],
    [w / 2, 0.03, 0.05],
    [w * 1.3, 0.03, 2.2],
    [-w * 1.3, 0.03, 2.2],
  ];
  spill.setAttribute("position", new Float32BufferAttribute([...sp[0], ...sp[2], ...sp[1], ...sp[0], ...sp[3], ...sp[2]], 3));
  spill.setAttribute("ray", new Float32BufferAttribute([0, -1, 0, 1, 1, 0, 0, 1, 0, 0, -1, 0, 1, -1, 0, 1, 1, 0], 3));
  const orbs = new BufferGeometry();
  const n = 22;
  orbs.setAttribute("position", new Float32BufferAttribute(new Float32Array(n * 3), 3));
  orbs.setAttribute("seed", new Float32BufferAttribute(Array.from({ length: n }, (_, i) => (i * 0.754877) % 1), 1));
  return { rays, spill, orbs };
}

export function LightBurst({
  width,
  height,
  open,
  color = "#ffc46b",
}: {
  width: number;
  height: number;
  open: () => number;
  color?: string;
}) {
  const geometry = useMemo(() => burstGeometry(width, height), [width, height]);
  const uniforms = useMemo(
    () => ({
      time: { value: 0 },
      open: { value: 0 },
      scale: { value: 400 },
      tint: { value: new Color(color) },
      door: { value: [width, height] },
    }),
    [color, width, height],
  );
  const group = useRef<Group>(null!);
  useFrame(({ size, camera }, dt) => {
    uniforms.time.value += dt;
    uniforms.scale.value = pixelScale(size.height, camera);
    const o = open();
    uniforms.open.value += (o - uniforms.open.value) * (1 - Math.exp(-6 * dt));
    group.current.visible = uniforms.open.value > 0.01;
  });
  const common = { uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false };
  return (
    <group ref={group}>
      <mesh geometry={geometry.rays} renderOrder={6} frustumCulled={false}>
        <shaderMaterial vertexShader={rayVertex} fragmentShader={rayFragment} side={2} {...common} ref={shareUniforms(uniforms)} />
      </mesh>
      <mesh geometry={geometry.spill} renderOrder={6} frustumCulled={false}>
        <shaderMaterial vertexShader={rayVertex} fragmentShader={spillFragment} side={2} {...common} ref={shareUniforms(uniforms)} />
      </mesh>
      <points geometry={geometry.orbs} renderOrder={7} frustumCulled={false}>
        <shaderMaterial vertexShader={orbVertex} fragmentShader={orbFragment} {...common} ref={shareUniforms(uniforms)} />
      </points>
    </group>
  );
}


/** react-three-fiber 9 copies a `uniforms` prop into fresh objects, so the
 * memoised uniforms a component animates would never reach the GPU. Use as
 * `ref={shareUniforms(uniforms)}` to hand the material the very same objects. */
export const shareUniforms = (uniforms: Record<string, { value: unknown }>) => (material: ShaderMaterial | null) => {
  if (material) material.uniforms = uniforms as ShaderMaterial["uniforms"];
};

// Landing dust: a small CPU-driven particle pool.
export type DustHandle = { puff: (x: number, y: number, z: number, strength: number, tint?: string) => void };
const dustVertex = `
 uniform float scale;
 attribute float life;
 attribute float big;
 varying float vAlpha;
 void main(){
   vAlpha = life * .7;
   vec4 mv = modelViewMatrix * vec4(position, 1.);
   gl_PointSize = big * (.3 + (1. - life) * .55) * scale / -mv.z;
   gl_Position = projectionMatrix * mv;
 }`;
const dustFragment = `
 uniform vec3 tint;
 varying float vAlpha;
 void main(){
   float d = length(gl_PointCoord - .5) * 2.;
   gl_FragColor = vec4(tint, vAlpha * (1. - smoothstep(.4, 1., d)));
   #include <colorspace_fragment>
 }`;
export const Dust = forwardRef<DustHandle>(function Dust(_, ref) {
  const COUNT = 48;
  const state = useMemo(
    () => ({
      pos: new Float32Array(COUNT * 3),
      vel: new Float32Array(COUNT * 3),
      life: new Float32Array(COUNT),
      big: new Float32Array(COUNT),
      next: 0,
      wasAlive: false,
    }),
    [],
  );
  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(state.pos, 3));
    g.setAttribute("life", new BufferAttribute(state.life, 1));
    g.setAttribute("big", new BufferAttribute(state.big, 1));
    return g;
  }, [state]);
  const points = useRef<Points>(null!);
  const uniforms = useMemo(() => ({ scale: { value: 400 }, tint: { value: new Color("#f3e6c8") } }), []);
  useImperativeHandle(ref, () => ({
    puff(x, y, z, strength, tint) {
      if (tint) uniforms.tint.value.set(tint);
      const n = Math.round(4 + strength * 8);
      for (let k = 0; k < n; k++) {
        const i = state.next++ % COUNT;
        const a = (k / n) * Math.PI * 2 + Math.random() * 0.5;
        const sp = 0.8 + Math.random() * 1.2 * (0.5 + strength);
        state.pos.set([x + Math.cos(a) * 0.5, y + 0.08, z + Math.sin(a) * 0.5], i * 3);
        state.vel.set([Math.cos(a) * sp, 0.4 + Math.random() * 0.6, Math.sin(a) * sp], i * 3);
        state.life[i] = 1;
        state.big[i] = (0.6 + Math.random() * 0.6) * (0.7 + strength * 0.6);
      }
    },
  }));
  useFrame(({ size, camera }, frameDt) => {
    const dt = Math.min(frameDt, 0.05);
    uniforms.scale.value = pixelScale(size.height, camera);
    let alive = false;
    for (let i = 0; i < COUNT; i++) {
      if (state.life[i] <= 0) continue;
      alive = true;
      state.life[i] = Math.max(0, state.life[i] - dt * 1.8);
      for (let a = 0; a < 3; a++) {
        state.pos[i * 3 + a] += state.vel[i * 3 + a] * dt;
        state.vel[i * 3 + a] *= Math.exp(-4 * dt);
      }
    }
    if (alive || state.wasAlive) {
      state.wasAlive = alive;
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.life.needsUpdate = true;
      geometry.attributes.big.needsUpdate = true;
    }
  });
  return (
    <points ref={points} geometry={geometry} frustumCulled={false} renderOrder={4}>
      <shaderMaterial
        vertexShader={dustVertex}
        fragmentShader={dustFragment}
        uniforms={uniforms} ref={shareUniforms(uniforms)}
        transparent
        depthWrite={false}
      />
    </points>
  );
});
