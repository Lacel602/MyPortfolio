import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { Color, Fog, Group, Mesh, PerspectiveCamera, Vector3 } from "three";
import { asset } from "./content";
import Slime, { type SlimeMotion } from "./Slime";
import Village from "./Scenery";
import Interior from "./Interior";
import { Dust, type DustHandle } from "./fx";
import { sound } from "./audio";
import { cut } from "./cutaway";
import { houses } from "./buildings";
import { coast, fallBottom, findPath, groundAt, sites, toWorld, walkable } from "./village";
import { WALL_FOV, gaze, resetExhibits, stepBack, useWall, wallPose } from "./roomView";
import Reader from "./Reader";
import { FOV, doorPoses, followPose, heroPose, outward, overviewPose, placeSigns, pose, type Pose } from "./villageCamera";

type Props = {
  rooms: { id: string; name: string }[];
  active?: string;
  onSelect: (id?: string) => void;
  /** Homepage cover: a still, low shot over the water with no controls. */
  hero?: boolean;
  /** Reduced motion: snap the camera instead of flying it. */
  still?: boolean;
  onReady?: () => void;
};
type Mode = "map" | "enter" | "inside" | "leave" | "swap";
const shortNames = ["Studio", "Optimization", "Rendering", "Physics", "LiveOps", "Contact"];
const modelPath = (id: string) => asset("assets/world/" + id + ".glb") ?? asset("assets/world/" + id + ".gltf");
const SPAWN = (() => {
  const [x, z] = toWorld(0, -2.1);
  return new Vector3(x, 0, z);
})();
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeIn = (t: number) => t * t * t;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const MOVE_KEYS = ["w", "a", "s", "d", "arrowleft", "arrowright", "arrowup", "arrowdown"];

function Model({ url }: { url: string }) {
  const { scene } = useGLTF(url);
  return <primitive object={scene} />;
}

type SceneProps = Props & {
  activeIndex: number;
  overview: boolean;
  setOverview: (v: boolean) => void;
  hover: number;
  setHover: (i: number) => void;
  near: number;
  setNear: (i: number) => void;
  setMode: (m: Mode) => void;
  portalHover: boolean;
  setPortalHover: (v: boolean) => void;
  labels: (HTMLButtonElement | null)[];
  fade: RefObject<HTMLDivElement | null>;
  reset: number;
  rich: boolean;
  onReady: () => void;
};

function Scene(props: SceneProps) {
  const { activeIndex, rooms, onSelect, overview, hover, near, setNear, labels, fade, rich } = props;
  const hero = !!props.hero;
  const heroRef = useRef(hero);
  heroRef.current = hero;
  // Flight between the cover shot and the playable views.
  const flight = useRef({ start: -Infinity, t: Infinity, from: pose() });
  const { camera, size, scene, pointer } = useThree();
  const cam = camera as PerspectiveCamera;
  const avatar = useRef<Group>(null!);
  const village = useRef<Group>(null!);
  const inside = useRef<Group>(null!);
  const marker = useRef<Mesh>(null!);
  const dust = useRef<DustHandle>(null);
  const player = useRef(SPAWN.clone().setY(groundAt(SPAWN.x, SPAWN.z)));
  const heading = useRef(Math.PI / 6);
  const motion = useRef<SlimeMotion>({ speed: 0, jump: false, airborne: 0 });
  const moving = useRef(0);
  const route = useRef<[number, number][]>([]);
  const keys = useRef(new Set<string>());
  const doors = useRef(sites.map(() => 0));
  const view = useRef<Pose>(pose());
  const goal = useRef<Pose>(pose());
  const from = useRef<Pose>(pose());
  const seq = useRef({ mode: (activeIndex >= 0 ? "inside" : "map") as Mode, t: 0, site: activeIndex, pending: -1 });
  const [room, setRoom] = useState(activeIndex >= 0 ? activeIndex : -1);
  const first = useRef(true);
  const nearRef = useRef(near);
  nearRef.current = near;
  const mapBackground = useMemo(() => new Color("#8fd3ff"), []);
  const roomBackground = useMemo(() => new Color("#0d0812"), []);
  const roomFog = useMemo(() => new Fog("#140c18", 9, 22), []);
  const deckBackground = useMemo(() => new Color("#f7c39a"), []);
  const deckFog = useMemo(() => new Fog("#f4c2a0", 26, 90), []);
  const walkIn = useRef({ active: false, gone: false });

  const setMode = (m: Mode) => {
    seq.current.mode = m;
    seq.current.t = 0;
    props.setMode(m);
  };
  // Start pose.
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    if (hero) heroPose(aspect, view.current);
    else overviewPose(aspect, view.current);
    cam.fov = FOV;
    cam.near = 0.1;
    cam.far = 300;
    cam.updateProjectionMatrix();
    if (seq.current.mode === "inside") {
      fade.current?.style.setProperty("opacity", "1");
      props.setMode("inside");
    } else if (!hero) descend();
    props.onReady();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Drop in from above the clouds toward the new view while they part.
  function descend() {
    const aspect = size.width / Math.max(1, size.height);
    const f = flight.current;
    const to = heroRef.current ? heroPose(aspect, f.from) : overviewPose(aspect, f.from);
    if (heroRef.current) to.pos.y += 9;
    else to.pos.addScaledVector(outward, 14).y += 6;
    to.target.y += 2.5;
    view.current.pos.copy(to.pos);
    view.current.target.copy(to.target);
    f.start = performance.now();
    f.t = 0;
  }
  useEffect(() => {
    if (first.current) return;
    descend();
    keys.current.clear();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hero]);
  useEffect(() => {
    if (first.current) return;
    player.current.copy(SPAWN).setY(groundAt(SPAWN.x, SPAWN.z));
    route.current = [];
    heading.current = Math.PI / 6;
  }, [props.reset]);

  // A new room starts with nothing picked up.
  useEffect(() => {
    resetExhibits();
    gaze.k = 0;
    return resetExhibits;
  }, [room]);

  // React to the selected room changing: walk in, swap rooms, or walk out.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const s = seq.current;
    if (activeIndex >= 0) {
      if (s.mode === "inside" || s.mode === "swap") {
        if (activeIndex !== s.site) {
          s.pending = activeIndex;
          setMode("swap");
        }
        return;
      }
      s.site = activeIndex;
      // Close enough to the door: the slime hops in on its own.
      const site = sites[activeIndex];
      const near = Math.hypot(player.current.x - site.frontX, player.current.z - site.frontZ) < 3.5;
      walkIn.current = { active: near, gone: false };
      from.current.pos.copy(view.current.pos);
      from.current.target.copy(view.current.target);
      keys.current.clear();
      route.current = [];
      props.setHover(-1);
      setMode("enter");
    } else if (s.mode === "inside" || s.mode === "swap" || s.mode === "enter") {
      setMode("leave");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex]);

  // Keyboard.
  useEffect(() => {
    function down(e: KeyboardEvent) {
      if (e.ctrlKey || e.altKey || e.metaKey || document.hidden) return;
      const target = e.target as Element | null;
      if (target?.closest("input,textarea,select")) return;
      const key = e.key.toLowerCase();
      sound.unlock();
      const mode = seq.current.mode;
      if (heroRef.current) return;
      if (mode === "inside" && key === "escape") {
        e.preventDefault();
        if (!stepBack()) onSelect();
        return;
      }
      if (mode !== "map") return;
      if ((key === "e" || key === "enter") && nearRef.current >= 0 && (key === "e" || !target?.closest("a,button"))) {
        e.preventDefault();
        onSelect(rooms[nearRef.current].id);
        return;
      }
      if (key === " " && !target?.closest("a,button")) {
        const frame = document.querySelector(".world-frame");
        if (!frame?.matches(":hover") && !frame?.contains(document.activeElement)) return;
        e.preventDefault();
        if (motion.current.airborne < 0.05 && !motion.current.jump) {
          motion.current.jump = true;
          sound.jump();
        }
        return;
      }
      if (MOVE_KEYS.includes(key) || key === "shift") {
        if (key !== "shift") e.preventDefault();
        route.current = [];
        keys.current.add(key);
      }
    }
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const stop = () => keys.current.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", stop);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", stop);
    };
  }, [rooms, onSelect]);

  const onGround = useCallback((e: ThreeEvent<MouseEvent>) => {
    if (seq.current.mode !== "map" || heroRef.current || e.delta > 6) return;
    e.stopPropagation();
    sound.unlock();
    const p = player.current;
    const path = findPath(p.x, p.z, e.point.x, e.point.z);
    if (!path?.length) return;
    route.current = path;
    const [gx, gz] = path[path.length - 1];
    marker.current.position.set(gx, groundAt(gx, gz) + 0.05, gz);
    marker.current.visible = true;
    marker.current.scale.setScalar(1.6);
    sound.click();
  }, []);
  const selectHouse = useCallback(
    (i: number) => {
      if (seq.current.mode !== "map" || heroRef.current) return;
      sound.unlock();
      onSelect(rooms[i].id);
    },
    [onSelect, rooms],
  );

  const temp = useMemo(() => ({ dir: new Vector3(), ap: new Vector3(), fwd: new Vector3(-outward.x, 0, -outward.z).normalize(), right: new Vector3(outward.z, 0, -outward.x).normalize(), look: new Vector3(), wallPos: new Vector3(), wallTarget: new Vector3() }), []);
  useFrame((state, frameDt) => {
    const dt = Math.min(frameDt, 0.05);
    const s = seq.current;
    s.t += dt;
    const aspect = size.width / Math.max(1, size.height);
    const p = player.current;
    const fadeEl = fade.current;
    const setFade = (v: number) => fadeEl && (fadeEl.style.opacity = String(clamp01(v)));

    /* --- Movement (map only) --- */
    let speed = 0;
    if (s.mode === "map") {
      const held = (a: string, b: string) => Number(keys.current.has(a) || keys.current.has(b));
      const ix = held("d", "arrowright") - held("a", "arrowleft");
      const iy = held("w", "arrowup") - held("s", "arrowdown");
      const dir = temp.dir.set(0, 0, 0);
      if (ix || iy) dir.addScaledVector(temp.right, ix).addScaledVector(temp.fwd, iy).normalize();
      else if (route.current.length) {
        const [tx, tz] = route.current[0];
        const dist = Math.hypot(tx - p.x, tz - p.z);
        if (dist < 0.22) route.current.shift();
        else dir.set((tx - p.x) / dist, 0, (tz - p.z) / dist);
      }
      if (dir.lengthSq() > 0) {
        const run = keys.current.has("shift");
        const step = (run ? 6.4 : 4.3) * dt;
        const nx = p.x + dir.x * step,
          nz = p.z + dir.z * step;
        const ox = p.x,
          oz = p.z;
        if (walkable(nx, nz)) p.set(nx, p.y, nz);
        else if (walkable(nx, p.z)) p.x = nx;
        else if (walkable(p.x, nz)) p.z = nz;
        const moved = Math.hypot(p.x - ox, p.z - oz);
        if (moved > step * 0.15) {
          speed = run ? 1 : 0.75;
          heading.current = Math.atan2(dir.x, dir.z);
        } else route.current = [];
      }
      if (!route.current.length && marker.current.visible) marker.current.visible = false;
      const ground = groundAt(p.x, p.z);
      p.y += (ground - p.y) * (1 - Math.exp(-18 * dt));
      const next = sites.findIndex((site) => Math.hypot(site.frontX - p.x, site.frontZ - p.z) < 1.5);
      if (next !== nearRef.current) {
        nearRef.current = next;
        setNear(next);
      }
    }
    moving.current = speed > 0 && s.mode === "map" ? 1 : 0;
    motion.current.speed += (speed - motion.current.speed) * (1 - Math.exp(-12 * dt));
    if (speed === 0 && motion.current.speed < 0.04) motion.current.speed = 0;
    const a = avatar.current;
    a.position.copy(p);
    const turn = heading.current - a.rotation.y;
    a.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-14 * dt));
    if (marker.current.visible) {
      const m = marker.current;
      m.scale.setScalar(1 + 0.12 * Math.sin(state.clock.elapsedTime * 6) + Math.max(0, m.scale.x - 1.2) * 0.9);
      m.rotation.z += dt;
    }

    /* --- Sequences --- */
    const site = s.site;
    if (s.mode === "map") {
      if (hero) heroPose(aspect, goal.current, state.clock.elapsedTime);
      else if (overview) overviewPose(aspect, goal.current);
      else followPose(p, aspect, goal.current);
      const f = flight.current;
      // Wall-clock time, so the crane keeps pace with the frame sliding across the page.
      f.t = (performance.now() - f.start) / 1000;
      if (props.still) {
        view.current.pos.copy(goal.current.pos);
        view.current.target.copy(goal.current.target);
      } else if (f.t < 2.6) {
        // Crane between the cover and the map: rise (or settle) first, then glide.
        const k = ease(clamp01(f.t / 2.6));
        view.current.pos.lerpVectors(f.from.pos, goal.current.pos, k);
        view.current.target.lerpVectors(f.from.target, goal.current.target, ease(clamp01(f.t / 2.3)));
      } else {
        const k = 1 - Math.exp(-4.5 * dt);
        view.current.pos.lerp(goal.current.pos, k);
        view.current.target.lerp(goal.current.target, k);
      }
      setFade(0);
    } else if (s.mode === "enter") {
      const poses = doorPoses(site);
      const t = s.t;
      if (t < 1.45) {
        const k = ease(clamp01(t / 1.45));
        view.current.pos.lerpVectors(from.current.pos, poses.far.pos, k);
        view.current.target.lerpVectors(from.current.target, poses.far.target, k);
      } else {
        const k = easeIn(clamp01((t - 1.55) / 1.0));
        view.current.pos.lerpVectors(poses.far.pos, poses.near.pos, k);
        view.current.target.lerpVectors(poses.far.target, poses.near.target, k);
      }
      if (t > 1.2 && doors.current[site] === 0) {
        doors.current[site] = 1;
        if (houses[site].ship) sound.bell();
        else sound.doorOpen();
      }
      // Hop through the doorway (or up the gangplank) once it opens.
      const w = walkIn.current;
      if (w.active && t > 1.3 && !w.gone) {
        const sx = houses[site].ship ? sites[site].x : sites[site].doorX,
          sz = houses[site].ship ? sites[site].z : sites[site].doorZ;
        const dist = Math.hypot(sx - p.x, sz - p.z);
        const step = Math.min(dist, 3.4 * dt);
        if (dist > 0.05) {
          p.x += ((sx - p.x) / dist) * step;
          p.z += ((sz - p.z) / dist) * step;
          heading.current = Math.atan2(sx - p.x, sz - p.z);
          motion.current.speed = 0.8;
        }
        const ground = houses[site].ship ? sites[site].base + 0.45 : groundAt(p.x, p.z);
        p.y += (ground - p.y) * (1 - Math.exp(-12 * dt));
        if (dist < 0.45 || t > 2.3) w.gone = true;
      }
      setFade((t - 2.15) / 0.38);
      if (t >= 2.6) {
        setRoom(site);
        doors.current[site] = 0;
        p.set(sites[site].frontX, 0, sites[site].frontZ).setY(groundAt(p.x, p.z));
        heading.current = Math.atan2(sites[site].fx, sites[site].fz);
        setMode("inside");
      }
    } else if (s.mode === "inside") {
      setFade(1 - s.t / 0.6);
    } else if (s.mode === "swap") {
      setFade(s.t / 0.3);
      if (s.t > 0.32 && s.pending >= 0) {
        s.site = s.pending;
        s.pending = -1;
        setRoom(s.site);
        sound.doorClose();
        setMode("inside");
      }
    } else if (s.mode === "leave") {
      const poses = doorPoses(site);
      if (s.t < 0.35) setFade(s.t / 0.35);
      else {
        if (doors.current[site] === 0 && s.t < 0.5) {
          doors.current[site] = 1.0001;
          view.current.pos.copy(poses.out.pos);
          view.current.target.copy(poses.out.target);
          from.current.pos.copy(poses.out.pos);
          from.current.target.copy(poses.out.target);
          p.set(sites[site].frontX, 0, sites[site].frontZ).setY(groundAt(sites[site].frontX, sites[site].frontZ));
          heading.current = Math.atan2(sites[site].fx, sites[site].fz);
          a.rotation.y = heading.current;
          props.setOverview(false);
          motion.current.jump = true;
        }
        if (s.t > 0.55 && doors.current[site] > 1) {
          doors.current[site] = 0;
          sound.doorClose();
        }
        setFade(1 - (s.t - 0.4) / 0.45);
        followPose(p, aspect, goal.current);
        const k = ease(clamp01((s.t - 0.6) / 1.4));
        view.current.pos.lerpVectors(from.current.pos, goal.current.pos, k);
        view.current.target.lerpVectors(from.current.target, goal.current.target, k);
        if (s.t > 2.0) setMode("map");
      }
    }
    /* --- Keep the walk-in clear: dissolve whatever sits between lens and door --- */
    let cutOn = 0;
    if (s.mode === "enter" || s.mode === "leave") {
      const poses = doorPoses(site);
      cut.uCutA.value.copy(view.current.pos);
      cut.uCutB.value.copy(poses.far.target);
      cutOn = s.mode === "enter" ? clamp01(s.t / 0.5) : 1 - clamp01((s.t - 0.7) / 1.2);
    }
    cut.uCutOn.value += (cutOn - cut.uCutOn.value) * (1 - Math.exp(-8 * dt));
    if (s.mode === "enter") {
      const w = walkIn.current;
      const A = cut.uCutA.value,
        B = cut.uCutB.value;
      const ab = temp.dir.subVectors(B, A);
      const k = clamp01(temp.ap.subVectors(p, A).dot(ab) / Math.max(1e-4, ab.lengthSq()));
      const inTube = temp.ap.copy(A).addScaledVector(ab, k).distanceTo(p) < 1.5 && k < 0.8;
      a.visible = w.active ? !w.gone : !inTube;
    } else a.visible = true;

    const showRoom = (s.mode === "inside" || s.mode === "swap" || (s.mode === "leave" && s.t < 0.35)) && room >= 0;
    village.current.visible = !showRoom;
    if (inside.current) inside.current.visible = showRoom;
    const deck = room === 5;
    scene.background = showRoom ? (deck ? deckBackground : roomBackground) : mapBackground;
    scene.fog = showRoom ? (deck ? deckFog : roomFog) : null;
    // Walk up to a wall of exhibits (the bookcase, frames, screens).
    gaze.k += ((gaze.wall && showRoom ? 1 : 0) - gaze.k) * (1 - Math.exp(-3.2 * Math.min(frameDt, 0.2)));
    const closeIn = gaze.k * gaze.k * (3 - 2 * gaze.k);
    const fov = showRoom ? 50 + (WALL_FOV - 50) * closeIn : FOV;
    if (cam.fov !== fov) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    if (showRoom) {
      const back = 7.3 + Math.max(0, 1.7 - aspect) * 4.5;
      cam.position.set(pointer.x * 0.35, 2.55 + pointer.y * 0.15, back);
      temp.look.set(pointer.x * 0.12, 1.25, -1);
      if (gaze.last && gaze.k > 1e-3) {
        wallPose(gaze.last, aspect, pointer.x, temp.wallPos, temp.wallTarget);
        temp.wallPos.y += pointer.y * 0.04;
        cam.position.lerp(temp.wallPos, closeIn);
        temp.look.lerp(temp.wallTarget, closeIn);
      }
      cam.lookAt(temp.look);
    } else {
      cam.position.copy(view.current.pos);
      cam.lookAt(view.current.target);
    }

    /* --- Signs and sound --- */
    placeSigns(cam, size.width, size.height, p, labels, s.mode !== "map" || hero || flight.current.t < 1.6);
    if (hero) sound.ambience(0, 0, 0);
    else if (s.mode === "map" || s.mode === "enter" || (s.mode === "leave" && s.t > 0.35)) {
      const r = Math.hypot(p.x, p.z);
      const shore = coast(Math.atan2(p.x, p.z)) - r;
      const ocean = (overview ? 0.6 : 0.3) + 0.7 * clamp01(1 - shore / 6);
      const fall = Math.pow(clamp01(1 - Math.hypot(p.x - fallBottom[0], p.z - fallBottom[2]) / 9), 1.4);
      sound.ambience(ocean, fall, 0);
    } else sound.ambience(0.06, 0, 1);
  });

  const onLand = useCallback((strength: number) => {
    sound.land(strength);
    const p = player.current;
    dust.current?.puff(p.x, p.y, p.z, strength);
  }, []);

  const modelUrls = useMemo(() => rooms.map((r) => modelPath(r.id)), [rooms]);
  return (
    <>
      <group ref={village}>
        <Village
          hover={hover}
          doors={doors}
          player={player}
          moving={moving}
          onHover={props.setHover}
          onSelect={selectHouse}
          onGround={onGround}
          rich={rich}
          models={modelUrls.map((url) => (url ? <Suspense fallback={null}><Model url={url} /></Suspense> : null))}
        />
        <group ref={avatar}>
          <Slime motion={motion} onLand={onLand} rich={rich} paused={false} />
        </group>
        <Dust ref={dust} />
        <mesh ref={marker} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={2}>
          <ringGeometry args={[0.28, 0.4, 32]} />
          <meshBasicMaterial color="#fff6a8" transparent opacity={0.9} depthWrite={false} toneMapped={false} />
        </mesh>
      </group>
      {room >= 0 && (
        <group ref={inside}>
          <Interior
            key={room}
            index={room}
            accent={sites[room].color}
            hover={props.portalHover}
            setHover={props.setPortalHover}
            rich={rich}
            onExit={() => onSelect()}
          />
        </group>
      )}
    </>
  );
}

export default function Campus(props: Props) {
  const labels = useRef<(HTMLButtonElement | null)[]>([]);
  const fade = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const pulse = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState(-1);
  const [near, setNear] = useState(-1);
  const [overview, setOverview] = useState(true);
  const [mode, setMode] = useState<Mode>(props.active ? "inside" : "map");
  const [portalHover, setPortalHover] = useState(false);
  const [reset, setReset] = useState(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [muted, setMuted] = useState(sound.muted);
  const [onScreen, setOnScreen] = useState(true);
  const [supported] = useState(() => !!document.createElement("canvas").getContext("webgl2"));
  const rich = useMemo(() => !matchMedia("(pointer: coarse)").matches && window.innerWidth >= 700, []);
  const activeIndex = props.rooms.findIndex((room) => room.id === props.active);
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.02 });
    io.observe(el);
    const hidden = () => sound.suspend(document.hidden);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", hidden);
      sound.ambience(0, 0, 0);
    };
  }, []);
  useEffect(() => void sound.suspend(!onScreen), [onScreen]);
  useEffect(() => {
    if (mode !== "inside") setPortalHover(false);
  }, [mode]);
  useEffect(() => {
    if (ready) props.onReady?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  // Arriving from the cover always opens on the whole village.
  useEffect(() => {
    if (props.hero) {
      setOverview(true);
      setHover(-1);
    }
  }, [props.hero]);
  if (!supported || failed) throw Error("WebGL unavailable");
  const inRoom = mode === "inside" || mode === "swap";
  const wall = useWall();
  const roomName = activeIndex >= 0 ? props.rooms[activeIndex].name : "";
  return (
    <>
      <div
        ref={field}
        className={"playfield" + (hover >= 0 || portalHover ? " pointing" : "")}
        onPointerMove={(event) => {
          const marker = cursor.current;
          if (!marker || event.pointerType !== "mouse") return;
          const rect = event.currentTarget.getBoundingClientRect();
          marker.style.transform = "translate(" + (event.clientX - rect.left) + "px," + (event.clientY - rect.top) + "px)";
          marker.hidden = false;
        }}
        onPointerLeave={() => {
          setHover(-1);
          if (cursor.current) cursor.current.hidden = true;
        }}
        onPointerDown={(e) => {
          sound.unlock();
          const rect = e.currentTarget.getBoundingClientRect();
          const ripple = pulse.current;
          if (!ripple) return;
          ripple.style.left = e.clientX - rect.left + "px";
          ripple.style.top = e.clientY - rect.top + "px";
          ripple.getAnimations().forEach((a) => a.cancel());
          ripple.animate(
            [
              { transform: "translate(-50%,-50%) scale(.2)", opacity: 1 },
              { transform: "translate(-50%,-50%) scale(1.45)", opacity: 0 },
            ],
            { duration: 520, easing: "ease-out" },
          );
        }}
      >
        <Canvas
          shadows="percentage"
          frameloop={onScreen ? (props.still ? "demand" : "always") : "never"}
          dpr={[1, window.innerWidth < 600 || props.hero ? 1.25 : 1.75]}
          camera={{ fov: FOV, near: 0.1, far: 300, position: [20, 25, 30] }}
          gl={{ powerPreference: "high-performance" }}
          onCreated={({ gl }) => {
            gl.transmissionResolutionScale = 0.5;
            gl.domElement.addEventListener("webglcontextlost", () => setFailed(true), { once: true });
          }}
        >
          <Scene
            {...props}
            activeIndex={activeIndex}
            overview={overview}
            setOverview={setOverview}
            hover={hover}
            setHover={setHover}
            near={near}
            setNear={setNear}
            setMode={setMode}
            portalHover={portalHover}
            setPortalHover={setPortalHover}
            labels={labels.current}
            fade={fade}
            reset={reset}
            rich={rich}
            onReady={() => setReady(true)}
          />
        </Canvas>
        {ready &&
          props.rooms.map((room, i) => (
            <button
              key={room.id}
              ref={(el) => {
                labels.current[i] = el;
              }}
              aria-label={room.name}
              tabIndex={mode === "map" ? 0 : -1}
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover(-1)}
              className={"sign " + (near === i || hover === i ? "near" : "")}
              style={{ ["--accent" as string]: sites[i].color }}
              onClick={() => {
                sound.unlock();
                if (mode === "map") props.onSelect(room.id);
              }}
            >
              <span data-short={shortNames[i]}>{room.name}</span>
            </button>
          ))}
        <div className="world-fade" ref={fade} />
        {inRoom && <Reader />}
        <div className="game-cursor" ref={cursor} hidden />
        <div className="tap-pulse" ref={pulse} />
      </div>
      {!ready && !props.hero && <progress className="hint" aria-label="Preparing scene" />}
      {props.hero ? null : inRoom ? (
        <button className="map-toggle" onClick={() => (wall ? stepBack() : props.onSelect())}>
          {wall ? "← Step back" : "← Back to village"}
        </button>
      ) : (
        <button className="map-toggle" disabled={mode !== "map"} onClick={() => setOverview(!overview)}>
          {overview ? "Follow slime" : "Village map"}
        </button>
      )}
      {!props.hero && <button
        className="sound-toggle"
        aria-pressed={!muted}
        aria-label={muted ? "Turn sound on" : "Turn sound off"}
        onClick={() => {
          sound.unlock();
          sound.setMuted(!muted);
          setMuted(!muted);
        }}
      >
        {muted ? "🔇" : "🔊"}
      </button>}
      {!inRoom && !props.hero && (
        <button className="reset" disabled={mode !== "map"} onClick={() => setReset(reset + 1)}>
          ⌂ Reset
        </button>
      )}
      {props.hero ? null : inRoom ? (
        <span className="hint">
          {wall
            ? activeIndex === 0 && wall.normal.z > 0.5
              ? "Pick a book to read it · Esc to step back"
              : "Pick one to open it · Esc to step back"
            : activeIndex === 5
              ? roomName + " · tap the letters on the chart table · door or Esc to leave"
              : roomName + " · click the " + (activeIndex === 0 ? "bookcase or frames" : "wall display") + " to look closer · Esc to leave"}
        </span>
      ) : (
        near >= 0 && mode === "map" && <span className="hint">E · Enter {props.rooms[near].name}</span>
      )}
    </>
  );
}
