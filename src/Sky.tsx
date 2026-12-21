import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BackSide, Mesh, Vector3 } from "three";
import { sky } from "./daylight";
import { outward } from "./villageCamera";
import { shareUniforms } from "./fx";

// The moon hangs above the far shore in the low cover shot, up and to the right.
const moon = new Vector3(-outward.x, 0, -outward.z)
  .normalize()
  .applyAxisAngle(new Vector3(0, 1, 0), 0.62)
  .setY(0.07)
  .normalize();

const vertex = `
 varying vec3 vDir;
 void main(){
   vDir = position;
   vec4 mv = modelViewMatrix * vec4(position, 1.);
   gl_Position = projectionMatrix * mv;
   gl_Position.z = gl_Position.w * .99999;
 }`;
const fragment = `
 uniform vec3 zenith, horizon, sun;
 uniform vec3 sunDir, moonDir;
 uniform float day, twilight, night, time;
 varying vec3 vDir;
 float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 87.9))) * 43758.5453); }
 void main(){
   vec3 d = normalize(vDir);
   float h = d.y;
   vec3 c = mix(horizon, zenith, smoothstep(-.02, .62, h));
   // Warm band toward the sun at dawn and dusk.
   float toward = .5 + .5 * dot(normalize(d.xz + 1e-4), normalize(sunDir.xz + 1e-4));
   c += vec3(1., .45, .2) * twilight * exp(-abs(h) * 7.) * (.25 + .75 * toward) * .55;
   // Sun glow by day, moon and its halo by night.
   float s = max(dot(d, sunDir), 0.);
   c += sun * (pow(s, 600.) * 3. + pow(s, 24.) * .22) * day;
   float m = max(dot(d, moonDir), 0.);
   c += vec3(.85, .9, 1.) * (smoothstep(.99982, .99992, m) * 1.5 + pow(m, 260.) * .2) * night;
   // Stars: a jittered grid in sky coordinates, twinkling slowly.
   vec2 q = vec2(atan(d.x, d.z) * 70., h * 150.);
   vec2 cell = floor(q);
   float seed = hash(cell);
   vec2 jitter = vec2(hash(cell + 7.1), hash(cell + 3.3)) - .5;
   float star = 1. - smoothstep(.0, .11, length(fract(q) - .5 - jitter * .6));
   c += star * step(.86, seed) * smoothstep(.04, .34, h) * night * night
        * (.8 + .5 * sin(seed * 640. + time * 1.4)) * vec3(.9, .95, 1.);
   // Below the horizon the sky just continues the haze; the sea covers it.
   gl_FragColor = vec4(c, 1.);
   #include <colorspace_fragment>
 }`;

export default function Sky() {
  const mesh = useRef<Mesh>(null!);
  const uniforms = useMemo(
    () => ({
      zenith: sky.zenith,
      horizon: sky.horizon,
      sun: sky.sun,
      sunDir: sky.sunDir,
      moonDir: { value: moon },
      day: sky.day,
      twilight: sky.twilight,
      night: sky.night,
      time: { value: 0 },
    }),
    [],
  );
  useFrame(({ camera }, dt) => {
    mesh.current.position.copy(camera.position);
    uniforms.time.value += dt;
  });
  return (
    <mesh ref={mesh} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[200, 48, 24]} />
      <shaderMaterial
        ref={shareUniforms(uniforms)}
        vertexShader={vertex}
        fragmentShader={fragment}
        uniforms={uniforms}
        side={BackSide}
        depthWrite={false}
        fog={false}
      />
    </mesh>
  );
}
