import { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  NormalBlending,
  PerspectiveCamera,
  Points,
  ShaderMaterial,
  type Camera,
} from "three";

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
export function Halos({ glows, boost = 0.85 }: { glows: Glow[]; boost?: number }) {
  const material = useRef<ShaderMaterial>(null!);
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
  });
  return (
    <points geometry={geometry} frustumCulled={false} renderOrder={5}>
      <shaderMaterial
        ref={material}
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
        uniforms={uniforms}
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
 varying vec3 vColor;
 varying float vAlpha;
 void main(){
   float d = length(gl_PointCoord - .5) * 2.;
   float a = (pow(max(1. - d, 0.), 3.) + smoothstep(.25, 0., d)) * vAlpha;
   gl_FragColor = vec4(vColor, a);
   #include <colorspace_fragment>
 }`;
// Drifting, blinking points: fireflies outside, magic motes inside.
export function Motes({
  positions,
  colors,
  size = 0.35,
}: {
  positions: [number, number, number][];
  colors: string[];
  size?: number;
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
  const uniforms = useMemo(() => ({ time: { value: 0 }, scale: { value: 400 }, size: { value: size } }), [size]);
  useFrame(({ size: s, camera }, dt) => {
    uniforms.time.value += dt;
    uniforms.scale.value = pixelScale(s.height, camera);
  });
  return (
    <points geometry={geometry} frustumCulled={false} renderOrder={5}>
      <shaderMaterial
        vertexShader={moteVertex}
        fragmentShader={moteFragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
      />
    </points>
  );
}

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
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </points>
  );
});
