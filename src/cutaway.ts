import { Vector3, type Material, type WebGLProgramParametersWithUniforms } from "three";

// While the camera flies to a door, anything between the lens and the door
// is dissolved inside a tube around that line, so another building or tree
// never hides the walk-in. The tube narrows to nothing near the door itself.
export const cut = {
  uCutA: { value: new Vector3() },
  uCutB: { value: new Vector3() },
  uCutR: { value: 1.8 },
  uCutOn: { value: 0 },
};

export function injectCut(shader: WebGLProgramParametersWithUniforms) {
  Object.assign(shader.uniforms, cut);
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vCutW;")
    .replace(
      "#include <project_vertex>",
      `#include <project_vertex>
       vec4 cutW = vec4(transformed, 1.);
       #ifdef USE_INSTANCING
         cutW = instanceMatrix * cutW;
       #endif
       vCutW = (modelMatrix * cutW).xyz;`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "#include <common>",
      `#include <common>
       varying vec3 vCutW;
       uniform vec3 uCutA;
       uniform vec3 uCutB;
       uniform float uCutR;
       uniform float uCutOn;`,
    )
    .replace(
      "#include <clipping_planes_fragment>",
      `#include <clipping_planes_fragment>
       if (uCutOn > .001) {
         vec3 ab = uCutB - uCutA;
         float t = clamp(dot(vCutW - uCutA, ab) / max(dot(ab, ab), 1e-4), 0., 1.);
         float d = length(vCutW - uCutA - ab * t);
         float r = uCutR * uCutOn * (1. - smoothstep(.62, .86, t));
         float k = 1. - smoothstep(r * .72, r, d);
         float n = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
         if (k > n * .98 + .01) discard;
       }`,
    );
}

export function cutaway<T extends Material>(material: T): T {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    injectCut(shader);
  };
  // The default cache key is onBeforeCompile's source, which is now this same
  // wrapper for every material: key on the wrapped hook instead.
  const key = previous.toString() + "|cut";
  material.customProgramCacheKey = () => key;
  return material;
}
