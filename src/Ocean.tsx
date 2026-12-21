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
   float sparkle = smoothstep(.97, .999, glint) * smoothstep(.7, .98, glow) * (1. - far * .85);
   color = mix(color, vec3(.9, 1., 1.), clamp(foam + .5 * sparkle, 0., 1.));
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
const fallFragment = `
 uniform float time;
 varying vec2 vUv;
 varying vec3 vWorld;
 void main(){
   float across = abs(vUv.x - .5) * 2.;
   float n = sin(vUv.x * 23.) * .5 + sin(vUv.x * 57. + 1.3) * .5;
   float streak = fract(vUv.y * 2.6 - time * 1.9 + n * .25);
   float lines = smoothstep(.55, 1., streak);
   vec3 color = mix(vec3(.38, .82, .95), vec3(.95, 1., 1.), lines * .75 + vUv.y * vUv.y * .5);
   float alpha = (1. - smoothstep(.75, 1., across)) * (.72 + .28 * lines);
   gl_FragColor = vec4(color * 1.08, alpha);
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

function fallGeometry() {
  const top = new Vector3(...fallTop),
    bottom = new Vector3(...fallBottom);
  const dir = new Vector3(bottom.x - top.x, 0, bottom.z - top.z).normalize();
  const side = new Vector3(-dir.z, 0, dir.x);
  const pos: number[] = [],
    uvs: number[] = [],
    index: number[] = [];
  const rows = 16;
  const reach = Math.hypot(bottom.x - top.x, bottom.z - top.z);
  for (let k = 0; k <= rows; k++) {
    const t = k / rows;
    const out = (0.12 + 0.88 * Math.sin((t * Math.PI) / 2)) * reach;
    const y = top.y + (bottom.y - top.y) * t * t * (1.2 - 0.2 * t) - 0.02;
    const w = 0.38 + 0.16 * t;
    for (const s of [-1, 1]) {
      pos.push(top.x + dir.x * (out - 0.15) + side.x * s * w, y, top.z + dir.z * (out - 0.15) + side.z * s * w);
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

function mistGeometry() {
  const count = 40;
  const pos = new Float32Array(count * 3),
    seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos.set([fallBottom[0], fallBottom[1], fallBottom[2]], i * 3);
    seed[i] = Math.random();
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("seed", new Float32BufferAttribute(seed, 1));
  return g;
}
const mistVertex = `
 uniform float time;
 uniform float scale;
 attribute float seed;
 varying float vAlpha;
 void main(){
   float life = fract(time * (.35 + seed * .25) + seed * 7.);
   float a = seed * 40.;
   vec3 p = position + vec3(cos(a) * (.2 + life * .7), life * 1.1, sin(a) * (.2 + life * .7));
   vAlpha = (1. - life) * smoothstep(0., .15, life) * .5;
   vec4 mv = modelViewMatrix * vec4(p, 1.);
   gl_PointSize = (.3 + life * .9) * scale / -mv.z;
   gl_Position = projectionMatrix * mv;
 }`;
const mistFragment = `
 varying float vAlpha;
 void main(){
   float d = length(gl_PointCoord - .5);
   gl_FragColor = vec4(vec3(1.), vAlpha * (1. - smoothstep(.2, .5, d)));
 }`;

export function WaterFeatures() {
  const uniforms = useMemo(() => ({ time: { value: 0 }, mode: { value: 0 } }), []);
  const disc = useMemo(() => ({ time: uniforms.time, mode: { value: 1 } }), [uniforms]);
  const fall = useMemo(() => ({ time: uniforms.time }), [uniforms]);
  const mist = useMemo(() => ({ time: uniforms.time, scale: { value: 300 } }), [uniforms]);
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
      mist: mistGeometry(),
    };
  }, []);
  const foam = useRef<Group>(null!);
  const points = useRef<Points>(null!);
  useFrame(({ size, camera }, dt) => {
    uniforms.time.value += Math.min(dt, 0.07);
    const t = uniforms.time.value;
    foam.current.children.forEach((child, i) => {
      const s = 0.8 + 0.25 * Math.sin(t * 6 + i * 1.7);
      child.scale.set(s, 0.55 * s, s);
    });
    const fov = "fov" in camera ? (camera.fov as number) : 30;
    mist.scale.value = size.height / (2 * Math.tan(((fov / 2) * Math.PI) / 180));
  });
  const flow = (
    <shaderMaterial
      vertexShader={flowVertex}
      fragmentShader={flowFragment}
      uniforms={uniforms}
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
        <shaderMaterial vertexShader={flowVertex} fragmentShader={flowFragment} uniforms={disc} transparent depthWrite={false} />
      </mesh>
      <mesh geometry={geometries.spring} position={[spring.c[0], SPRING_LEVEL, spring.c[1]]} renderOrder={1}>
        <shaderMaterial vertexShader={flowVertex} fragmentShader={flowFragment} uniforms={disc} transparent depthWrite={false} />
      </mesh>
      <mesh geometry={geometries.fall} renderOrder={2}>
        <shaderMaterial vertexShader={flowVertex} fragmentShader={fallFragment} uniforms={fall} transparent depthWrite={false} side={2} />
      </mesh>
      <group ref={foam} position={fallBottom}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} position={[Math.sin(i * 2.4) * 0.3, 0.05, Math.cos(i * 2.4) * 0.3]}>
            <sphereGeometry args={[0.22, 10, 7]} />
            <meshStandardMaterial color="#f4ffff" roughness={0.4} transparent opacity={0.85} />
          </mesh>
        ))}
      </group>
      <points ref={points} geometry={geometries.mist} frustumCulled={false}>
        <shaderMaterial
          vertexShader={mistVertex}
          fragmentShader={mistFragment}
          uniforms={mist}
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </points>
    </group>
  );
}
