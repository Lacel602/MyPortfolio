import {
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Texture,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { Builder, smooth } from "./geo";
import { ship, sails } from "./ship";

// Sample the dry part of the panorama. Keep the cottage windows warm after dark.
const shoreFragment = `
  uniform sampler2D panorama;
  uniform float daylight, twilight, time;
  varying vec2 vUv;
  void main() {
    vec2 p = vec2(vUv.x, .333 + vUv.y * .66);
    vec3 c = texture2D(panorama, p).rgb;
    float village = 1. - smoothstep(.08, .19, vUv.y);
    village = max(village, (1.-smoothstep(.22,.31,p.x))*(1.-smoothstep(.31,.44,vUv.y)));
    float lamp = village * smoothstep(.57, .99, c.r) * smoothstep(.08, .42, c.r-c.b);
    vec3 night = c * vec3(.23, .36, .58) + vec3(.005, .018, .07);
    night = mix(night, c * vec3(1.18, 1., .8), lamp);
    vec2 star = p * vec2(146., 48.);
    float seed = fract(sin(dot(floor(star), vec2(41.3, 87.9))) * 43758.54);
    float glint = 1. - smoothstep(.0, .095, length(fract(star) - .5));
    night += glint * step(.88, seed) * smoothstep(.69, .87, p.y)
      * (.67 + .27*sin(seed * 650. + time * 1.4));
    float sky = smoothstep(.24,.46,vUv.y) * smoothstep(.37,.62,c.b);
    vec3 day = c * vec3(1.02, 1.06, 1.03);
    day = mix(day, vec3(.53, .85, 1.), sky * .28);
    day += vec3(-.04,.12,.17)*sky*smoothstep(.57,.9,c.r);
    vec3 lit = mix(night, day, daylight);
    lit = mix(lit, c * vec3(1.04, .82, .91), twilight * .85);
    gl_FragColor = vec4(lit, 1.);
  }`;

const waterVertex = `
  uniform float time;
  varying vec3 world;
  varying vec4 clip;
  void main() {
    world = (modelMatrix * vec4(position, 1.)).xyz;
    world.y += .037 * sin(world.z * 1.4 + time * 1.7 + sin(world.x * .66))
             + .025 * cos(world.x * 1.5 + world.z * .9 - time * 1.25);
    clip = projectionMatrix * viewMatrix * vec4(world, 1.);
    gl_Position = clip;
  }`;

// Distort a second view of the actual lit scene reflected across y = 0.
const waterFragment = `
  uniform sampler2D mirror;
  uniform float time, daylight, twilight;
  varying vec3 world;
  varying vec4 clip;
  void main() {
    vec2 uv = clip.xy / clip.w * .5 + .5;
    vec2 p = world.xz;
    float t = time;
    float swell = sin(1.4*p.y + 1.7*t + sin(p.x*.66));
    float ripple = sin(p.y * 5. + p.x * 1.7 - t * 2.2 + swell)
                 + sin(p.y * 8. - p.x * 1.3 + t * 2.6 + sin(p.x + t));
    float waves = .4*swell + .3*ripple;
    float near = smoothstep(-72., -16., p.y);
    vec2 offset = vec2(.0025*ripple, .042*waves) * near;
    vec3 reflection = texture2D(mirror, vec2(uv.x, 1.-uv.y) + offset).rgb;
    vec3 lake = mix(vec3(.002,.018,.065),vec3(.006,.21,.38),daylight);
    vec3 color = mix(reflection, lake, .27 + .44*near + .12*waves);
    float sparkle = smoothstep(.68, .97, waves) * smoothstep(.0,.3,near);
    color += vec3(.4,.65,1.) * sparkle * (.19 + daylight*.42);
    color += vec3(.9,.45,.15)*twilight*exp(-abs(uv.x-.50+offset.x)*18.)*(.1+sparkle);
    gl_FragColor = vec4(color, 1.);
    #include <colorspace_fragment>
  }`;

export function mountLake(host: HTMLElement, image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", {
    antialias: true,
    powerPreference: "low-power",
  });
  if (!context) return;
  const renderer = new WebGLRenderer({ canvas, context });
  const scene = new Scene();
  const camera = new PerspectiveCamera(34, 1, 0.1, 100);
  const reflected = camera.clone();
  const mirror = new WebGLRenderTarget(1, 1);
  const panorama = new Texture(image);
  panorama.needsUpdate = true;
  const time = { value: 0 },
    daylight = { value: 0 },
    twilight = { value: 0 };
  const shore = new Mesh(
    new PlaneGeometry(1, 1),
    new ShaderMaterial({
      uniforms: { panorama: { value: panorama }, daylight, twilight, time },
      vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
      fragmentShader: shoreFragment,
    }),
  );
  const water = new Mesh(
    new PlaneGeometry(240, 72, 160, 96),
    new ShaderMaterial({
      uniforms: { mirror: { value: mirror.texture }, time, daylight, twilight },
      vertexShader: waterVertex,
      fragmentShader: waterFragment,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.z = -36;

  const boat = new Group();
  const b = new Builder(),
    g = new Builder(),
    color = "#327cd9";
  ship({ b, g, color, halos: [] });
  const hull = new Mesh(
    b.finish()!,
    new MeshStandardMaterial({ vertexColors: true }),
  );
  const cloth = new Mesh(
    sails(color),
    new MeshStandardMaterial({ side: DoubleSide, vertexColors: true }),
  );
  const lamps = new Mesh(
    g.finish()!,
    new MeshBasicMaterial({ vertexColors: true }),
  );
  boat.add(hull, cloth, lamps);
  boat.rotation.y = -0.5;
  const sky = new HemisphereLight(0xb6d9ff, 0x36679a);
  const sun = new DirectionalLight();
  scene.add(shore, water, boat, sky, sun);

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let visible = false;
  let frame = 0;
  let last = 0;
  function draw() {
    const t = time.value;
    boat.rotation.z = 0.035 * Math.sin(t * 1.35);
    boat.rotation.x = 0.05 * Math.sin(t * 0.94);
    boat.position.y = 0.055 * Math.cos(t * 1.7);
    water.visible = false;
    renderer.setRenderTarget(mirror);
    renderer.render(scene, reflected);
    renderer.setRenderTarget(null);
    water.visible = true;
    renderer.render(scene, camera);
  }
  function tick(now: number) {
    if (now - last >= 1000 / 30 - 1) {
      time.value += Math.min((now - last) / 1000, 0.09);
      last = now;
      draw();
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    if (!visible || document.hidden) return;
    // Hanoi uses UTC+7 year round. Blend continuously through dawn and dusk.
    const hour = (Date.now() / 3600000 + 7) % 24;
    const day = smooth(5, 7.5, hour) * (1 - smooth(16.5, 19, hour));
    daylight.value = day;
    twilight.value = 4 * day * (1 - day);
    sky.intensity = 1.1 + day * 1.25;
    sun.position.set(-10 * Math.sin((hour * Math.PI) / 12), 3 + 6 * day, 4);
    sun.color.setRGB(
      0.34 + day + twilight.value,
      0.56 + 0.4 * day,
      1 - twilight.value * 0.53,
    );
    sun.intensity = 1.2 + day * 1.3;
    draw();
    if (!reduced.matches) frame = requestAnimationFrame(tick);
  }
  function resize() {
    const width = host.clientWidth,
      height = host.clientHeight;
    if (!width || !height) return;
    const aspect = width / height;
    const ratio = Math.min(window.devicePixelRatio, 1.5, 2400 / width);
    renderer.setSize(
      Math.round(width * ratio),
      Math.round(height * ratio),
      false,
    );
    mirror.setSize(Math.round(width * 0.68), Math.round(height * 0.68));
    for (const cam of [camera, reflected]) {
      const sign = cam === camera ? 1 : -1;
      cam.position.y = sign * 3.5;
      cam.setViewOffset(width, height, 0, sign * height * 0.11, width, height);
    }
    const viewHeight = 2 * Math.tan((camera.fov * Math.PI) / 360);
    const span = 72 * viewHeight * aspect;
    water.scale.x = Math.max(1, span / 240);
    shore.scale.set(Math.max(span, 100), 72 * viewHeight * 0.48, 1);
    shore.position.set(
      (shore.scale.x - span) * 0.37,
      shore.scale.y / 2 - 0.09,
      -72,
    );
    const narrow = 1 - smooth(1.2, 2.4, aspect);
    boat.scale.setScalar(Math.min(1.02, aspect * 0.76));
    boat.position.set(
      36 * viewHeight * aspect * (0.16 + 0.19 * narrow),
      0,
      -36,
    );
    sync();
  }
  const size = new ResizeObserver(resize);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  resize();
  size.observe(host);
  visibility.observe(host);
  host.append(renderer.domElement);
  const timer = window.setInterval(sync, 60000);
  reduced.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  renderer.domElement.addEventListener("webglcontextrestored", sync);
  return () => {
    size.disconnect();
    visibility.disconnect();
    reduced.removeEventListener("change", sync);
    document.removeEventListener("visibilitychange", sync);
    renderer.domElement.removeEventListener("webglcontextrestored", sync);
    clearInterval(timer);
    cancelAnimationFrame(frame);
    for (const mesh of [shore, water, hull, cloth, lamps]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    panorama.dispose();
    mirror.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
