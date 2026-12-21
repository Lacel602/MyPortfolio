import { shareUniforms } from "./fx";
import { useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { GreaterDepth, Group, LatheGeometry, Mesh, MeshBasicMaterial, Path } from "three";
import { contactMap } from "./village";

export type SlimeMotion = { speed: number; jump: boolean; airborne: number };
export type Activity = "warm" | "read" | "steer";

// A round mochi dome with a flat base and a shallow, soft crown.
const profile = new Path();
profile.moveTo(0, -0.62);
profile.bezierCurveTo(0.61, -0.62, 1.02, -0.53, 1.02, -0.09);
profile.bezierCurveTo(1.02, 0.31, 0.69, 0.61, 0.32, 0.68);
profile.bezierCurveTo(0.16, 0.71, 0.13, 0.76, 0, 0.76);
const points = profile.getPoints(14);
const DROP = new LatheGeometry(points, 56);
// Leave the bottom open so the ground never triggers the x-ray.
const DROP_SHELL = new LatheGeometry(points.slice(10), 32);

const jellyVertex = `
  uniform float uTime, uWob, uPitch, uLook;
  varying vec3 vNormal, vFace;
  varying vec3 vGlass;
  varying float vFacing;
  void main() {
    vec3 p = position;
    float crest = smoothstep(.26, .76, p.y);
    p.x += crest * (.03 * sin(uTime * 2.2) + uWob * .095 * sin(uTime * 15.));
    p.y += crest * (.016 * sin(uTime * 2.6) - .055 * uWob);
    p.xz *= 1. + sin(p.y * 7. + uTime * 17.) * uWob * .045;

    // Project the face onto the curved front, tilted up for the village camera.
    vec3 f = position;
    mat3 basis = mat3(normalize(modelViewMatrix[0].xyz), normalize(modelViewMatrix[1].xyz), normalize(modelViewMatrix[2].xyz));
    vFacing = basis[2].z;
    vGlass.xy = (basis * f).xy;
    f.xz = mat2(cos(uLook), sin(uLook), -sin(uLook), cos(uLook)) * f.xz;
    f.yz = mat2(cos(uPitch), sin(uPitch), -sin(uPitch), cos(uPitch)) * f.yz;
    vFace = f;
    vNormal = normalMatrix * normal;

    // Fit reflections to the rounder silhouette seen from above.
    float overhead = smoothstep(.25, .72, basis[1].z);
    vGlass.z = 1. - overhead * mix(.29, .13, smoothstep(-.3, .3, vGlass.y));
    vGlass.y *= vGlass.z;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
  }`;

const xrayFragment = `
  void main() {
    gl_FragColor = vec4(.35, .79, 1., .42);
    #include <colorspace_fragment>
  }`;

const jellyFragment = `
  uniform float uTime, uBlink, uSmile;
  varying vec3 vNormal, vFace;
  varying vec3 vGlass;
  varying float vFacing;

  // Antialias small details even when zoomed out to the village map.
  float ink(float d) {
    float aa = max(.001, .55 * fwidth(d));
    return 1. - smoothstep(-aa, aa, d);
  }

  vec3 expression(vec3 color) {
    vec2 p = vFace.xy;
    vec3 navy = vec3(.001, .009, .155);
    vec2 eye = vec2(abs(p.x) - .315, p.y - .045);
    float arch = length(vec2(max(abs(eye.x) - .108, 0.), eye.y + 4. * eye.x * eye.x)) - .022;
    float oval = length(eye * vec2(1., .66)) - .09;
    float lid = mix(oval, arch, uBlink);
    vec3 iris = navy + vec3(0., .048, .32) * smoothstep(.0, .145, -eye.y);
    float sparkle = ink(length(eye + vec2(.017, -.059)) - .031);
    color = mix(color, mix(iris, vec3(1.), sparkle * (1. - uBlink)), ink(lid));

    vec2 lip = p + vec2(0., .127);
    float arc = length(vec2(max(abs(lip.x) - .106, 0.), lip.y - 4. * lip.x * lip.x)) - .021;
    vec2 openLip = vec2(lip.x, lip.y + .06 - 3.5 * lip.x * lip.x);
    float grin = length(openLip * vec2(1., openLip.y > 0. ? 2. : 1.02)) - .132;
    float tongue = ink(length((lip + vec2(0., .132)) * vec2(1., 1.6)) - .086);
    return mix(color, navy + vec3(.004, .16, .68) * tongue * uSmile, ink(mix(arc, grin, uSmile)));
  }

  vec3 bubble(vec2 center, float radius) {
    vec2 q = (vGlass.xy - center) / radius;
    q.y /= vGlass.z;
    q.y += .17 * sin(uTime * 1.7 + center.x * 7.);
    float r = length(q);
    float shine = ink(length(q - vec2(-.34, .49)) - .21);
    return ink(r - 1.) * (vec3(.16, .54, .88) * (pow(min(r, 1.), 5.) * .52 + .24 * max(-q.y, 0.))
                         + shine - vec3(.016, .067, .06));
  }

  void main() {
    vec2 p = vGlass.xy;
    vec3 n = normalize(vNormal);
    float edge = 1. - clamp(n.z, 0., 1.);
    float glow = 1. - smoothstep(.0, .98, length((p - vec2(0., .03)) * vec2(1., 1.5)));
    vec3 color = mix(vec3(.001, .116, .86), vec3(.105, .615, 1.), glow);
    color += vec3(.06, .27, .32) * smoothstep(.32, .8, edge);

    // Light pooling along the base, with a wavy line refracted through the gel.
    float wave = p.y + .43 - .125 * sin(4. * p.x + .5 * sin(uTime * 2.));
    color += vec3(0., .15, .19) * exp(-abs(wave) * 42.);
    color.g += .07 * smoothstep(-.04, .05, wave);
    float base = p.y + .56 - .26 * pow(abs(p.x), 3.);
    float pool = exp(-abs(base) * 19.) * smoothstep(.14, .64, abs(p.x));
    color += vec3(.12, .86, .52) * pool;
    color += vec3(.65, .87, 1.) * pow(pool, 3.);
    color += vec3(.0, .22, .26) * exp(-abs(base - .04) * 11.) * smoothstep(.35, .8, abs(p.x));
    color += vec3(.0, .27, .32) * exp(-abs(base + .041) * 65.);
    color += bubble(vec2(-.78, -.15), .106) + bubble(vec2(.66, -.28), .09);
    color += bubble(vec2(.83, -.04), .057) + bubble(vec2(-.54, -.33), .064);
    #ifdef RICH
      color += bubble(vec2(.29, .394), .058) + bubble(vec2(-.69, .084), .045);
      color += bubble(vec2(.355, -.43), .042) + bubble(vec2(.54, .235), .033);
    #endif

    vec2 glint = mat2(.875, -.484, .484, .875) * (p - vec2(-.52, .373));
    float spot = length(glint * vec2(4.35, 18.));
    float face = smoothstep(.1, .22, vFace.z) * smoothstep(-.38, .02, vFacing);
    float clearFace = face * (1. - smoothstep(.4, .56, length(vFace.xy * vec2(1., 1.4))));
    color += (vec3(.28, .56, .68) * exp(-spot * .85) + ink(spot - 1.)) * (1. - clearFace);
    color += vec3(.19, .35, .52) * smoothstep(.9, 1., dot(n, normalize(vec3(-.42, .84, .37))));
    vec2 tip = mat2(.84, -.54, .54, .84) * (p - vec2(-.075, .66));
    color += .85 * ink(length(tip * vec2(1., 3.)) - .064);
    color = mix(color, expression(color), face);
    gl_FragColor = vec4(color, 1.);
    #include <colorspace_fragment>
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
  const shadow = useRef<Mesh>(null!);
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
  const uniforms = useMemo(() => ({
    uTime: { value: 0 },
    uWob: { value: 0 },
    uLook: { value: 0 },
    uPitch: { value: activity ? 0.12 : 0.68 },
    uBlink: { value: 0 },
    uSmile: { value: 0 },
  }), [activity]);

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
    const blink = Math.max(0, 1 - Math.abs(s.blink - 0.06) / 0.06);
    if (s.blink < 0) s.blink = 1.8 + Math.random() * 3.2;
    uniforms.uBlink.value = activity === "warm" ? 1 : blink;
    s.lookTimer -= dt;
    if (s.lookTimer < 0) {
      s.lookTimer = 1.5 + Math.random() * 3;
      s.lookTarget = speed > 0.05 ? 0 : (Math.random() - 0.5) * 0.9;
    }
    if (speed > 0.05 || activity) s.lookTarget = 0;
    s.look += (s.lookTarget - s.look) * (1 - Math.exp(-6 * dt));
    uniforms.uLook.value = s.look * 0.44;
    uniforms.uSmile.value = Math.min(1, y * 3);
    if (activity === "warm") {
      lean.current.rotation.z = Math.sin(s.t * 1.1) * 0.06;
      lean.current.rotation.x = 0.04;
      body.current.scale.y *= 0.97 + 0.03 * Math.sin(s.t * 1.6);
    } else if (activity === "read") {
      const line = (s.t * 0.45) % 1;
      // Keep both eyes above the book as the head nods.
      uniforms.uPitch.value = 0.34 - Math.max(0, Math.sin(s.t * 0.9)) * 0.04;
      uniforms.uLook.value = (line - 0.5) * 0.21;
      lean.current.rotation.x = 0.1;
    } else if (activity === "steer") {
      lean.current.rotation.z = Math.sin(s.t * 0.8) * 0.12;
      lean.current.rotation.x = -0.05 + Math.sin(s.t * 0.55) * 0.03;
      uniforms.uLook.value = Math.sin(s.t * 0.8) * 0.15;
      uniforms.uSmile.value = 1;
    }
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
          <group position={[0, 0.62, 0]}>
            <mesh geometry={DROP} castShadow>
              <shaderMaterial
                vertexShader={jellyVertex}
                fragmentShader={jellyFragment}
                uniforms={uniforms}
                ref={shareUniforms(uniforms)}
                defines={rich ? { RICH: 1 } : {}}
              />
            </mesh>
            {xray && (
              <mesh geometry={DROP_SHELL} scale={1.08} renderOrder={20}>
                <shaderMaterial
                  vertexShader={jellyVertex}
                  fragmentShader={xrayFragment}
                  uniforms={uniforms}
                  ref={shareUniforms(uniforms)}
                  transparent
                  depthFunc={GreaterDepth}
                  depthWrite={false}
                />
              </mesh>
            )}
          </group>
        </group>
      </group>
    </group>
  );
}
