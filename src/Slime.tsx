import { useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import {
  AdditiveBlending,
  GreaterDepth,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  type WebGLProgramParametersWithUniforms,
} from "three";
import { contactMap } from "./village";

export type SlimeMotion = { speed: number; jump: boolean; airborne: number };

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
}: {
  motion: RefObject<SlimeMotion>;
  onLand: (strength: number) => void;
  rich: boolean;
  paused: boolean;
}) {
  const body = useRef<Group>(null!);
  const lean = useRef<Group>(null!);
  const face = useRef<Group>(null!);
  const eyes = useRef<Group>(null!);
  const mouth = useRef<Mesh>(null!);
  const sprout = useRef<Group>(null!);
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
    leaf: { x: 0, v: 0 },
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
  const xray = useMemo(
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
    spring(s.leaf, -s.tilt.x * 1.6 - s.squash.v * 0.02, 90, 4.5, dt);
    sprout.current.rotation.x = s.leaf.x;
    sprout.current.rotation.z = Math.sin(s.t * 1.9) * 0.08 + s.squash.v * 0.01;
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
    if (speed > 0.05) s.lookTarget = 0;
    s.look += (s.lookTarget - s.look) * (1 - Math.exp(-6 * dt));
    face.current.rotation.y = s.look * 0.35;
    eyes.current.position.x = s.look * 0.08;
    mouth.current.scale.set(1, 1 + Math.min(1.6, y * 1.8), 1);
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
    <>
      <mesh ref={shadow} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[2.3, 2.2]} />
        <meshBasicMaterial color="#1c2b4d" transparent map={contactMap} opacity={0.45} depthWrite={false} />
      </mesh>
      <group ref={body}>
        <group ref={lean}>
          <group position={[0, 0.72, 0]}>
            <mesh scale={[1.04, 0.9, 0.98]} castShadow material={jelly}>
              <sphereGeometry args={[1, 48, 32]} />
            </mesh>
            <mesh scale={[1.06, 0.92, 1.0]} renderOrder={3}>
              <sphereGeometry args={[1, 32, 20]} />
              <shaderMaterial
                vertexShader={rimVertex}
                fragmentShader={rimFragment}
                uniforms={rim}
                transparent
                depthWrite={false}
                blending={AdditiveBlending}
              />
            </mesh>
            <mesh scale={[1.12, 0.98, 1.06]} renderOrder={20} material={xray}>
              {/* Open at the bottom so ground contact never triggers the x-ray. */}
              <sphereGeometry args={[1, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.72]} />
            </mesh>
            <mesh position={[0, -0.05, -0.05]} scale={[0.42, 0.36, 0.4]}>
              <sphereGeometry args={[1, 20, 14]} />
              <meshStandardMaterial color="#c4f6ff" emissive="#5fe0ff" emissiveIntensity={1.6} roughness={0.3} />
            </mesh>
            <group ref={bubbles} position={[0, -0.72, 0]}>
              {[0, 1, 2, 3].map((i) => (
                <mesh key={i}>
                  <sphereGeometry args={[0.055, 10, 8]} />
                  <meshStandardMaterial color="#ffffff" emissive="#bff4ff" emissiveIntensity={0.6} roughness={0.1} />
                </mesh>
              ))}
            </group>
            <group ref={face} rotation={[-0.3, 0, 0]}>
              <group ref={eyes} position={[0, 0.04, 0.87]}>
                {[-1, 1].map((side) => (
                  <group key={side} position={[side * 0.31, 0, 0]}>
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
                <mesh key={side} position={[side * 0.52, -0.13, 0.8]} scale={[0.14, 0.075, 0.04]}>
                  <sphereGeometry args={[1, 14, 8]} />
                  <meshBasicMaterial color="#ff8db2" transparent opacity={0.85} />
                </mesh>
              ))}
              <mesh ref={mouth} position={[0, -0.1, 0.94]} scale={[1, 1, 1]}>
                <sphereGeometry args={[0.07, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
                <meshBasicMaterial color="#0b1640" side={2} />
              </mesh>
              <mesh position={[-0.42, 0.5, 0.68]} rotation={[0, -0.4, 0.52]} scale={[0.2, 0.09, 0.04]}>
                <sphereGeometry args={[1, 14, 8]} />
                <meshBasicMaterial color="#e8fdff" />
              </mesh>
              <mesh position={[-0.2, 0.62, 0.62]} scale={[0.05, 0.05, 0.03]}>
                <sphereGeometry args={[1, 8, 6]} />
                <meshBasicMaterial color="#e8fdff" />
              </mesh>
            </group>
          </group>
          <group ref={sprout} position={[0, 1.5, -0.12]}>
            <mesh position={[0, 0.2, 0]}>
              <cylinderGeometry args={[0.035, 0.055, 0.42, 8]} />
              <meshStandardMaterial color="#4f9225" />
            </mesh>
            {[-1, 1].map((side) => (
              <mesh
                key={side}
                position={[side * 0.19, 0.42, 0]}
                rotation={[0, 0, side * 0.5]}
                scale={[0.28, 0.11, 0.17]}
              >
                <sphereGeometry args={[1, 14, 8]} />
                <meshStandardMaterial color={side === 1 ? "#a3f01c" : "#58c72d"} roughness={0.5} />
              </mesh>
            ))}
          </group>
        </group>
      </group>
    </>
  );
}
