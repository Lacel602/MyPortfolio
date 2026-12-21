import { shareUniforms } from "./fx";
import { useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import {
  AdditiveBlending,
  GreaterDepth,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  Vector2,
  type WebGLProgramParametersWithUniforms,
} from "three";
import { contactMap } from "./village";

export type SlimeMotion = { speed: number; jump: boolean; airborne: number };
export type Activity = "warm" | "read" | "steer";

// A water drop: round, heavy bottom that sits flat, tapering to a soft tip.
// `until` (0..1) trims the profile from the top down, which opens the bottom.
function dropGeometry(until = 1, segments = 48) {
  const steps = 40;
  const pts: Vector2[] = [];
  for (let k = steps; k >= 0; k--) {
    const t = (k / steps) * Math.PI;
    if (t > until * Math.PI + 1e-6) continue;
    let y = Math.cos(t);
    if (y < -0.78) y = -0.78 - (y + 0.78) * 0.35;
    const tip = Math.pow(Math.sin(t / 2), 1.15);
    const r = Math.sin(t) * tip * 1.3;
    pts.push(new Vector2(Math.max(r, k === 0 ? 0 : 1e-4), y * 1.02));
  }
  return new LatheGeometry(pts, segments);
}
const DROP = dropGeometry();
const DROP_SHELL = dropGeometry(0.72, 28);
const EYE_Y = -0.02,
  EYE_Z = 0.8;

const rimVertex = `
 varying vec3 vNormal;
 varying vec3 vView;
 void main(){
   vec4 mv = modelViewMatrix * vec4(position, 1.);
   vNormal = normalize(normalMatrix * normal);
   vView = normalize(-mv.xyz);
   gl_Position = projectionMatrix * mv;
 }`;
const rimFragment = `
 uniform vec3 tint;
 uniform float strength;
 varying vec3 vNormal;
 varying vec3 vView;
 void main(){
   float f = pow(1. - max(dot(normalize(vNormal), normalize(vView)), 0.), 2.6);
   gl_FragColor = vec4(tint * f * strength, 1.);
 }`;

// Critically-underdamped spring step, semi-implicit Euler.
function spring(state: { x: number; v: number }, target: number, k: number, c: number, dt: number) {
  state.v += ((target - state.x) * k - state.v * c) * dt;
  state.x += state.v * dt;
}

export default function Slime({
  motion,
  onLand,
  rich,
  paused,
  activity,
  xray = true,
}: {
  motion: RefObject<SlimeMotion>;
  onLand: (strength: number) => void;
  rich: boolean;
  paused: boolean;
  activity?: Activity;
  xray?: boolean;
}) {
  const body = useRef<Group>(null!);
  const lean = useRef<Group>(null!);
  const face = useRef<Group>(null!);
  const eyes = useRef<Group>(null!);
  const mouth = useRef<Mesh>(null!);
  const shadow = useRef<Mesh>(null!);
  const bubbles = useRef<Group>(null!);
  const state = useRef({
    t: 0,
    hopping: false,
    phase: 0,
    duration: 0.36,
    height: 0.4,
    big: false,
    squash: { x: 1, v: 0 },
    tilt: { x: 0, v: 0 },
    wobble: 0,
    blink: 2,
    look: 0,
    lookTarget: 0,
    lookTimer: 3,
  });
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uWob: { value: 0 } }), []);
  const jelly = useMemo(() => {
    const m = new MeshPhysicalMaterial({
      color: rich ? "#6fc8ff" : "#4ab0ff",
      roughness: 0.1,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      ior: 1.33,
      emissive: "#0b3d9a",
      emissiveIntensity: rich ? 0.2 : 0.35,
      sheen: 0.5,
      sheenColor: "#c8f6ff",
      specularIntensity: 1,
    });
    if (rich) {
      m.transmission = 1;
      m.thickness = 1.1;
      m.attenuationColor.set("#1d6cff");
      m.attenuationDistance = 1.3;
    } else {
      m.transparent = true;
      m.opacity = 0.8;
    }
    m.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uWob = uniforms.uWob;
      shader.vertexShader =
        "uniform float uTime;\nuniform float uWob;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
           float wave = sin(position.y * 7. + uTime * 17.) * .5 + sin(position.x * 6. - uTime * 13.) * .5;
           transformed += normal * wave * uWob * .07;
           transformed += normal * sin(uTime * 2.4 + position.y * 4.) * .008;`,
        );
    };
    return m;
  }, [rich, uniforms]);
  const xrayMaterial = useMemo(
    () =>
      new MeshBasicMaterial({
        color: "#9fe6ff",
        transparent: true,
        opacity: 0.42,
        depthFunc: GreaterDepth,
        depthWrite: false,
      }),
    [],
  );
  const rim = useMemo(
    () => ({ tint: { value: [0.75, 0.95, 1] }, strength: { value: 0.9 } }),
    [],
  );

  useFrame((_, frameDt) => {
    if (paused) return;
    const dt = Math.min(frameDt, 1 / 30);
    const s = state.current;
    const m = motion.current;
    s.t += dt;
    const speed = m.speed;
    if (!s.hopping && (speed > 0.05 || m.jump)) {
      s.big = m.jump;
      m.jump = false;
      s.hopping = true;
      s.phase = 0;
      s.duration = s.big ? 0.62 : 0.34 / (0.85 + 0.35 * speed);
      s.height = s.big ? 1.15 : 0.3 + 0.14 * speed;
      s.squash.v += s.big ? 7 : 3.2;
    }
    let y = 0,
      vy = 0;
    if (s.hopping) {
      s.phase += dt / s.duration;
      if (s.phase >= 1) {
        s.hopping = false;
        s.squash.v -= s.big ? 10 : 4.6;
        s.wobble = Math.max(s.wobble, s.big ? 1 : 0.45);
        onLand(s.big ? 1 : 0.35 + 0.35 * speed);
      } else {
        const p = s.phase;
        y = s.height * 4 * p * (1 - p);
        vy = (s.height * 4 * (1 - 2 * p)) / s.duration;
      }
    }
    m.airborne = y;
    const target = s.hopping ? 1 + Math.max(-0.14, Math.min(0.24, vy * 0.045)) : 1 + 0.035 * Math.sin(s.t * 2.6);
    spring(s.squash, target, 340, 10, dt);
    s.squash.x = Math.max(0.55, Math.min(1.45, s.squash.x));
    const sq = s.squash.x;
    body.current.position.y = y;
    body.current.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    spring(s.tilt, speed * 0.2 + (s.hopping ? vy * -0.01 : 0), 140, 9, dt);
    lean.current.rotation.x = s.tilt.x;
    lean.current.rotation.z = 0;
    s.wobble *= Math.exp(-4.5 * dt);
    uniforms.uTime.value = s.t;
    uniforms.uWob.value = s.wobble;
    // Blink, glance around while idle, open the mouth mid-air.
    s.blink -= dt;
    const closing = s.blink < 0.12 ? Math.abs(s.blink - 0.06) / 0.06 : 1;
    if (s.blink < 0) s.blink = 1.8 + Math.random() * 3.2;
    eyes.current.scale.y = Math.max(0.1, closing) * (s.big && s.hopping ? 1.2 : 1);
    s.lookTimer -= dt;
    if (s.lookTimer < 0) {
      s.lookTimer = 1.5 + Math.random() * 3;
      s.lookTarget = speed > 0.05 ? 0 : (Math.random() - 0.5) * 0.9;
    }
    if (speed > 0.05 || activity) s.lookTarget = 0;
    s.look += (s.lookTarget - s.look) * (1 - Math.exp(-6 * dt));
    face.current.rotation.set(0, s.look * 0.35, 0);
    eyes.current.position.set(s.look * 0.08, EYE_Y, EYE_Z);
    mouth.current.scale.set(1, 1 + Math.min(1.6, y * 1.8), 1);
    // Activities inside the houses.
    if (activity === "warm") {
      // Eyes shut in contentment, a slow sway in the firelight.
      eyes.current.scale.y = 0.16;
      lean.current.rotation.z = Math.sin(s.t * 1.1) * 0.06;
      lean.current.rotation.x = 0.04;
      body.current.scale.y *= 0.97 + 0.03 * Math.sin(s.t * 1.6);
      mouth.current.scale.set(1.2, 0.6, 1);
    } else if (activity === "read") {
      // Head down over the book, eyes skimming left to right, a nod per page.
      const line = (s.t * 0.45) % 1;
      face.current.rotation.x = 0.22 + Math.max(0, Math.sin(s.t * 0.9)) * 0.04;
      eyes.current.position.set(-0.07 + line * 0.14, EYE_Y - 0.05, EYE_Z);
      lean.current.rotation.x = 0.1;
      mouth.current.scale.set(0.8, 0.5, 1);
    } else if (activity === "steer") {
      // Rolling with the swell and leaning into the turns of the wheel.
      lean.current.rotation.z = Math.sin(s.t * 0.8) * 0.12;
      lean.current.rotation.x = -0.05 + Math.sin(s.t * 0.55) * 0.03;
      face.current.rotation.y = Math.sin(s.t * 0.8) * 0.15;
      mouth.current.scale.set(1.25, 1.1, 1);
    }
    bubbles.current.children.forEach((b, i) => {
      const life = (s.t * (0.18 + i * 0.05) + i * 0.27) % 1;
      b.position.set(Math.sin(i * 2.1 + s.t) * 0.28, 0.25 + life * 0.85, Math.cos(i * 1.7) * 0.25);
      b.scale.setScalar(0.5 + life * 0.6);
    });
    const lift = Math.min(1, y / 1.2);
    shadow.current.scale.setScalar(1 - 0.4 * lift);
    (shadow.current.material as MeshBasicMaterial).opacity = 0.45 * (1 - 0.6 * lift);
  });

  return (
    <group scale={0.8}>
      <mesh ref={shadow} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[2.3, 2.2]} />
        <meshBasicMaterial color="#1c2b4d" transparent map={contactMap} opacity={0.45} depthWrite={false} />
      </mesh>
      <group ref={body}>
        <group ref={lean}>
          <group position={[0, 0.86, 0]}>
            <mesh geometry={DROP} castShadow material={jelly} />
            <mesh geometry={DROP} scale={1.025} renderOrder={3}>
              <shaderMaterial
                vertexShader={rimVertex}
                fragmentShader={rimFragment}
                uniforms={rim} ref={shareUniforms(rim)}
                transparent
                depthWrite={false}
                blending={AdditiveBlending}
              />
            </mesh>
            {/* Open at the bottom so ground contact never triggers the x-ray. */}
            {xray && <mesh geometry={DROP_SHELL} scale={1.08} renderOrder={20} material={xrayMaterial} />}
            <mesh position={[0, -0.32, -0.05]} scale={[0.36, 0.32, 0.34]}>
              <sphereGeometry args={[1, 20, 14]} />
              <meshStandardMaterial color="#c4f6ff" emissive="#5fe0ff" emissiveIntensity={1.6} roughness={0.3} />
            </mesh>
            <group ref={bubbles} position={[0, -0.84, 0]}>
              {[0, 1, 2, 3].map((i) => (
                <mesh key={i}>
                  <sphereGeometry args={[0.055, 10, 8]} />
                  <meshStandardMaterial color="#ffffff" emissive="#bff4ff" emissiveIntensity={0.6} roughness={0.1} />
                </mesh>
              ))}
            </group>
            <group ref={face}>
              <group ref={eyes} position={[0, EYE_Y, EYE_Z]}>
                {[-1, 1].map((side) => (
                  <group key={side} position={[side * 0.27, 0, 0]} rotation={[0, side * 0.3, 0]}>
                    <mesh scale={[0.115, 0.19, 0.07]}>
                      <sphereGeometry args={[1, 18, 12]} />
                      <meshBasicMaterial color="#0b1640" />
                    </mesh>
                    <mesh position={[-0.025, 0.065, 0.06]}>
                      <sphereGeometry args={[0.04, 10, 8]} />
                      <meshBasicMaterial color="white" />
                    </mesh>
                    <mesh position={[0.03, -0.07, 0.06]}>
                      <sphereGeometry args={[0.018, 8, 6]} />
                      <meshBasicMaterial color="white" />
                    </mesh>
                  </group>
                ))}
              </group>
              {[-1, 1].map((side) => (
                <mesh key={side} position={[side * 0.48, -0.24, 0.835]} rotation={[0, side * 0.55, 0]} scale={[0.13, 0.07, 0.04]}>
                  <sphereGeometry args={[1, 14, 8]} />
                  <meshBasicMaterial color="#ff8db2" transparent opacity={0.85} />
                </mesh>
              ))}
              <mesh ref={mouth} position={[0, -0.2, 0.94]} scale={[1, 1, 1]}>
                <sphereGeometry args={[0.07, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
                <meshBasicMaterial color="#0b1640" side={2} />
              </mesh>
              <mesh position={[-0.3, 0.34, 0.6]} rotation={[-0.5, -0.5, 0.75]} scale={[0.17, 0.07, 0.04]}>
                <sphereGeometry args={[1, 14, 8]} />
                <meshBasicMaterial color="#e8fdff" />
              </mesh>
              <mesh position={[-0.13, 0.55, 0.46]} scale={[0.045, 0.045, 0.03]}>
                <sphereGeometry args={[1, 8, 6]} />
                <meshBasicMaterial color="#e8fdff" />
              </mesh>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
