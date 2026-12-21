import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { asset } from "./content";
import {
  Group,
  MeshStandardMaterial,
  OrthographicCamera,
  MathUtils,
  Vector3,
} from "three";

type Props = {
  rooms: { id: string; name: string }[];
  active?: string;
  onSelect: (id: string) => void;
};
import Slime from "./Slime";
import { ground, houses, sites } from "./village";
const modelPath = (id: string) =>
  asset("assets/world/" + id + ".glb") ?? asset("assets/world/" + id + ".gltf");
function Model({ url }: { url: string }) {
  const { scene } = useGLTF(url);
  return <primitive object={scene} />;
}
const anchors = sites.map(
  ({ x, z }, i) => new Vector3(x, i < 3 ? 4.7 : 0.3, i < 3 ? z : z + 2.65),
);
const projected = new Vector3();
type SceneProps = Props & {
  near: number;
  setNear: (value: number) => void;
  reset: number;
  overview: boolean;
  labels: (HTMLButtonElement | null)[];
  onReady: () => void;
};
function Scene({
  rooms,
  active,
  onSelect,
  near,
  setNear,
  reset,
  overview,
  labels,
  onReady,
}: SceneProps) {
  const avatar = useRef<Group>(null!);
  const walls = useRef<(MeshStandardMaterial | null)[]>([]);
  const destination = useRef<Vector3 | null>(null);
  const moving = useRef(0);
  const keys = useRef(new Set<string>());
  const { size, camera, invalidate } = useThree();
  const mobile = size.width < 600;
  useEffect(() => {
    const cam = camera as OrthographicCamera;
    cam.zoom = overview
      ? Math.min(size.width / 25, size.height / 20)
      : Math.min(size.width / (mobile ? 8.6 : 15.8), size.height / 10.7);
    cam.position.set(2, overview ? 30 : 32, 24);
    cam.lookAt(0, 0.7, 0);
    cam.updateProjectionMatrix();

    invalidate();
  }, [camera, size, mobile, overview, invalidate]);
  useEffect(() => {
    destination.current = null;
    avatar.current.position.set(0, 0.06, 0);
    invalidate();
  }, [reset, invalidate]);
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if (e.ctrlKey || e.altKey || e.metaKey || active || document.hidden)
        return;
      const key = e.key.toLowerCase();
      if (
        (key === "e" || key === "enter") &&
        near >= 0 &&
        (key === "e" ||
          !(e.target instanceof Element && e.target.closest("a,button")))
      ) {
        e.preventDefault();
        onSelect(rooms[near].id);
        return;
      }
      if (
        [
          "w",
          "a",
          "s",
          "d",
          "arrowleft",
          "arrowright",
          "arrowup",
          "arrowdown",
        ].includes(key)
      ) {
        e.preventDefault();
        destination.current = null;
        keys.current.add(key);
        invalidate();
      }
    }
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const stop = () => keys.current.clear();
    window.addEventListener("keydown", keydown);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", stop);
    if (active) {
      stop();
      destination.current = null;
    }
    onReady();
    return () => {
      window.removeEventListener("keydown", keydown);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", stop);
    };
  }, [active, near, rooms, onSelect, invalidate]);
  useFrame((_, dt) => {
    if (document.hidden) return;
    const p = avatar.current.position;
    camera.updateMatrixWorld();
    labels.forEach((label, i) => {
      const site = sites[i];
      const wall = walls.current[i];
      const blocks =
        Math.abs(site.x - p.x) < 1.93 &&
        site.z - p.z > 2 &&
        site.z - p.z < 3.85;
      if (wall) wall.opacity = blocks ? 0.25 : 1;
      if (!label) return;
      projected.copy(anchors[i]);
      if (!overview)
        projected.set(site.x, 1.7, site.z + (site.z < 0 ? 1.47 : 0));
      projected.project(camera);
      label.hidden =
        blocks ||
        (!overview &&
          Math.abs(projected.x) < 0.19 &&
          Math.abs(projected.y) < 0.37) ||
        (!overview && Math.abs(projected.y) > 0.73) ||
        Math.abs(projected.x) >
          1 - Math.min(145, size.width * 0.26) / size.width ||
        Math.abs(projected.y) > 0.9;
      if (label.hidden) return;
      label.style.left = (1 + projected.x) * 50 + "%";
      label.style.top = (1 - projected.y) * 50 + "%";
    });
    if (active) return;

    const oldX = p.x,
      oldZ = p.z;
    const held = (a: string, b: string) =>
      Number(keys.current.has(a) || keys.current.has(b));
    let dx = held("d", "arrowright") - held("a", "arrowleft");
    let dz = held("s", "arrowdown") - held("w", "arrowup");
    if (destination.current) {
      const target = destination.current;
      const distance = Math.hypot(target.x - p.x, target.z - p.z);
      if (distance < 0.16) destination.current = null;
      else {
        dx = (target.x - p.x) / distance;
        dz = (target.z - p.z) / distance;
      }
    }
    const step = (5 * Math.min(dt, 0.05)) / Math.max(1, Math.hypot(dx, dz));
    const clear = (x: number, z: number) =>
      sites.every(
        (site) => Math.abs(site.x - x) > 2.48 || Math.abs(site.z - z) > 2.46,
      );
    if (clear(p.x + dx * step, p.z))
      p.x = MathUtils.clamp(p.x + dx * step, -8.75, 8.75);
    if (clear(p.x, p.z + dz * step))
      p.z = MathUtils.clamp(p.z + dz * step, -7.08, 7.08);
    if (oldX === p.x && oldZ === p.z) destination.current = null;
    moving.current = p.x !== oldX ? dx : p.z !== oldZ ? dz * 0.3 : 0;
    const next = sites.findIndex(
      (site) => Math.hypot(site.x - p.x, site.z + 2.55 - p.z) < 1.65,
    );
    if (next !== near) setNear(next);
    const targetX = 2 + (overview ? 0 : p.x),
      targetZ = 24 + (overview ? 0 : p.z);
    camera.position.x = MathUtils.damp(camera.position.x, targetX, 7, dt);
    camera.position.z = MathUtils.damp(camera.position.z, targetZ, 7, dt);
    if (
      dx ||
      dz ||
      Math.abs(camera.position.x - targetX) +
        Math.abs(camera.position.z - targetZ) >
        0.005
    )
      invalidate();
  });
  return (
    <>
      <color attach="background" args={["#85ccff"]} />
      <hemisphereLight intensity={1.9} groundColor="#89a5b7" />
      <directionalLight position={[-6, 10, 4]} intensity={2.15} />
      <mesh
        onClick={(event) => {
          if (!active && event.point.y >= 0) {
            destination.current = event.point.clone();
            invalidate();
          }
        }}
        geometry={ground}
        dispose={null}
      >
        <meshStandardMaterial vertexColors />
      </mesh>
      {sites.map(({ x, z }, i) => (
        <group
          key={i}
          position={[x, 0, z]}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(rooms[i].id);
          }}
        >
          {modelPath(rooms[i].id) ? (
            <Model url={modelPath(rooms[i].id)!} />
          ) : (
            <mesh geometry={houses[i]} dispose={null}>
              <meshStandardMaterial
                ref={(m) => {
                  walls.current[i] = m;
                }}
                transparent
                vertexColors
              />
            </mesh>
          )}
          {(near === i || active === rooms[i].id) && (
            <mesh position={[0, 0.22, 1.95]}>
              <boxGeometry args={[1.36, 0.05, 0.54]} />
              <meshBasicMaterial color="#ffe468" />
            </mesh>
          )}
        </group>
      ))}
      <group ref={avatar}>
        <Slime moving={moving} paused={!!active} />
      </group>
    </>
  );
}
export default function Campus(props: Props) {
  const labels = useRef<(HTMLButtonElement | null)[]>([]);
  const [near, setNear] = useState(-1);
  const [overview, setOverview] = useState(false);
  const [reset, setReset] = useState(0);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [supported] = useState(
    () => !!document.createElement("canvas").getContext("webgl2"),
  );
  if (!supported || failed) throw Error("WebGL unavailable");
  return (
    <>
      <Canvas
        orthographic
        frameloop="demand"
        dpr={[1, window.innerWidth < 600 ? 1.25 : 1.75]}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener(
            "webglcontextlost",
            () => setFailed(true),
            { once: true },
          );
        }}
      >
        <Scene
          onReady={() => setReady(true)}
          labels={labels.current}
          {...props}
          near={near}
          setNear={setNear}
          reset={reset}
          overview={overview}
        />
      </Canvas>
      {ready &&
        props.rooms.map((room, i) => (
          <button
            key={room.id}
            ref={(el) => {
              labels.current[i] = el;
            }}
            className={"sign " + (near === i ? "near" : "")}
            onClick={() => props.onSelect(room.id)}
          >
            {room.name}
          </button>
        ))}
      {!ready && <progress className="hint" aria-label="Preparing scene" />}
      <button className="map-toggle" onClick={() => setOverview(!overview)}>
        {overview ? "Follow slime" : "Village map"}
      </button>
      <button className="reset" onClick={() => setReset(reset + 1)}>
        ⌂ Reset map
      </button>
      {near >= 0 && !props.active && (
        <span className="hint">E · {props.rooms[near].name}</span>
      )}
    </>
  );
}
