import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import {
  BufferGeometry,
  Color,
  ConeGeometry,
  Float32BufferAttribute,
  AmbientLight,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  AdditiveBlending,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  Object3D,
  Vector3,
  type WebGLProgramParametersWithUniforms,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Builder, type V3 } from "./geo";
import { houses, houseToWorld } from "./buildings";
import {
  bushes,
  decor,
  flowers,
  ground,
  groundAt,
  halos,
  lamps,
  pond,
  sites,
  stream,
  trees,
  tufts,
  well,
} from "./village";
import { Ocean, WaterFeatures } from "./Ocean";
import Sky from "./Sky";
import { sky, updateSky } from "./daylight";
import { Halos, LightBurst, Motes, Smoke, shareUniforms, type Glow } from "./fx";
import { cutaway, injectCut } from "./cutaway";
import { sound } from "./audio";

const wind = { uTime: { value: 0 }, uPlayer: { value: new Vector3(0, -50, 0) } };
function windMaterial(material: MeshStandardMaterial, mode: "sway" | "grass") {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uTime = wind.uTime;
    shader.uniforms.uPlayer = wind.uPlayer;
    shader.vertexShader = "uniform float uTime;\nuniform vec3 uPlayer;\n" + shader.vertexShader;
    if (mode === "sway") {
      injectCut(shader);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float sway;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
           float ph = position.x * .35 + position.z * .27;
           transformed.x += sway * (sin(uTime * 1.6 + ph) * .06 + sin(uTime * 3.3 + ph * 2.) * .015);
           transformed.z += sway * cos(uTime * 1.25 + ph) * .045;`,
        );
    } else {
      shader.vertexShader = shader.vertexShader.replace(
        "#include <project_vertex>",
        `vec4 mvPosition = vec4(transformed, 1.);
         #ifdef USE_INSTANCING
           mvPosition = instanceMatrix * mvPosition;
         #endif
         float hh = clamp(position.y / .38, 0., 1.);
         mvPosition.x += sin(uTime * 2.1 + mvPosition.x * .6 + mvPosition.z * .4) * .06 * hh;
         mvPosition.z += cos(uTime * 1.7 + mvPosition.x * .35) * .045 * hh;
         vec2 dd = mvPosition.xz - uPlayer.xz;
         float kk = smoothstep(1.05, .2, length(dd)) * hh * step(abs(mvPosition.y - uPlayer.y), 1.5);
         mvPosition.xz += normalize(dd + 1e-4) * kk * .38;
         mvPosition.y -= kk * .14;
         mvPosition = modelViewMatrix * mvPosition;
         gl_Position = projectionMatrix * mvPosition;`,
      );
    }
  };
  material.customProgramCacheKey = () => "wind-" + mode;
  return material;
}

/* ------------------------------ Houses ------------------------------ */
const solidMaterial = () =>
  cutaway(new MeshStandardMaterial({ vertexColors: true, roughness: 0.78, emissive: "#ffe0a8", emissiveIntensity: 0 }));
// The raycaster also hits hidden objects: the village stays in the scene
// (hidden) while a room is shown, and must not swallow the room's clicks.
function shown(o: Object3D | null) {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
}

function House({
  index,
  hover,
  doors,
  onHover,
  onSelect,
  model,
}: {
  index: number;
  hover: boolean;
  model?: ReactNode;
  doors: RefObject<number[]>;
  onHover: (index: number) => void;
  onSelect: (index: number) => void;
}) {
  const site = sites[index];
  const house = houses[index];
  const door = useRef<Group>(null!);
  const body = useRef<Group>(null!);
  const spins = useRef<(Group | null)[]>([]);
  const materials = useMemo(
    () => ({
      solid: solidMaterial(),
      glow: cutaway(new MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
      doorGlow: cutaway(new MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
      leaf: cutaway(new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })),
      spin: cutaway(new MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })),
      sail: cutaway(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: DoubleSide })),
    }),
    [],
  );
  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials]);
  useFrame(({ clock }, dt) => {
    const open = doors.current[index];
    if (door.current) door.current.rotation.y += (-open * 1.75 - door.current.rotation.y) * (1 - Math.exp(-7 * dt));
    // The doorway flares white-hot as the leaf swings out.
    const flare = Math.min(1, Math.abs(door.current?.rotation.y ?? 0) / 1.2);
    materials.doorGlow.color.setScalar(1 + flare * 3.2);
    house.spins.forEach((s, i) => {
      const g = spins.current[i];
      if (g) g.rotation.z += s.speed * dt;
    });
    if (house.ship) {
      const t = clock.elapsedTime;
      body.current.position.y = Math.sin(t * 1.1) * 0.05;
      body.current.rotation.x = Math.sin(t * 0.9) * 0.035;
    }
    // Windows burn brighter as night falls.
    materials.glow.color.setScalar(0.85 + 1.25 * sky.night.value);
    const glow = materials.solid;
    glow.emissiveIntensity += ((hover ? 0.22 : 0) - glow.emissiveIntensity) * (1 - Math.exp(-12 * dt));
  });
  return (
    <group
      position={[site.x, site.base, site.z]}
      rotation={[0, site.yaw, 0]}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        if (!shown(e.eventObject)) return;
        e.stopPropagation();
        onHover(index);
      }}
      onPointerOut={() => onHover(-1)}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (!shown(e.eventObject)) return;
        e.stopPropagation();
        onSelect(index);
      }}
    >
      {model}
      <group ref={body} visible={!model}>
        <mesh geometry={house.solid} material={materials.solid} castShadow receiveShadow dispose={null} />
        <mesh geometry={house.glow} material={materials.glow} dispose={null} />
        {house.doorGlow && <mesh geometry={house.doorGlow} material={materials.doorGlow} dispose={null} />}
        {house.sail && <mesh geometry={house.sail} material={materials.sail} castShadow dispose={null} />}
        {house.door && (
          <group ref={door} position={[-house.doorW / 2, house.sill, house.doorZ]}>
            <mesh geometry={house.door} material={materials.leaf} castShadow dispose={null} />
          </group>
        )}
        {house.spins.map((s, i) => (
          <group key={i} position={s.at} rotation={[0, s.yaw, 0]}>
            <group ref={(g) => void (spins.current[i] = g)}>
              <mesh geometry={s.geometry} material={materials.spin} castShadow dispose={null} />
            </group>
          </group>
        ))}
      </group>
      {house.door && (
        <group position={[0, house.sill, house.doorZ + 0.03]}>
          <LightBurst width={house.doorW} height={house.doorH} open={() => doors.current[index]} />
        </group>
      )}
      {hover && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, house.ship ? 0.04 : 0.06, 0]}>
          <ringGeometry args={house.ship ? [2.55, 2.7, 64] : [2.25, 2.4, 56]} />
          <meshBasicMaterial color="#fff2a0" transparent opacity={0.9} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

/* ------------------------------ Foliage ----------------------------- */
function Grass() {
  const mesh = useRef<InstancedMesh>(null!);
  const { geometry, material } = useMemo(() => {
    const blades = [0, 1, 2].map((k) => {
      const a = (k / 3) * Math.PI * 2;
      return new ConeGeometry(0.045, 0.38 - k * 0.06, 3)
        .rotateZ(0.25 * Math.cos(a))
        .rotateX(0.25 * Math.sin(a))
        .translate(Math.sin(a) * 0.06, 0.18 - k * 0.03, Math.cos(a) * 0.06);
    });
    const g = mergeGeometries(blades);
    const m = windMaterial(new MeshStandardMaterial({ color: "#ffffff", roughness: 0.9 }), "grass");
    return { geometry: g, material: m };
  }, []);
  useLayoutEffect(() => {
    const o = new Object3D();
    const c = new Color();
    tufts.forEach((t, i) => {
      o.position.set(t.x, t.y - 0.02, t.z);
      o.rotation.set(0, t.rot, 0);
      o.scale.setScalar(t.s);
      o.updateMatrix();
      mesh.current.setMatrixAt(i, o.matrix);
      mesh.current.setColorAt(i, c.set(t.y > 1.5 ? "#8fd05a" : "#5fb348").lerp(c.clone().set("#b9dd62"), t.tint * 0.6));
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, []);
  return <instancedMesh ref={mesh} args={[geometry, material, tufts.length]} receiveShadow />;
}

function Flowers() {
  const mesh = useRef<InstancedMesh>(null!);
  useLayoutEffect(() => {
    const m = new Matrix4();
    const c = new Color();
    flowers.forEach((f, i) => {
      m.makeTranslation(f.x, f.y + 0.1, f.z);
      mesh.current.setMatrixAt(i, m);
      mesh.current.setColorAt(i, c.set(f.color));
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, []);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, flowers.length]}>
      <icosahedronGeometry args={[0.065, 0]} />
      <meshStandardMaterial roughness={0.6} emissive="#ffffff" emissiveIntensity={0.08} />
    </instancedMesh>
  );
}

const bushMaterial = cutaway(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
function Bushes({ player, moving }: { player: RefObject<Vector3>; moving: RefObject<number> }) {
  const mesh = useRef<InstancedMesh>(null!);
  const state = useMemo(() => bushes.map(() => ({ wobble: 0, phase: Math.random() * 6, cooldown: 0, inside: false })), []);
  const geometry = useMemo(() => {
    const b = new Builder();
    b.ball([0, 0.45, 0], [0.75, 0.6, 0.75], "#3f9a48", undefined, [10, 7]);
    b.ball([0.42, 0.35, 0.15], [0.5, 0.45, 0.5], "#56b04c", undefined, [9, 6]);
    b.ball([-0.38, 0.32, -0.12], [0.52, 0.42, 0.5], "#4aa54a", undefined, [9, 6]);
    b.ball([0.05, 0.75, 0.1], [0.42, 0.38, 0.42], "#6cc052", undefined, [9, 6]);
    for (let k = 0; k < 5; k++) {
      const a = k * 1.3;
      b.ball([Math.sin(a) * 0.6, 0.5 + (k % 2) * 0.25, Math.cos(a) * 0.6], [0.08, 0.08, 0.08], k % 2 ? "#fff1f5" : "#ff7aa8", undefined, [6, 4]);
    }
    return b.finish()!;
  }, []);
  const temp = useMemo(() => ({ o: new Object3D() }), []);
  useFrame((_, frameDt) => {
    const dt = Math.min(frameDt, 0.05);
    const p = player.current;
    const t = performance.now() / 1000;
    bushes.forEach((bush, i) => {
      const s = state[i];
      const d = Math.hypot(p.x - bush.x, p.z - bush.z);
      const inside = d < bush.s * 1.9 + 0.35 && Math.abs(p.y - bush.y) < 1.2;
      s.cooldown -= dt;
      if (inside && moving.current && s.cooldown <= 0) {
        s.wobble = 1;
        s.cooldown = 0.45;
        sound.rustle(0.8 + Math.random() * 0.4);
      }
      s.wobble *= Math.exp(-3.2 * dt);
      const w = s.wobble;
      const o = temp.o;
      o.position.set(bush.x, bush.y - 0.05, bush.z);
      o.rotation.set(Math.sin(t * 21 + s.phase) * 0.12 * w, bush.rot, Math.cos(t * 17 + s.phase) * 0.12 * w);
      const breathe = 1 + Math.sin(t * 1.3 + s.phase) * 0.015;
      o.scale.set(bush.s * 1.9 * (1 + w * 0.08 * Math.sin(t * 25)), bush.s * 1.9 * breathe * (1 - w * 0.1), bush.s * 1.9 * (1 + w * 0.08 * Math.cos(t * 25)));
      o.updateMatrix();
      mesh.current.setMatrixAt(i, o.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  useLayoutEffect(() => mesh.current.computeBoundingSphere(), []);
  return (
    <instancedMesh ref={mesh} args={[geometry, bushMaterial, bushes.length]} castShadow receiveShadow frustumCulled={false} />
  );
}

/* ---------------------------- Mail pigeons ---------------------------- */
export function buildPigeon(perched = false) {
  const body = new Builder();
  const white = "#fffbef", silver = "#a3b4cf", ink = "#394663";
  body.ball([0, 0, 0], [0.16, 0.16, 0.27], "#dce6f1", [-0.27, 0, 0]);
  body.ball([0, 0.09, 0.13], [0.145, 0.18, 0.14], "#477f88");
  body.ball([0, 0.135, 0.15], [0.14, 0.135, 0.125], "#746391");
  body.ball([0, 0.23, 0.17], [0.144, 0.143, 0.15], "#627494");
  body.cone([0, 0.205, 0.338], 0.047, 0.112, "#ef9658", 7, [1.8, 0, 0]);
  body.ball([0, 0.24, 0.31], [0.033, 0.024, 0.035], white);
  for (const side of [-1, 1]) {
    body.ball([side * 0.115, 0.25, 0.235], [0.035, 0.04, 0.04], "#ffbf5c");
    body.ball([side * 0.129, 0.25, 0.243], [0.026, 0.03, 0.03], "#172437");
    body.ball([side * 0.145, 0.265, 0.252], [0.009, 0.009, 0.009], white);
    if (perched) {
      body.ball([side * 0.115, 0.02, -0.08], [0.078, 0.124, 0.24], silver, [-0.3, 0, 0]);
      for (const z of [-0.19, -0.125])
        body.ball([side * 0.166, -0.01, z], [0.02, 0.094, 0.018], ink, [-0.5, 0, 0]);
      body.cyl([side * 0.065, -0.175, 0], 0.014, 0.014, 0.115, "#e47a63", 6);
      body.ball([side * 0.065, -0.222, 0.025], [0.037, 0.016, 0.073], "#e47a63");
    }
  }
  for (const i of [-1, 0, 1])
    body.ball([i * 0.055, -0.066, -0.3], [0.06, 0.026, 0.15], ink, [-0.1, -i * 0.22, 0]);

  // Red strap and a sealed letter on the breast.
  body.torus([0, 0.068, 0.11], 0.158, 0.02, "#c53535", Math.PI * 2, [Math.PI / 2, 0, 0]);
  body.box([0, 0, 0.269], [0.23, 0.147, 0.026], white);
  for (const side of [-1, 1])
    body.box([side * 0.055, 0.039, 0.285], [0.13, 0.009, 0.006], "#b4844e", [0, 0, side * 0.55]);
  body.cyl([0, 0.005, 0.293], 0.032, 0.032, 0.016, "#d7382f", 10, [Math.PI / 2, 0, 0]);

  // Mirror the flight feathers at the shoulders.
  const wing = new Builder();
  const panel = (color: string, ...points: V3[]) => {
    const face = new BufferGeometry();
    face.setAttribute("position", new Float32BufferAttribute(points.flat(), 3));
    face.computeVertexNormals();
    wing.push(face, [0, 0, 0], color);
  };
  const front: V3 = [0, 0, 0.15], back: V3 = [0, 0, -0.17];
  const wrist: V3 = [0.45, 0.15, 0.2], elbow: V3 = [0.36, 0.09, -0.1];
  const outer: V3 = [0.68, 0.09, 0.08], inner: V3 = [0.57, 0.048, -0.11];
  const fringe: V3 = [0.34, 0.06, -0.18];
  panel(silver, front, wrist, elbow, front, elbow, back);
  panel("#a6bdcf", wrist, outer, elbow, elbow, outer, inner);
  const edge: V3 = [0.58, 0.025, -0.17];
  panel(white, back, elbow, fringe, fringe, elbow, inner, fringe, inner, edge);
  const tips: V3[] = [
    outer, [0.79, 0, -0.11], [0.81, 0, -0.12], [0.75, -0.02, -0.21],
    [0.71, 0, -0.15], [0.76, -0.03, -0.22], edge,
  ];
  for (let i = 1; i < tips.length; i++) panel(ink, inner, tips[i - 1], tips[i]);
  return { body: body.finish()!, wing: wing.finish()! };
}

function Pigeons() {
  const group = useRef<Group>(null!);
  const { body, wing } = useMemo(buildPigeon, []);
  const birds = useMemo(
    () => [
      { r: 15, h: 7.5, speed: 0.16, phase: 0 },
      { r: 17, h: 8.5, speed: -0.13, phase: 2 },
      { r: 14, h: 6.8, speed: 0.19, phase: 4.2 },
    ],
    [],
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    group.current.children.forEach((bird, i) => {
      const b = birds[i];
      const a = t * b.speed + b.phase;
      bird.position.set(Math.sin(a) * b.r, b.h + Math.sin(t * 0.7 + i) * 0.4, Math.cos(a) * b.r);
      bird.rotation.set(0, a + (b.speed > 0 ? Math.PI / 2 : -Math.PI / 2), Math.sign(b.speed) * -0.25);
      const beat = Math.max(0, Math.sin(t * 1.6 + i * 2));
      const flap = Math.sin(t * 15 + i * 2) * (0.06 + 0.48 * beat);
      bird.children[1].rotation.z = -flap;
      bird.children[2].rotation.z = flap;
    });
  });
  return (
    <group ref={group}>
      {birds.map((_, i) => (
        <group key={i}>
          <mesh geometry={body}>
            <meshStandardMaterial vertexColors flatShading />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} geometry={wing} position={[s * 0.065, 0.055, 0]} scale-x={s}>
              <meshStandardMaterial vertexColors flatShading side={DoubleSide} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/* ------------------------------ Scene ------------------------------- */
const houseGlows: Glow[] = houses.flatMap((h, i) =>
  h.halos.map((g) => ({ at: houseToWorld(i, g.at), color: g.color, size: g.size, flicker: 0.1 })),
);
const villageGlows: Glow[] = [
  ...halos.map((h) => ({ at: [h.x, h.y, h.z] as [number, number, number], color: h.color, size: h.size, flicker: h.flicker })),
  ...houseGlows,
];
const smokeSources = houses.flatMap((h, i) => h.smoke.map((s) => houseToWorld(i, s)));
const fireflies = (() => {
  const out: [number, number, number][] = [];
  for (let k = 0; k < 18; k++) {
    const a = k * 2.4;
    out.push([pond.c[0] + Math.sin(a) * (1.6 + (k % 3) * 0.5), 0.5 + (k % 4) * 0.25, pond.c[1] + Math.cos(a) * (1.6 + (k % 3) * 0.5)]);
  }
  for (let k = 0; k < 14; k++) {
    const p = stream[1 + (k % 4)];
    out.push([p[0] + Math.sin(k * 3) * 1.2, 0.5 + (k % 3) * 0.3, p[1] + Math.cos(k * 3) * 1.2]);
  }
  trees.slice(0, 16).forEach((t, k) => out.push([t.x + Math.sin(k) * 0.8, 1.2 + (k % 3) * 0.5 + t.s, t.z + Math.cos(k) * 0.8]));
  return out;
})();
const ffColors = ["#fff3a0", "#d9ff8a", "#ffe08a"];
const wellMaterial = cutaway(new MeshStandardMaterial({
  vertexColors: true, map: well.texture, roughness: 0.9, emissive: "#231812",
}));
const propsMaterial = cutaway(new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
const decorGlowMaterial = cutaway(new MeshBasicMaterial({ vertexColors: true, toneMapped: false }));

/* ---------------------------- Night lights --------------------------- *
 * After dark the lamps throw warm pools on the paths, doorways spill light
 * onto their steps, and a handful of real lights pick out the plaza and pier.
 * ---------------------------------------------------------------------- */
const poolVertex = `
 attribute vec3 tint;
 varying vec2 vUv;
 varying vec3 vTint;
 void main(){
   vUv = uv;
   vTint = tint;
   gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
 }`;
const poolFragment = `
 uniform float level;
 uniform float time;
 varying vec2 vUv;
 varying vec3 vTint;
 void main(){
   float d = length(vUv - .5) * 2.;
   float a = pow(clamp(1. - d, 0., 1.), 2.2) * level;
   a *= .93 + .07 * sin(time * 7. + vTint.r * 40.);
   gl_FragColor = vec4(vTint * a, a);
   #include <colorspace_fragment>
 }`;
const pools = (() => {
  const spots: { x: number; y: number; z: number; r: number; color: string }[] = [
    ...lamps.map((l) => ({ x: l.x, y: l.ground, z: l.z, r: 2.3, color: "#ff9a3c" })),
    ...sites
      .filter((site) => !site.water)
      .map((site) => ({ x: site.frontX, y: groundAt(site.frontX, site.frontZ), z: site.frontZ, r: 2.6, color: "#ffb45a" })),
  ];
  const pos: number[] = [],
    uv: number[] = [],
    tint: number[] = [],
    index: number[] = [];
  const c = new Color();
  spots.forEach((p, i) => {
    c.set(p.color);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      pos.push(p.x + (u - 0.5) * p.r * 2, p.y + 0.05, p.z + (v - 0.5) * p.r * 2);
      uv.push(u, v);
      tint.push(c.r, c.g, c.b);
    }
    index.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2);
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setAttribute("tint", new Float32BufferAttribute(tint, 3));
  g.setIndex(index);
  return g;
})();
// A few lamps, spread over the island, cast real light.
const litLamps = (() => {
  const picked = [lamps.reduce((best, l) => (Math.hypot(l.x, l.z) < Math.hypot(best.x, best.z) ? l : best), lamps[0])];
  while (picked.length < Math.min(5, lamps.length)) {
    let far = lamps[0],
      farD = -1;
    for (const l of lamps) {
      const d = Math.min(...picked.map((p) => Math.hypot(p.x - l.x, p.z - l.z)));
      if (d > farD) {
        far = l;
        farD = d;
      }
    }
    picked.push(far);
  }
  return picked.filter(Boolean);
})();
function NightLights() {
  const lights = useRef<(PointLight | null)[]>([]);
  const uniforms = useMemo(() => ({ level: { value: 0 }, time: { value: 0 } }), []);
  useFrame(({ clock }) => {
    const night = sky.night.value;
    uniforms.level.value = 0.66 * night;
    uniforms.time.value = clock.elapsedTime;
    decorGlowMaterial.color.setScalar(0.85 + 1.15 * night);
    lights.current.forEach((light, i) => {
      if (light) light.intensity = night * (9 + Math.sin(clock.elapsedTime * 6 + i * 2) * 0.6);
    });
  });
  return (
    <>
      <mesh geometry={pools} renderOrder={1} dispose={null}>
        <shaderMaterial
          vertexShader={poolVertex}
          fragmentShader={poolFragment}
          uniforms={uniforms}
          ref={shareUniforms(uniforms)}
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>
      {litLamps.map((l, i) => (
        <pointLight
          key={i}
          ref={(light) => {
            lights.current[i] = light;
          }}
          position={[l.x, l.y - 0.1, l.z]}
          color="#ffad55"
          intensity={0}
          distance={6.5}
          decay={1.5}
        />
      ))}
    </>
  );
}

// One warm light that sits in whichever doorway is open.
function DoorLight({ doors }: { doors: RefObject<number[]> }) {
  const light = useRef<PointLight>(null!);
  const spots = useMemo(
    () => houses.map((h, i) => new Vector3(...houseToWorld(i, [0, h.sill + h.doorH * 0.5, h.doorZ + 0.7]))),
    [],
  );
  useFrame((_, dt) => {
    let best = -1,
      open = 0;
    doors.current.forEach((v, i) => {
      if (v > open && houses[i].door) {
        open = v;
        best = i;
      }
    });
    const l = light.current;
    if (best >= 0) l.position.copy(spots[best]);
    l.intensity += (open * 9 - l.intensity) * (1 - Math.exp(-5 * dt));
  });
  return <pointLight ref={light} color="#ffb45a" intensity={0} distance={6} decay={1.6} />;
}

export default function Village({
  hover,
  doors,
  player,
  moving,
  onHover,
  onSelect,
  onGround,
  rich,
  models,
}: {
  models?: ReactNode[];
  hover: number;
  doors: RefObject<number[]>;
  player: RefObject<Vector3>;
  moving: RefObject<number>;
  onHover: (index: number) => void;
  onSelect: (index: number) => void;
  onGround: (e: ThreeEvent<MouseEvent>) => void;
  rich: boolean;
}) {
  const sun = useRef<DirectionalLight>(null!);
  const fill = useRef<DirectionalLight>(null!);
  const hemi = useRef<HemisphereLight>(null!);
  const ambient = useRef<AmbientLight>(null!);
  const foliageMaterial = useMemo(
    () => windMaterial(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), "sway"),
    [],
  );
  useEffect(() => () => foliageMaterial.dispose(), [foliageMaterial]);
  useLayoutEffect(() => {
    sun.current.target.position.set(0, 0, 0);
    sun.current.target.updateMatrixWorld();
  }, []);
  const clock = useRef(0);
  useFrame((_, dt) => {
    wind.uTime.value += Math.min(dt, 0.1);
    wind.uPlayer.value.copy(player.current);
    // Follow Hanoi time: re-read the clock every few seconds and relight.
    clock.current -= dt;
    if (clock.current > 0) return;
    clock.current = 5;
    updateSky();
    sun.current.position.copy(sky.light);
    sun.current.color.copy(sky.sun.value);
    sun.current.intensity = sky.sunIntensity;
    fill.current.color.copy(sky.fill.value);
    fill.current.intensity = sky.fillIntensity;
    hemi.current.color.copy(sky.sky.value);
    hemi.current.groundColor.copy(sky.soil.value);
    hemi.current.intensity = sky.hemiIntensity;
    ambient.current.intensity = sky.ambientIntensity;
  });
  return (
    <group>
      <Sky />
      <hemisphereLight ref={hemi} intensity={1.05} color="#cfe9ff" groundColor="#6b8a4a" />
      <ambientLight ref={ambient} intensity={0.18} color="#ffe9d0" />
      <directionalLight
        ref={sun}
        position={sky.light.toArray()}
        color="#ffe2b8"
        intensity={2.5}
        castShadow
        shadow-mapSize={rich ? [2048, 2048] : [1024, 1024]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.035}
        shadow-camera-left={-17}
        shadow-camera-right={17}
        shadow-camera-top={17}
        shadow-camera-bottom={-17}
        shadow-camera-near={1}
        shadow-camera-far={45}
      />
      <directionalLight ref={fill} position={[10, 6, -12]} color="#9fc8ff" intensity={0.55} />
      <Ocean rich={rich} />
      <mesh geometry={ground} receiveShadow castShadow onClick={onGround} dispose={null}>
        <meshStandardMaterial vertexColors roughness={0.95} />
      </mesh>
      <WaterFeatures />
      <mesh position={well.at} rotation={[0, well.yaw, 0]} geometry={well.geometry} material={wellMaterial} castShadow receiveShadow dispose={null} />
      <mesh geometry={decor.props} material={propsMaterial} castShadow receiveShadow dispose={null} />
      <mesh geometry={decor.foliage} material={foliageMaterial} castShadow receiveShadow dispose={null} />
      <mesh geometry={decor.glow} material={decorGlowMaterial} dispose={null} />
      <Grass />
      <Flowers />
      <Bushes player={player} moving={moving} />
      {sites.map((_, i) => (
        <House key={i} index={i} hover={hover === i} doors={doors} onHover={onHover} onSelect={onSelect} model={models?.[i]} />
      ))}
      <DoorLight doors={doors} />
      <NightLights />
      <Pigeons />
      <Smoke sources={smokeSources} />
      <Halos glows={villageGlows} boost={0.7} nightly />
      <Motes positions={fireflies} colors={ffColors} size={0.16} nightly />
    </group>
  );
}
