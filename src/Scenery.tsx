import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import {
  BufferGeometry,
  Color,
  ConeGeometry,
  Float32BufferAttribute,
  DirectionalLight,
  DoubleSide,
  Group,
  IcosahedronGeometry,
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
import { Builder } from "./geo";
import { houses, houseToWorld } from "./buildings";
import {
  berth,
  bushes,
  decor,
  flowers,
  ground,
  halos,
  pier,
  pond,
  sites,
  stream,
  toWorld,
  trees,
  tufts,
} from "./village";
import { Ocean, WaterFeatures } from "./Ocean";
import { Halos, LightBurst, Motes, Smoke, type Glow } from "./fx";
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
      body.current.rotation.z = Math.sin(t * 0.7 + 1) * 0.02;
    }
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

/* --------------------------- Boat and gulls ------------------------- */
const bezier = (a: number[], b: number[], c: number[], d: number[], t: number) =>
  a.map((_, i) => {
    const u = 1 - t;
    return u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i];
  });
const W = (u: number, v: number) => toWorld(u, v);
// The fishing boat runs in to the far side of the pier head and backs out again.
const bv = pier.v + pier.half + 0.82;
const route = {
  inbound: [W(26, 0), W(19, -2.5), W(16.5, bv), [berth.x, berth.z]],
  outbound: [[berth.x, berth.z], W(16.5, bv), W(18, -2.5), W(26, 2)],
};
const CYCLE = 30;
const TAU = Math.PI * 2;
function Boat() {
  const boat = useRef<Group>(null!);
  const sail = useRef<Group>(null!);
  const wake = useRef<Group>(null!);
  const last = useRef({ phase: 0, yaw: berth.yaw, x: 0, z: 0 });
  const geometry = useMemo(() => {
    const b = new Builder();
    b.push(
      new IcosahedronGeometry(1, 2).scale(0.72, 0.42, 1.55),
      [0, 0, 0],
      "#8a4b2b",
    );
    b.box([0, 0.02, 0], [1.38, 0.08, 2.9], "#c98d58");
    b.box([0, 0.12, 0], [1.46, 0.1, 3.0], "#3c7be0");
    b.box([0, 0.38, -0.85], [0.9, 0.55, 0.9], "#f2e6c8");
    b.box([0, 0.7, -0.85], [1.05, 0.08, 1.05], "#c0563f", [0, 0, 0]);
    b.cyl([0, 1.45, 0.25], 0.05, 0.06, 2.8, "#6a3f2a", 8);
    b.box([0, 0.68, -0.4], [0.06, 0.06, 1.4], "#6a3f2a");
    b.box([0, 2.95, 0.25], [0.02, 0.18, 0.32], "#ff5350");
    b.cyl([0, 0.3, -1.45], 0.06, 0.06, 0.3, "#3b3540", 6);
    for (const s of [-1, 1]) b.torus([s * 0.74, 0.0, 0.6], 0.16, 0.05, "#fff4e0", Math.PI * 2, [0, Math.PI / 2, 0], [5, 12]);
    return b.finish()!;
  }, []);
  const sailGeometry = useMemo(() => {
    // A billowed triangular sail: a bent grid trailing aft of the mast.
    const pts: number[] = [];
    const rows = 8,
      cols = 4,
      height = 2.2,
      foot = 1.3;
    const v = (x: number, y: number) => {
      const width = Math.max(0.01, (1 - y / height) * foot);
      return [Math.sin((x / width) * Math.PI) * 0.25 * (1 - y / height), y, -x];
    };
    for (let r = 0; r < rows; r++) {
      const y0 = (r / rows) * height,
        y1 = ((r + 1) / rows) * height;
      const w0 = (1 - r / rows) * foot,
        w1 = (1 - (r + 1) / rows) * foot;
      for (let c = 0; c < cols; c++) {
        const a0 = (c / cols) * w0,
          b0 = ((c + 1) / cols) * w0,
          a1 = (c / cols) * w1,
          b1 = ((c + 1) / cols) * w1;
        pts.push(...v(a0, y0), ...v(b0, y0), ...v(a1, y1), ...v(b0, y0), ...v(b1, y1), ...v(a1, y1));
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(pts, 3));
    geo.computeVertexNormals();
    return geo;
  }, []);
  useFrame(({ clock }) => {
    const time = clock.elapsedTime + 4;
    const t = time % CYCLE;
    const g = boat.current;
    let x = berth.x,
      z = berth.z,
      yaw = berth.yaw,
      sailUp = 1;
    if (t < 9) {
      const s = 1 - Math.pow(1 - t / 9, 3);
      [x, z] = bezier(route.inbound[0], route.inbound[1], route.inbound[2], route.inbound[3], s);
      const [nx, nz] = bezier(route.inbound[0], route.inbound[1], route.inbound[2], route.inbound[3], Math.min(1, s + 0.01));
      if (s < 0.995) yaw = Math.atan2(nx - x, nz - z);
      sailUp = 1 - Math.max(0, (t - 6.5) / 2.5);
    } else if (t < 17) {
      sailUp = 0;
    } else if (t < 25) {
      const k = (t - 17) / 8;
      const s = k * k * (3 - 2 * k);
      [x, z] = bezier(route.outbound[0], route.outbound[1], route.outbound[2], route.outbound[3], s);
      const [nx, nz] = bezier(route.outbound[0], route.outbound[1], route.outbound[2], route.outbound[3], Math.min(1, s + 0.01));
      // Back away from the dock first, then swing the bow round to the open sea.
      const travel = Math.atan2(nx - x, nz - z);
      const docked = berth.yaw;
      const q = Math.min(1, Math.max(0, (k - 0.1) / 0.45));
      const turn = q * q * (3 - 2 * q);
      const diff = (((travel - docked) % TAU) + TAU) % TAU;
      yaw = docked + diff * turn;
      sailUp = Math.min(1, Math.max(0, (k - 0.3) / 0.3));
    } else {
      [x, z] = route.outbound[3];
      sailUp = 1;
    }
    if (t >= 9 && t < 9.05 && last.current.phase < 9) sound.bell();
    last.current.phase = t;
    const speed = Math.hypot(x - last.current.x, z - last.current.z);
    last.current.x = x;
    last.current.z = z;
    g.position.set(x, -0.42 + Math.sin(time * 1.7) * 0.05, z);
    g.rotation.set(Math.sin(time * 1.3) * 0.04, yaw, Math.sin(time * 1.1) * 0.05);
    g.visible = t < 25.5;
    sail.current.scale.set(1, 0.08 + 0.92 * sailUp, 1);
    sail.current.rotation.y = Math.sin(time * 0.8) * 0.12;
    wake.current.scale.setScalar(0.6 + Math.min(1, speed * 30));
    (wake.current.children[0] as unknown as { material: { opacity: number } }).material.opacity = Math.min(0.55, speed * 18);
  });
  return (
    <group ref={boat}>
      <mesh geometry={geometry} castShadow>
        <meshStandardMaterial vertexColors roughness={0.7} />
      </mesh>
      <group ref={sail} position={[0, 0.65, 0.3]}>
        <mesh geometry={sailGeometry} castShadow>
          <meshStandardMaterial color="#fff8ea" roughness={0.9} side={2} />
        </mesh>
      </group>
      <mesh position={[0, 0.35, -1.48]}>
        <boxGeometry args={[0.14, 0.18, 0.14]} />
        <meshBasicMaterial color="#ffd27a" toneMapped={false} />
      </mesh>
      <group ref={wake} position={[0, 0.03, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.0, 1.7, 32, 1, Math.PI * 0.15, Math.PI * 0.7]} />
          <meshBasicMaterial color="#f4ffff" transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
    </group>
  );
}

function Gulls() {
  const group = useRef<Group>(null!);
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
      const flap = Math.sin(t * 7 + i * 2) * 0.55;
      bird.children[1].rotation.z = flap;
      bird.children[2].rotation.z = -flap;
    });
  });
  return (
    <group ref={group}>
      {birds.map((_, i) => (
        <group key={i}>
          <mesh scale={[0.12, 0.1, 0.32]}>
            <sphereGeometry args={[1, 8, 6]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
          {[-1, 1].map((s) => (
            <group key={s}>
              <mesh position={[s * 0.38, 0, 0]} rotation={[0, 0, s * 0.15]}>
                <boxGeometry args={[0.7, 0.02, 0.2]} />
                <meshStandardMaterial color="#f5f7fa" />
              </mesh>
              <mesh position={[s * 0.72, 0.03, -0.02]}>
                <boxGeometry args={[0.12, 0.022, 0.16]} />
                <meshStandardMaterial color="#3a3f4a" />
              </mesh>
            </group>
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
const propsMaterial = cutaway(new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
const decorGlowMaterial = cutaway(new MeshBasicMaterial({ vertexColors: true, toneMapped: false }));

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
  const foliageMaterial = useMemo(
    () => windMaterial(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), "sway"),
    [],
  );
  useEffect(() => () => foliageMaterial.dispose(), [foliageMaterial]);
  useLayoutEffect(() => {
    sun.current.target.position.set(0, 0, 0);
    sun.current.target.updateMatrixWorld();
  }, []);
  useFrame((_, dt) => {
    wind.uTime.value += Math.min(dt, 0.1);
    wind.uPlayer.value.copy(player.current);
  });
  const sunPos = useMemo(() => {
    const [x, z] = toWorld(-9, -6);
    return [x, 15, z] as [number, number, number];
  }, []);
  return (
    <group>
      <hemisphereLight intensity={1.05} color="#cfe9ff" groundColor="#6b8a4a" />
      <ambientLight intensity={0.18} color="#ffe9d0" />
      <directionalLight
        ref={sun}
        position={sunPos}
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
      <directionalLight position={[10, 6, -12]} color="#9fc8ff" intensity={0.55} />
      <Ocean />
      <mesh geometry={ground} receiveShadow castShadow onClick={onGround} dispose={null}>
        <meshStandardMaterial vertexColors roughness={0.95} />
      </mesh>
      <WaterFeatures />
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
      <Boat />
      <Gulls />
      <Smoke sources={smokeSources} />
      <Halos glows={villageGlows} boost={0.7} />
      <Motes positions={fireflies} colors={ffColors} size={0.16} />
    </group>
  );
}
