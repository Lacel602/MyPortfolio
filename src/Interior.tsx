import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import {
  BackSide,
  CanvasTexture,
  SRGBColorSpace,
  Color,
  Float32BufferAttribute,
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
  TorusGeometry,
  Vector3,
} from "three";
import { Builder, doorLeaf, palette, random, shade, type V3 } from "./geo";
import { Halos, LightBurst, Motes, type Glow, shareUniforms } from "./fx";
import Slime, { type Activity } from "./Slime";
import { sound } from "./audio";
import { SceneLabel } from "./SceneLabel";
import { Bookcase, EmailTag, Gallery } from "./Exhibits";
import { useLocale } from "./locale";
import { read } from "./roomView";
import { buildPigeon } from "./Scenery";
import { profile } from "./content";

const ROOM = { w: 10, h: 4.5, back: -4 };

const themes = [
  {
    domain: "gameplay", look: "frame", width: 4.12, activity: "warm",
    wall: "#a26642", floor: "#a76a3b", beam: "#502918", trim: "#d8a05c", panel: "#60292a",
  },
  {
    domain: "optimization", look: "screen", width: 7.8, activity: "read",
    wall: "#42566c", floor: "#805339", beam: "#19273d", trim: "#d6a75c", panel: "#172d47",
  },
  {
    domain: "rendering", look: "frame", width: 6, activity: "read",
    wall: "#403761", floor: "#414465", beam: "#211931", trim: "#bd9b67", panel: "#291d48",
  },
  {
    domain: "physics", look: "frame", width: 7.8, activity: "warm",
    wall: "#4e7364", floor: "#976847", beam: "#372822", trim: "#e4ba7d", panel: "#103d3d",
  },
  {
    domain: "liveops", look: "screen", width: 5.4, activity: "read",
    wall: "#cf9856", floor: "#b16e46", beam: "#643522", trim: "#ffca69", panel: "#6c3526",
  },
] as const;

function buildRoom(index: number, accent: string) {
  const b = new Builder();
  const g = new Builder();
  const glows: Glow[] = [];
  const rand = random(100 + index);
  const { w, back, h } = ROOM;
  const { wall, floor, beam, trim, panel } = themes[index];
  const brass = "#bc833c";
  const cream = "#ffe6af";
  const observatory = index === 2;
  const trading = index === 4;

  // A continuous shell behind the boards keeps seams dark.
  b.box([0, h / 2, back - 0.12], [w, h, 0.2], beam);
  b.box([0, -0.12, 1], [w, 0.12, 10], beam);
  b.box([0, h + 0.1, 1], [w, 0.2, 10], wall);
  for (let row = 0; row < 22; row++) {
    const z = back + row * 0.45 + 0.225;
    let x = -w / 2;
    while (x < w / 2) {
      const len = Math.min(w / 2 - x, observatory ? 0.9 : 1.5 + rand() * 2);
      b.box([x + len / 2, -0.045, z], [Math.max(0.01, len - 0.014), 0.09, 0.44], shade(floor, rand() * 0.08 - 0.04));
      x += len;
    }
  }
  for (let k = 0; k < 25; k++) {
    const x = -4.8 + 0.4 * k;
    b.box([x, h / 2, back], [0.39, h, 0.1], shade(wall, rand() * 0.04));
    for (const side of [-1, 1])
      b.box([side * 5, h / 2, x + 1], [0.1, h, 0.39], shade(wall, rand() * 0.05));
  }
  for (const s of [-1, 1]) {
    b.box([s * 5.08, h / 2, 1], [0.12, h, 10], beam);
    for (const z of [-3.84, -0.55, 2.4, 4.8])
      b.box([s * 4.86, h / 2, z], [0.26, h, 0.26], beam);
    for (const y of [0.15, 0.92, h - 0.24])
      b.box([s * 4.91, y, 1], [0.18, 0.15, 10], beam);
  }
  for (const z of [-3.8, -1.6, 0.6, 2.8, 5])
    b.box([0, h - 0.11, z], [10, 0.22, 0.28], beam);

  // Dark recessed backing and lit rails frame the collection.
  b.box([0, 2.1, back + 0.11], [8.42, 4.2, 0.1], panel);
  for (const x of [-4.24, 4.24]) {
    b.box([x, h / 2, back + 0.2], [0.26, h, 0.34], beam);
    b.box([x, h / 2, back + 0.38], [0.055, h, 0.025], trim);
    for (const y of [0.24, 3.85])
      b.box([x, y, back + 0.2], [0.39, 0.24, 0.44], trim);
  }
  for (const y of [0.16, 4.04]) {
    b.box([0, y, back + 0.2], [8.4, 0.22, 0.26], beam);
    g.box([0, y, back + 0.34], [8.12, 0.024, 0.02], cream);
  }
  // House-specific fittings stay to the sides of the sightline.
  if (index === 0) {
    // Windmill loft with canvas vanes and flour sacks.
    for (let blade = 0; blade < 4; blade++) {
      const a = Math.PI / 4 + blade * Math.PI / 2;
      const y = 2.45 + Math.cos(a) * 0.72, z = -2.1 + Math.sin(a) * 0.72;
      b.box([4.62, y, z], [0.1, 1.46, 0.1], beam, [a, 0, 0]);
      b.box([4.58, y, z], [0.06, 1.05, 0.4], cream, [a, 0, 0]);
      b.box([4.53, y, z], [0.04, 0.18, 0.4], accent, [a, 0, 0]);
    }
    b.ball([4.5, 2.45, -2.1], [0.22, 0.23, 0.23], brass);
    for (const z of [-2.5, -1.9, -1.3]) {
      b.ball([4.34, 0.42, z], [0.33, 0.46, 0.34], "#c9a678");
      b.cone([4.34, 0.86, z], 0.12, 0.16, cream, 8, [Math.PI, 0, 0]);
    }
  } else if (index === 1) {
    // Clock tower with a brass escapement and enamel dial.
    for (const [y, z, radius] of [[2.75, -2.23, 1.02], [1.25, -1.48, 0.48], [0.94, -2.66, 0.61]]) {
      b.torus([4.62, y, z], radius, 0.075, brass, Math.PI * 2, [0, Math.PI / 2, 0]);
      if (radius > 1) b.cyl([4.69, y, z], radius, radius, 0.09, cream, 32, [0, 0, Math.PI / 2]);
      for (let k = 0; k < 12; k++) {
        const a = k * Math.PI / 6;
        const r = radius > 1 ? radius - 0.18 : radius;
        b.box([4.6, y + Math.cos(a) * r, z + Math.sin(a) * r], [0.12, 0.23, 0.08], radius > 1 ? beam : brass, [a, 0, 0]);
      }
    }
    for (const a of [-1, 1.15])
      b.box([4.53, 2.75 + Math.cos(a) * 0.31, -2.23 + Math.sin(a) * 0.31], [0.06, 0.7, 0.08], beam, [a, 0, 0]);
    b.ball([4.46, 2.75, -2.23], [0.12, 0.12, 0.12], brass);
  } else if (observatory) {
    // Observatory vaulted ribs, starlight and faceted crystal clusters.
    for (const z of [-3.4, -1.1, 1.2, 3.5]) {
      const rib = new TorusGeometry(4.86, 0.09, 8, 40, Math.PI);
      b.push(rib.scale(1, 0.28, 1), [0, 3.06, z], brass);
    }
    for (let k = 0; k < 140; k++)
      g.ball([(rand() - 0.5) * 9, h - 0.04, rand() * 8 - 4], [0.023, 0.018, 0.023], cream, undefined, [5, 4]);
    for (const s of [-1, 1]) {
      for (let k = 0; k < 5; k++) {
        const height = 0.55 + rand() * 1.1;
        g.push(new IcosahedronGeometry(0.2).scale(1, height * 4, 1),
          [s * (4.32 + rand() * 0.25), height * 0.54, -3.28 + k * 0.24],
          ["#8161df", "#bd98ff", "#65c2ec"][k % 3], [rand() * 0.3, 0, s * 0.18]);
      }
      glows.push({ at: [s * 4.32, 1.1, -2.7], color: "#ab7aff", size: 1.8, flicker: 0.04 });
    }
  } else if (index === 3) {
    // Timber lodge with cross-braced beams and tall alpine windows.
    for (const s of [-1, 1]) {
      for (const z of [-2.3, 0.6, 3.5])
        b.box([s * 2.74, 4.01, z], [4.65, 0.21, 0.26], beam, [0, 0, -s * 0.24]);
      b.box([s * 4.56, 3.39, 0], [0.28, 0.23, 9], beam);
    }
    for (const z of [-2.95, -2.2, -1.45]) {
      g.box([4.83, 2.17, z], [0.1, 1.8, 0.64], "#9acac1");
      for (const a of [-0.35, 0.35])
        b.box([4.73, 2.17, z], [0.08, 1.92, 0.065], beam, [a, 0, 0]);
      for (const y of [1.25, 3.1]) b.box([4.71, y, z], [0.24, 0.14, 0.78], trim);
    }
  } else {
    // Market stall with a striped valance and crates of produce.
    for (let k = 0; k < 17; k++) {
      const x = (k - 8) * 0.48;
      const tint = k % 2 ? cream : "#d65d2c";
      b.box([x, 4.12, -3.28], [0.48, 0.08, 1.06], tint, [0.28, 0, 0]);
      b.ball([x, 3.98, -2.79], [0.24, 0.18, 0.06], tint);
    }
    for (const z of [-2.85, -1.9, -0.95]) {
      b.box([4.34, 0.42, z], [0.85, 0.84, 0.88], floor);
      for (const y of [0.22, 0.52, 0.82])
        b.box([4.34, y, z], [0.9, 0.095, 0.93], beam);
      for (let k = 0; k < 10; k++)
        b.ball([4.34 + rand() * 0.56 - 0.28, 0.92 + rand() * 0.12, z + rand() * 0.6 - 0.3],
          [0.12, 0.115, 0.12], ["#c73325", "#8cb448", "#ffb02c"][k % 3]);
    }
  }

  if (observatory || index === 1) {
    for (const [r, color] of [[2.25, panel], [2.16, trim], [2.12, panel]] as const)
      b.cyl([0, 0.015 + (2.25 - r) * 0.09, 0.25], r, r, 0.02, color, 48);
    for (let k = 0; k < 24; k++) {
      const a = k * Math.PI / 12;
      b.box([Math.sin(a) * 1.89, 0.045, 0.25 + Math.cos(a) * 1.89], [0.045, 0.01, k % 3 ? 0.12 : 0.27], trim, [0, a, 0]);
    }
  } else {
    const width = trading ? 2.7 : 4.3;
    b.box([0, 0.016, 0.38], [width, 0.028, 5.3], panel);
    for (const s of [-1, 1]) {
      for (const inset of [0.11, 0.23])
        b.box([s * (width / 2 - inset), 0.035, 0.38], [0.044, 0.008, 5.26], trim);
      for (let k = 0; k < 11; k++)
        b.box([s * (width / 2 - 0.44), 0.035, -1.98 + k * 0.47], [0.14, 0.008, 0.14], trim, [0, Math.PI / 4, 0]);
    }
  }

  // A small side table leaves the approach to the collection clear.
  const x = 2.86, z = -0.25;
  if (index === 0 || trading)
    b.box([x, 0.86, z], [1.85, 0.1, 1.37], floor);
  else
    b.cyl([x, 0.86, z], 0.87, 0.87, 0.1, trim, observatory ? 8 : 24);
  b.cyl([x, 0.44, z], 0.15, 0.28, 0.84, beam, 8);
  b.cyl([x, 0.08, z], 0.44, 0.51, 0.16, beam, 8);
  for (const side of [-1, 1]) {
    const lx = side * 3.6;
    b.cyl([lx, 3.72, -1.3], 0.02, 0.02, 1.36, brass, 6);
    b.cone([lx, 3.24, -1.3], 0.29, 0.26, brass, 8);
    g.cyl([lx, 2.94, -1.3], 0.18, 0.13, 0.38, observatory ? "#cfbaff" : cream, 8);
    b.cyl([lx, 2.73, -1.3], 0.17, 0.12, 0.07, brass, 8);
    glows.push({ at: [lx, 2.95, -1.3], color: observatory ? "#ad98ff" : "#ffbe5a", size: 1.35, flicker: 0.04 });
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
  const { t } = useLocale();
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
      sconce: [sx, 1.76, 0.3] as V3,
    };
  }, [w, h, stone]);
  useLayoutEffect(() => () => clearTimeout(opening.current), []);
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
    sound.unlock();
    opening.current = window.setTimeout(onExit, 520);
  };
  return (
    <group position={at}>
      <mesh geometry={parts.frame} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.85} />
      </mesh>
      <mesh geometry={parts.glow}>
        <meshBasicMaterial ref={leak} vertexColors toneMapped={false} />
      </mesh>
      {hover && <SceneLabel at={[0, h + 0.55, 0.55]} text={t("Return to village")} />}
      {/* Stable hit area in front of the swinging leaf. */}
      <mesh position={[0, h / 2, 0.27]} onPointerOver={enter} onPointerOut={() => setHover(false)} onClick={click}>
        <planeGeometry args={[w + 0.36, h + 0.2]} />
        <meshBasicMaterial visible={false} />
      </mesh>
      {/* Daylight behind the door. */}
      <mesh position={[0, h / 2, 0.005]}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial color={[2.2, 1.9, 1.4]} toneMapped={false} />
      </mesh>
      <group ref={leaf} position={[-w / 2, 0, 0.05]}>
        <mesh geometry={parts.leaf} castShadow>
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
          { at: parts.sconce, color: "#ffb35c", size: 1.3, flicker: 0.25 },
          { at: [0, h * 0.74, 0.2], color: "#ffd08a", size: 1.1, flicker: 0.05 },
        ]}
      />
    </group>
  );
}

/* ------------------------------ The resident --------------------------- */
const still = { current: { speed: 0 } };
function Resident({ activity, at, yaw, rich, accent }: { activity: Activity; at: V3; yaw: number; rich: boolean; accent: string }) {
  return (
    <group position={at} rotation={[0, yaw, 0]}>
      <mesh position={[0, 0.06, 0]} receiveShadow>
        <cylinderGeometry args={[0.72, 0.78, 0.12, 24]} />
        <meshStandardMaterial color={shade(accent, -0.12)} roughness={0.9} />
      </mesh>
      <group position={[0, 0.1, 0]}>
        <Slime motion={still} rich={rich} paused={false} activity={activity} xray={false} />
      </group>
      {activity === "read" && <FloatingBook accent={accent} />}
    </group>
  );
}

// Both resting sheets and the turning leaf meet at the same spine.
const spreadAngle = 0.12;
function FloatingBook({ accent }: { accent: string }) {
  const book = useRef<Group>(null!);
  const page = useRef<Mesh<PlaneGeometry>>(null!);
  const binding = useMemo(() => {
    const b = new Builder();
    const leather = shade(accent, -0.17);
    for (const side of [-1, 1]) {
      const tilt: V3 = [0, 0, side * spreadAngle];
      b.box([side * 0.2, -0.021, 0], [0.42, 0.032, 0.56], leather, tilt);
      b.box([side * 0.19, 0.012, 0], [0.38, 0.04, 0.52], "#f8f0dc", tilt);
      // Gilt tooling on the cover facing the viewer.
      for (const z of [-0.235, 0.235])
        b.box([side * 0.2, -0.039, z], [0.33, 0.006, 0.015], "#ffdb83", tilt);
      b.cyl([side * 0.2, -0.04, 0], 0.081, 0.081, 0.01, "#ffdb83", 4, tilt);
    }
    b.cyl([0, -0.035, 0], 0.036, 0.036, 0.57, leather, 10, [Math.PI / 2, 0, 0]);
    for (const z of [-0.21, 0.21])
      b.cyl([0, -0.035, z], 0.039, 0.039, 0.026, palette.gold, 10, [Math.PI / 2, 0, 0]);
    return b.finish()!;
  }, [accent]);
  const paper = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 176;
    const ink = canvas.getContext("2d")!;
    ink.fillStyle = "#fff6e4";
    ink.fillRect(0, 0, 128, 176);
    ink.fillStyle = "#6e51a6";
    for (let i = 0; i < 6; i++) ink.fillRect(19, 24 + i * 24, 90 - i % 3 * 14, 5);
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    return map;
  }, []);
  useLayoutEffect(() => () => paper.dispose(), [paper]);
  const sheet = useMemo(() => new PlaneGeometry(0.38, 0.52, 16, 1)
    .rotateX(-Math.PI / 2).translate(0.19, 0, 0), []);
  const leaf = useMemo(() => sheet.clone(), [sheet]);
  const time = useRef(0);
  useFrame((_, dt) => {
    time.current += Math.min(dt, 0.05);
    const t = time.current;
    book.current.position.y = 0.35 + Math.sin(t * 1.4) * 0.022;
    book.current.rotation.z = Math.sin(t * 0.9) * 0.028;
    // Ease up from the right stack, curl around the spine, settle on the left.
    const duration = 1.55;
    const phase = ((t + duration) % 4.5) / duration;
    page.current.visible = phase < 1;
    if (!page.current.visible) return;
    const turn = (1 - Math.cos(Math.PI * phase)) / 2;
    page.current.rotation.z = Math.PI - spreadAngle - (Math.PI - 2 * spreadAngle) * turn;
    const bend = 0.042 * Math.sin(Math.PI * turn);
    const p = leaf.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, bend * Math.sin(Math.PI * leaf.attributes.uv.getX(i)));
    p.needsUpdate = true;
    leaf.computeVertexNormals();
  });
  return (
    <group ref={book} position={[0, 0.35, 1.15]} scale={0.86}>
      <group rotation={[-0.83, 0, 0]}>
        <mesh geometry={binding} castShadow>
          <meshStandardMaterial vertexColors roughness={0.75} />
        </mesh>
        {[spreadAngle, Math.PI - spreadAngle].map(angle => (
          <mesh key={angle} geometry={sheet} position={[0, 0.012, 0]} rotation={[0, 0, angle]}>
            <meshStandardMaterial map={paper} side={DoubleSide} />
          </mesh>
        ))}
        <mesh ref={page} geometry={leaf} position={[0, 0.014, 0]}>
          <meshStandardMaterial map={paper} side={DoubleSide} emissive="#493b29" />
        </mesh>
        <pointLight position={[0, 0.25, 0]} color="#b69bff" intensity={0.55} distance={1.6} decay={1.8} />
      </group>
    </group>
  );
}

const BOOKCASE: V3 = [-2.08, 0.24, ROOM.back + 0.24];
const SPOTS: Record<"warm" | "read", { at: V3; yaw: number }> = {
  warm: { at: [-2.6, 0, -0.32], yaw: 0.35 },
  read: { at: [-2.68, 0, -0.48], yaw: 0.6 },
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
  const { domain, look, width, activity } = themes[index];
  const { cases } = useLocale();
  const studies = useMemo(() => cases.filter(entry => entry.domain === domain), [cases, domain]);
  const motes = useMemo(() => {
    const r = random(9 + index);
    return Array.from({ length: 90 }, () => [(r() - 0.5) * 9, 0.3 + r() * 3.4, -3.6 + r() * 6] as [number, number, number]);
  }, [index]);
  const spotAt = SPOTS[activity];
  return (
    <group>
      <hemisphereLight intensity={1.25} color="#e0e7ff" groundColor="#9c6250" />
      <directionalLight position={[2, 6, 4]} intensity={1.1} color="#ffe3ba" castShadow
        shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} />
      <pointLight position={[0, 3.4, 0.2]} color={index === 2 ? "#b9b7ff" : "#ffd39a"} intensity={20} distance={9} decay={1.7} />
      <pointLight position={[2.86, 2.2, -0.25]} color={accent} intensity={2.6} distance={3.5} />
      <mesh geometry={room.solid} receiveShadow castShadow>
        <meshStandardMaterial vertexColors roughness={0.82} />
      </mesh>
      <mesh geometry={room.glow}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
      <group position={[2.86, 0, 0.25]}>
        <Centerpiece index={index} accent={accent} />
      </group>
      {index === 0 && <Bookcase at={BOOKCASE} accent={accent} />}
      <Gallery
        entries={studies}
        look={look}
        at={index === 0 ? [1.85, 0.6, -3.69] : [0, 0.8, -3.69]}
        width={width}
        height={2.94}
        accent={accent}
      />
      <Resident activity={activity} at={spotAt.at} yaw={spotAt.yaw} rich={rich} accent={accent} />
      <group rotation={[0, Math.PI / 2, 0]} position={[-4.78, 0, -2.28]}>
        <ExitDoor at={[0, 0, 0]} w={1.48} h={2.55} stone hover={hover} setHover={setHover} onExit={onExit} />
      </group>
      <Halos glows={room.glows} />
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
const helm: V3 = [0.51, 1.03, -1.03];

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
  for (const [x, rail, z] of [[-cw, ch + 0.76, cz + 0.05], [cw, ch + 0.76, cz + 0.05], [-3.15, 0.8, 0.6], [3.15, 0.8, 0.6]] as V3[]) {
    const y = rail + (rail > ch ? 0.3 : 0.45);
    const stem = y - 0.17 - rail;
    b.cyl([x, rail + stem / 2, z], 0.044, 0.055, stem, palette.iron, 8);
    b.box([x, rail + 0.045, z], [0.16, 0.04, 0.16], palette.iron);
    b.box([x, y - 0.17, z], [0.22, 0.04, 0.22], palette.iron);
    b.cone([x, y + 0.2, z], 0.18, 0.16, palette.iron, 4, [0, Math.PI / 4, 0]);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box([x + dx * 0.09, y, z + dz * 0.09], [0.025, 0.3, 0.025], palette.iron);
    g.box([x, y, z], [0.14, 0.24, 0.14], "#ffd27a");
    glows.push({ at: [x, y, z], color: "#ffb35c", size: 1.6, flicker: 0.2 });
  }
  // Mast, yard and a billowing square sail on the left.
  const mx = -1.75,
    mz = 2.1;
  b.cyl([mx, 4.5, mz], 0.11, 0.16, 9, "#6a3f2a", 10);
  b.cyl([mx, 0.3, mz], 0.3, 0.34, 0.6, "#5e3520", 10);
  b.cyl([mx, 4.74, mz + 0.13], 0.06, 0.06, 4.2, "#6a3f2a", 6, [0, 0, Math.PI / 2]);
  for (const [x, z] of [[-3.1, 0.26], [-2.16, 2.2], [-1.9, 2.49]] as [number, number][]) {
    const len = Math.hypot(x - mx, 4.6, z - mz);
    const dir = new Vector3(x - mx, -4.6, z - mz).normalize();
    const e = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir), "YXZ");
    b.cyl([(x + mx) / 2, 0.8 + 2.3, (z + mz) / 2], 0.012, 0.012, len, palette.iron, 4, [e.x, e.y, e.z]);
  }
  // Helm: pedestal and binnacle; the wheel itself turns.
  const [hx, hy, hz] = helm;
  b.cyl([hx, hy / 2, hz - 0.18], 0.12, 0.18, hy, "#5e3520", 10);
  b.cyl([hx, hy, hz - 0.12], 0.09, 0.09, 0.26, palette.gold, 12, [Math.PI / 2, 0, 0]);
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
  const pigeon = useMemo(() => buildPigeon(true), []);
  const flying = useMemo(buildPigeon, []);
  const courier = useRef<Group>(null!);
  const ship = useRef<Group>(null!);
  const wheel = useRef<Group>(null!);
  const sail = useRef<Mesh>(null!);
  const sun = useRef<DirectionalLight>(null!);
  const pigeons = useRef<Group>(null!);
  const uniforms = useMemo(() => ({ time: { value: 0 }, sun: { value: DECK_SUN } }), []);
  const sailGeometry = useMemo(() => {
    // The coloured band belongs to the same curved fabric as the sail.
    const g = new PlaneGeometry(3.6, 2.4, 16, 16);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const across = Math.cos(p.getX(i) / 3.6 * Math.PI);
      const down = (1.2 - p.getY(i)) / 2.4;
      p.setZ(i, across * Math.sin(down * 2.55) * 0.55);
    }
    g.computeVertexNormals();
    const cloth = g.toNonIndexed();
    g.dispose();
    const { position } = cloth.attributes;
    const colors = new Float32Array(position.count * 3);
    const linen = new Color("#fff4e2"), stripe = new Color(accent);
    for (let i = 0; i < position.count; i += 3) {
      const y = (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3;
      const tint = y < -0.15 && y > -0.45 ? stripe : linen;
      for (let j = 0; j < 3; j++) tint.toArray(colors, (i + j) * 3);
    }
    cloth.setAttribute("color", new Float32BufferAttribute(colors, 3));
    return cloth;
  }, [accent]);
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
    courier.current.rotation.y = -0.72 + Math.sin(t * 0.78) * 0.15;
    courier.current.rotation.x = 0.035 * Math.sin(t * 2);
    pigeons.current.children.forEach((bird, i) => {
      const a = t * (0.25 + i * 0.07) + i * 2.5;
      bird.position.set(-4 + Math.sin(a) * 6, 6.5 + i * 0.8 + Math.sin(t + i) * 0.3, -9 + Math.cos(a) * 4);
      bird.rotation.set(0, a + Math.PI / 2, 0);
      bird.children[1].rotation.z = Math.sin(t * 15 + i) * 0.5;
      bird.children[2].rotation.z = -bird.children[1].rotation.z;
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
      <ambientLight intensity={0.32} color="#ffd9c0" />
      <directionalLight position={[3, 5, 6]} color="#fff2dc" intensity={1.1} />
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
          <meshStandardMaterial vertexColors roughness={0.9} side={DoubleSide} emissive="#ffb27a" emissiveIntensity={0.12} />
        </mesh>
        <group ref={wheel} position={helm} scale={0.92}>
          <mesh>
            <torusGeometry args={[0.46, 0.04, 6, 28]} />
            <meshStandardMaterial color="#7a4a2c" roughness={0.6} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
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
        <Resident activity="steer" at={[-1.06, 0, -1.68]} yaw={0.35} rich={rich} accent={accent} />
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
        <group ref={courier} position={[1.22, 1.14, 3.35]} scale={1.3}>
          <mesh geometry={pigeon.body} castShadow>
            <meshStandardMaterial vertexColors roughness={0.7} />
          </mesh>
        </group>
        <EmailTag at={[0, 1.24, 4.2]} email={profile.email} />
        <ExitDoor at={[1.75, 0, -2.66]} w={0.95} h={1.85} stone={false} hover={hover} setHover={setHover} onExit={onExit} />
        <pointLight position={[2.15, 1.5, 1.0]} color="#ffc27a" intensity={3} distance={4} decay={1.8} />
        <pointLight position={[-1.1, 1.6, -2.2]} color="#ffb35c" intensity={4} distance={5} decay={1.8} />
        <Halos glows={deck.glows} />
      </group>
      <group ref={pigeons}>
        {[0, 1].map((i) => (
          <group key={i} scale={1.4}>
            <mesh geometry={flying.body}>
              <meshStandardMaterial vertexColors />
            </mesh>
            {[-1, 1].map((s) => (
              <mesh key={s} position={[s * 0.065, 0.055, 0]} geometry={flying.wing} scale-x={s}>
                <meshStandardMaterial vertexColors side={DoubleSide} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    </group>
  );
}
