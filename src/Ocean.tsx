import { shareUniforms } from "./fx";
import {
  AdditiveBlending,
  BufferGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  Float32BufferAttribute,
  Group,
  Points,
  ShaderMaterial,
  Vector3,
} from "three";
import { useMemo, useRef } from "react";
import type { V3 } from "./geo";
import { useFrame } from "@react-three/fiber";
import {
  SEA,
  SPRING_LEVEL,
  channel,
  fallBottom,
  fallTop,
  heightMap,
  pond,
  spring,
  stream,
  streamLevel,
} from "./village";

const oceanVertex = `
 varying vec3 vWorld;
 void main(){
   vec4 w = modelMatrix * vec4(position, 1.);
   vWorld = w.xyz;
   gl_Position = projectionMatrix * viewMatrix * w;
 }`;
const oceanFragment = `
 uniform float time;
 uniform sampler2D heights;
 uniform float sea;
 varying vec3 vWorld;
 void main(){
   vec2 p = vWorld.xz;
   float t = time;
   vec2 uv = (p + 16.) / 32.;
   float inside = step(0., uv.x) * step(uv.x, 1.) * step(0., uv.y) * step(uv.y, 1.);
   float ground = mix(-1.5, texture2D(heights, uv).r * 4. - 1.5, inside);
   float depth = sea - ground;
   float far = smoothstep(11., 30., length(p));
   float swell = sin(p.x * 1.7 + p.y * 0.6 + t) * 0.03 + sin(p.y * 2.3 - t * 1.2) * 0.025;
   vec3 shallow = vec3(0.24, 0.86, 0.82);
   vec3 mid = vec3(0.05, 0.56, 0.78);
   vec3 deep = vec3(0.02, 0.27, 0.62);
   vec3 color = mix(shallow, mid, smoothstep(0.0, 0.55, depth + swell));
   color = mix(color, deep, far);
   float band = sin(9. * depth - 2.2 * t);
   color += 0.05 * band * exp(-depth * 2.2) * (1. - far);
   float d = depth + swell;
   float foam = 1. - smoothstep(0.015, 0.075 + 0.03 * sin(2. * t + p.x), d);
   float wave = 1. - smoothstep(0.0, 0.045, abs(d - 0.16 - 0.08 * sin(t * 1.1 + p.x * 0.3 + p.y * 0.2)));
   foam += 0.55 * wave * smoothstep(-0.4, 0.6, sin(p.x * 1.3 + p.y * 1.7 + t * 1.4));
   vec2 q = vec2(p.x * .88 + p.y * .49, p.y * .88 - p.x * .49);
   float glint = sin(q.y * 4. + t * 1.3 + sin(q.x * .9 + t) * .6);
   float glow = sin(q.x * 2.4 + q.y + t) * .55 + sin(q.x * .8 - q.y * 3.1 - t) * .45;
   float sparkle = smoothstep(.975, .999, glint) * smoothstep(.75, .98, glow) * (1. - far) * smoothstep(1.4, .2, depth);
   color = mix(color, vec3(.9, 1., 1.), clamp(foam + .35 * sparkle, 0., 1.));
   gl_FragColor = vec4(color, 1.);
   #include <colorspace_fragment>
 }`;

export function Ocean() {
  const material = useRef<ShaderMaterial>(null!);
  const uniforms = useMemo(
    () => ({ time: { value: 0 }, heights: { value: heightMap }, sea: { value: SEA } }),
    [],
  );
  useFrame((_, dt) => {
    material.current.uniforms.time.value += Math.min(dt, 0.07);
  });
  return (
    <mesh position={[0, SEA, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[180, 180]} />
      <shaderMaterial ref={material} vertexShader={oceanVertex} fragmentShader={oceanFragment} uniforms={uniforms} />
    </mesh>
  );
}

const flowVertex = `
 varying vec2 vUv;
 varying vec3 vWorld;
 void main(){
   vUv = uv;
   vec4 w = modelMatrix * vec4(position, 1.);
   vWorld = w.xyz;
   gl_Position = projectionMatrix * viewMatrix * w;
 }`;
const flowFragment = `
 uniform float time;
 uniform float mode;
 varying vec2 vUv;
 varying vec3 vWorld;
 void main(){
   vec2 p = vWorld.xz;
   float across = mode < .5 ? abs(vUv.y - .5) * 2. : length(vUv - .5) * 2.;
   float along = vUv.x;
   float ripple = sin(p.x * 3.1 + time * 1.3) * sin(p.y * 2.7 - time * 1.1);
   vec3 color = mix(vec3(.25, .78, .86), vec3(.07, .45, .72), .45 + .25 * ripple);
   float streak = mode < .5
     ? smoothstep(.72, 1., sin(along * 5. - time * 4. + sin(vUv.y * 11. + along * 1.7) * 1.4))
     : smoothstep(.85, 1., sin(length(p) * 9. - time * 2.));
   color += streak * .3 * (1. - across);
   float edge = smoothstep(.7, .98, across);
   color = mix(color, vec3(.92, 1., 1.), edge * .55);
   float glint = smoothstep(.96, 1., sin(p.x * 7. + time * 2.) * sin(p.y * 6. - time * 1.7));
   color += glint * .5;
   gl_FragColor = vec4(color, .86 - edge * .2);
   #include <colorspace_fragment>
 }`;
const noiseGlsl = `
 float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
 float noise(vec2 p){
   vec2 i = floor(p), f = fract(p);
   f = f * f * (3. - 2. * f);
   return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
 }`;
// Falling sheet: streaks that stretch as the water accelerates, a bright
// curling lip at the top, white water at the foot and ragged edges.
const fallFragment = `
 uniform float time;
 uniform float veil;
 varying vec2 vUv;
 varying vec3 vWorld;
 ${noiseGlsl}
 void main(){
   float across = abs(vUv.x - .5) * 2.;
   float y = vUv.y;
   float flow = y * (1. + y * 1.4);
   float speed = mix(2.4, 3.6, veil);
   float n1 = noise(vec2(vUv.x * 13. + veil * 5., flow * 2.6 - time * speed));
   float n2 = noise(vec2(vUv.x * 29. + 7., flow * 5.5 - time * speed * 1.6));
   float streak = smoothstep(.42, .92, n1 * .62 + n2 * .48);
   vec3 deep = vec3(.16, .58, .84), light = vec3(.74, .94, 1.);
   vec3 c = mix(deep, light, streak * .85 + y * .2);
   float lip = smoothstep(.14, 0., y) * (.7 + .3 * sin(vUv.x * 40. + time * 3.));
   float base = smoothstep(.7, 1., y);
   float edge = smoothstep(.5, .95, across);
   c = mix(c, vec3(1.), clamp(lip * .75 + base * .9 + edge * .4, 0., 1.));
   float ragged = 1. - smoothstep(.72 + n2 * .2, 1., across);
   float alpha = ragged * (.62 + .3 * streak + .25 * base);
   if (veil > .5) {
     // The thin spray sheet in front: mostly streaks, mostly clear.
     alpha = ragged * (streak * .5 + base * .35) * smoothstep(0., .25, y);
     c = vec3(.92, .98, 1.);
   }
   gl_FragColor = vec4(c * 1.06, alpha);
   #include <colorspace_fragment>
 }`;
const poolFragment = `
 uniform float time;
 varying vec2 vUv;
 ${noiseGlsl}
 void main(){
   vec2 q = vUv - .5;
   float d = length(q) * 2.;
   float a = atan(q.y, q.x);
   float rings = smoothstep(.55, 1., sin(d * 16. - time * 4.5 + noise(vec2(a * 3., time)) * 2.));
   float froth = noise(vec2(a * 5. + time * .4, d * 6. - time * 1.8));
   float alpha = (1. - smoothstep(.55, 1., d)) * (.25 + rings * .35 + froth * .45) * (1. - d * .35);
   gl_FragColor = vec4(vec3(.96, 1., 1.), alpha);
   #include <colorspace_fragment>
 }`;

function ribbon(points: Vector3[], width: number, level: (s: number) => number) {
  const curve = new CatmullRomCurve3(points);
  const total = curve.getLength();
  const steps = Math.ceil(total / 0.2);
  const pos: number[] = [],
    uvs: number[] = [],
    index: number[] = [];
  for (let k = 0; k <= steps; k++) {
    const s = k / steps;
    const p = curve.getPointAt(s),
      t = curve.getTangentAt(s);
    const nx = -t.z,
      nz = t.x;
    const len = Math.hypot(nx, nz) || 1;
    const y = level(s);
    for (const side of [-1, 1]) {
      pos.push(p.x + (nx / len) * side * width, y, p.z + (nz / len) * side * width);
      uvs.push(s * total, side < 0 ? 0 : 1);
    }
    if (k) {
      const a = (k - 1) * 2;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  return g;
}

function fallGeometry(widen = 1, forward = 0) {
  const top = new Vector3(...fallTop),
    bottom = new Vector3(...fallBottom);
  const dir = new Vector3(bottom.x - top.x, 0, bottom.z - top.z).normalize();
  const side = new Vector3(-dir.z, 0, dir.x);
  const pos: number[] = [],
    uvs: number[] = [],
    index: number[] = [];
  const rows = 24;
  const reach = Math.hypot(bottom.x - top.x, bottom.z - top.z);
  for (let k = 0; k <= rows; k++) {
    const t = k / rows;
    const out = (0.12 + 0.88 * Math.sin((t * Math.PI) / 2)) * reach;
    const y = top.y + (bottom.y - top.y) * t * t * (1.2 - 0.2 * t) - 0.02;
    const w = (0.38 + 0.2 * t) * widen;
    const o = out - 0.15 + forward * (0.3 + t);
    for (const s of [-1, 1]) {
      pos.push(top.x + dir.x * o + side.x * s * w, y + forward * 0.05, top.z + dir.z * o + side.z * s * w);
      uvs.push(s < 0 ? 0 : 1, t);
    }
    if (k) {
      const a = (k - 1) * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  return g;
}

function pointsAt(count: number, at: V3) {
  const pos = new Float32Array(count * 3),
    seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos.set(at, i * 3);
    seed[i] = (i * 0.618034 + Math.random() * 0.05) % 1;
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("seed", new Float32BufferAttribute(seed, 1));
  return g;
}
// Billowing mist that rolls off the plunge pool and drifts downstream.
const mistVertex = `
 uniform float time;
 uniform float scale;
 uniform vec2 drift;
 attribute float seed;
 varying float vAlpha;
 varying float vSeed;
 void main(){
   float life = fract(time * (.16 + seed * .12) + seed * 7.);
   float a = seed * 40.;
   float spread = .25 + life * (.9 + fract(seed * 7.) * .6);
   vec3 p = position + vec3(cos(a) * spread, .05 + life * (.9 + fract(seed * 3.) * .7) - life * life * .35, sin(a) * spread);
   p.xz += drift * life * 1.1;
   vAlpha = smoothstep(0., .15, life) * pow(1. - life, 1.4) * .26;
   vSeed = seed;
   vec4 mv = modelViewMatrix * vec4(p, 1.);
   gl_PointSize = (.4 + life * 1.3) * scale / -mv.z;
   gl_Position = projectionMatrix * mv;
 }`;
const mistFragment = `
 varying float vAlpha;
 varying float vSeed;
 void main(){
   vec2 q = gl_PointCoord - .5;
   float d = length(q) * 2.;
   float lump = .5 + .5 * sin(atan(q.y, q.x) * 3. + vSeed * 30.) * .35;
   float a = (1. - smoothstep(.15 + lump * .3, 1., d)) * vAlpha;
   gl_FragColor = vec4(vec3(.95, .98, 1.), a);
   #include <colorspace_fragment>
 }`;
// Droplets thrown up from the impact.
const sprayVertex = `
 uniform float time;
 uniform float scale;
 attribute float seed;
 varying float vAlpha;
 void main(){
   float life = fract(time * (.8 + seed * .7) + seed * 13.);
   float a = seed * 61.;
   float reach = .35 + fract(seed * 11.) * .75;
   float lift = .5 + fract(seed * 5.) * .8;
   vec3 p = position + vec3(cos(a) * reach * life, lift * 4. * life * (1. - life), sin(a) * reach * life);
   vAlpha = (1. - life) * .9;
   vec4 mv = modelViewMatrix * vec4(p, 1.);
   gl_PointSize = (.05 + fract(seed * 17.) * .05) * scale / -mv.z;
   gl_Position = projectionMatrix * mv;
 }`;
const sprayFragment = `
 varying float vAlpha;
 void main(){
   float d = length(gl_PointCoord - .5) * 2.;
   gl_FragColor = vec4(vec3(1.), vAlpha * (1. - smoothstep(.3, 1., d)));
   #include <colorspace_fragment>
 }`;

export function WaterFeatures() {
  const uniforms = useMemo(() => ({ time: { value: 0 }, mode: { value: 0 } }), []);
  const disc = useMemo(() => ({ time: uniforms.time, mode: { value: 1 } }), [uniforms]);
  const fall = useMemo(() => ({ time: uniforms.time, veil: { value: 0 } }), [uniforms]);
  const veil = useMemo(() => ({ time: uniforms.time, veil: { value: 1 } }), [uniforms]);
  const mist = useMemo(() => {
    const d = new Vector3(stream[1][0] - fallBottom[0], 0, stream[1][1] - fallBottom[2]).normalize();
    return { time: uniforms.time, scale: { value: 300 }, drift: { value: [d.x, d.z] } };
  }, [uniforms]);
  const geometries = useMemo(() => {
    const streamPts = stream.map(([x, z]) => new Vector3(x, 0, z));
    const channelPts = channel.map(([x, z]) => new Vector3(x, 0, z));
    channelPts.splice(1, 0, channelPts[0].clone().lerp(channelPts[1], 0.5));
    return {
      stream: ribbon(streamPts, 0.82, streamLevel),
      channel: ribbon(channelPts, 0.42, () => SPRING_LEVEL),
      pond: new CircleGeometry(pond.r + 0.32, 40).rotateX(-Math.PI / 2),
      spring: new CircleGeometry(spring.r + 0.12, 28).rotateX(-Math.PI / 2),
      fall: fallGeometry(),
      veil: fallGeometry(1.18, 0.12),
      mist: pointsAt(70, fallBottom),
      spray: pointsAt(46, [fallBottom[0], fallBottom[1] + 0.05, fallBottom[2]]),
      pool: new CircleGeometry(1.15, 40).rotateX(-Math.PI / 2),
    };
  }, []);
  const foam = useRef<Group>(null!);
  const points = useRef<Points>(null!);
  useFrame(({ size, camera }, dt) => {
    uniforms.time.value += Math.min(dt, 0.07);
    const t = uniforms.time.value;
    foam.current.children.forEach((child, i) => {
      // Boiling white water: each puff swells, lifts and sinks on its own beat.
      const beat = (t * (0.9 + i * 0.13) + i * 0.37) % 1;
      const s = 0.55 + 0.55 * Math.sin(beat * Math.PI);
      child.scale.set(s, 0.5 * s, s);
      child.position.y = 0.02 + beat * 0.12;
    });
    const fov = "fov" in camera ? (camera.fov as number) : 30;
    mist.scale.value = size.height / (2 * Math.tan(((fov / 2) * Math.PI) / 180));
  });
  const flow = (
    <shaderMaterial
      vertexShader={flowVertex}
      fragmentShader={flowFragment}
      uniforms={uniforms} ref={shareUniforms(uniforms)}
      transparent
      depthWrite={false}
    />
  );
  return (
    <group>
      <mesh geometry={geometries.stream} renderOrder={1}>
        {flow}
      </mesh>
      <mesh geometry={geometries.channel} renderOrder={1}>
        {flow}
      </mesh>
      <mesh geometry={geometries.pond} position={[pond.c[0], -0.12, pond.c[1]]} renderOrder={1}>
        <shaderMaterial vertexShader={flowVertex} fragmentShader={flowFragment} uniforms={disc} ref={shareUniforms(disc)} transparent depthWrite={false} />
      </mesh>
      <mesh geometry={geometries.spring} position={[spring.c[0], SPRING_LEVEL, spring.c[1]]} renderOrder={1}>
        <shaderMaterial vertexShader={flowVertex} fragmentShader={flowFragment} uniforms={disc} ref={shareUniforms(disc)} transparent depthWrite={false} />
      </mesh>
      <mesh geometry={geometries.fall} renderOrder={2}>
        <shaderMaterial vertexShader={flowVertex} fragmentShader={fallFragment} uniforms={fall} ref={shareUniforms(fall)} transparent depthWrite={false} side={2} />
      </mesh>
      <mesh geometry={geometries.veil} renderOrder={3}>
        <shaderMaterial vertexShader={flowVertex} fragmentShader={fallFragment} uniforms={veil} ref={shareUniforms(veil)} transparent depthWrite={false} side={2} />
      </mesh>
      <mesh geometry={geometries.pool} position={[fallBottom[0], fallBottom[1] + 0.03, fallBottom[2]]} renderOrder={2}>
        <shaderMaterial vertexShader={flowVertex} fragmentShader={poolFragment} uniforms={uniforms} ref={shareUniforms(uniforms)} transparent depthWrite={false} />
      </mesh>
      <group ref={foam} position={fallBottom}>
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <mesh key={i} position={[Math.sin(i * 2.4) * (0.18 + (i % 3) * 0.12), 0.05, Math.cos(i * 2.4) * (0.18 + (i % 3) * 0.12)]}>
            <icosahedronGeometry args={[0.2, 1]} />
            <meshStandardMaterial color="#ffffff" roughness={0.5} emissive="#e6faff" emissiveIntensity={0.7} transparent opacity={0.82} depthWrite={false} />
          </mesh>
        ))}
      </group>
      <points ref={points} geometry={geometries.mist} frustumCulled={false} renderOrder={4}>
        <shaderMaterial vertexShader={mistVertex} fragmentShader={mistFragment} uniforms={mist} ref={shareUniforms(mist)} transparent depthWrite={false} />
      </points>
      <points geometry={geometries.spray} frustumCulled={false} renderOrder={4}>
        <shaderMaterial vertexShader={sprayVertex} fragmentShader={sprayFragment} uniforms={mist} ref={shareUniforms(mist)} transparent depthWrite={false} blending={AdditiveBlending} />
      </points>
    </group>
  );
}
