import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  SphereGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const sites = [
  "#f45144",
  "#4275ed",
  "#a760d7",
  "#1dac96",
  "#f79722",
  "#ea538b",
].map((color, i) => ({
  color,
  x: ((i % 3) - 1) * 6.8,
  z: i < 3 ? -4.5 : 4.5,
}));
const wood = "#803f2a",
  cream = "#ffedbb",
  timber = "#552e29";
type XYZ = [number, number, number];
// Batch fixed scenery into one vertex-colored mesh per clickable object.
function builder() {
  const parts: BufferGeometry[] = [];
  function add(g: BufferGeometry, at: XYZ, tint: string, angle = 0) {
    const c = new Color(tint);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    g.setAttribute("color", new Float32BufferAttribute(colors, 3));
    g.rotateZ(angle).translate(...at);
    parts.push(g);
  }
  return {
    ball: (at: XYZ, size: XYZ, tint: string, angle = 0) =>
      add(new SphereGeometry(1, 10, 7).scale(...size), at, tint, angle),
    box: (at: XYZ, size: XYZ, tint: string, angle = 0) =>
      add(new BoxGeometry(...size), at, tint, angle),
    round: (at: XYZ, top: number, bottom: number, h: number, tint: string) =>
      add(new CylinderGeometry(top, bottom, h, 16), at, tint),
    finish: () => mergeGeometries(parts),
  };
}
function cottage({ color }: (typeof sites)[number], i: number) {
  const { ball, box, round, finish } = builder();
  const h = [1.85, 2.2, 1.8, 1.65, 1.7, 1.55][i];
  ball([0.22, 0.025, 0.05], [2.15, 0.06, 1.86], "#61994d");
  round([0, h / 2, 0], 1.55, 1.62, h, cream);
  round([0, 0.16, 0], 1.66, 1.66, 0.3, wood);
  round([0, h, 0], 2.03, 1.97, 0.19, timber);
  for (let n = 0; n < 3; n++) {
    const radius = 2.15 - n * 0.57;
    round([0, h + 0.42 + n * 0.52, 0], radius - 0.79, radius, 0.69, color);
    round(
      [0, h + 0.075 + n * 0.52, 0],
      radius,
      radius - 0.02,
      0.075,
      "#783747",
    );
  }
  round([0, h + 1.97, 0], 0.05, 0.52, 0.62, color);
  ball([0, h + 2.28, 0], [0.14, 0.16, 0.14], "#ffcc44");
  if (i % 2 === 0) {
    box([1.06, h + 0.92, -0.42], [0.5, 1.55, 0.48], "#b45139");
    box([1.06, h + 1.73, -0.42], [0.64, 0.19, 0.64], cream);
  } else {
    round([0, h + 2.6, 0], 0.04, 0.05, 0.84, timber);
    box(
      [0.39, h + 2.79, 0],
      [0.75, 0.4, 0.07],
      i === 1 ? "#ff4943" : "#fff7be",
    );
  }
  for (const side of [-1, 1]) {
    const x = side * 1.06;
    ball([x, 1, 1.15], [0.41, 0.44, 0.22], wood);
    ball([x, 1, 1.2], [0.33, 0.35, 0.2], "#ffc44c");
    box([x, 1, 1.4], [0.06, 0.72, 0.05], wood);
    box([x, 1, 1.4], [0.67, 0.06, 0.05], wood);
    box([x, 0.54, 1.28], [0.84, 0.22, 0.37], wood);
    for (let j = -1; j <= 1; j++)
      ball(
        [x + j * 0.24, 0.73, 1.42],
        [0.14, 0.14, 0.14],
        j === 0 ? "#fff9eb" : "#ff6086",
      );
  }
  box([0, 0.56, 1.61], [1.02, 1.12, 0.24], timber);
  ball([0, 1.07, 1.61], [0.51, 0.48, 0.12], timber);
  box([0, 0.54, 1.75], [0.81, 1.03, 0.08], wood);
  ball([0, 1.04, 1.75], [0.41, 0.38, 0.05], wood);
  ball([0.26, 0.6, 1.83], [0.08, 0.08, 0.08], "#ffdc69");
  box([0, 0.1, 1.94], [1.4, 0.18, 0.54], "#e8bd93");
  return finish();
}
export const houses = sites.map(cottage);
function landscape() {
  const { ball, box, round, finish } = builder();
  box([0, -0.76, 0], [120, 0.1, 120], "#449ee8");
  box([0, -0.46, 0], [22.6, 0.72, 16.7], "#d8a56d");
  box([0, -0.17, 0], [22.9, 0.35, 16.8], "#88c955");
  box([0, 0.016, 0], [22.8, 0.02, 3.45], "#f3ce8a");
  for (const x of [-3.4, 3.4]) box([x, 0.014, 0], [1.9, 0.02, 16.6], "#f3ce8a");
  for (const { x, z } of sites)
    box([x, 0.019, z + 1.85], [1.48, 0.02, 2.6], "#f3ce8a");
  for (let i = 0; i < 110; i++) {
    const x = Math.sin(i * 17.31) * 11.1,
      z = Math.cos(i * 3.91) * 1.52;
    ball(
      [x, 0.028, z],
      [0.07 + (i % 4) * 0.035, 0.009, 0.07],
      i % 2 ? "#e9b879" : "#ffe1a2",
    );
  }
  for (let i = 0; i < 52; i++) {
    const x = (i % 2 ? -1 : 1) * (11.9 + ((i * 1.4) % 8));
    box(
      [x, -0.695, Math.sin(i * 1.7) * 13],
      [0.45 + (i % 4) * 0.34, 0.015, 0.09],
      "#a5e7ff",
    );
  }
  function tree(x: number, z: number, s: number) {
    ball([x, 0.01, z], [1.04 * s, 0.05, 0.85 * s], "#60994d");
    round([x, 0.65 * s, z], 0.14 * s, 0.24 * s, 1.35 * s, wood);
    ball([x, 1.61 * s, z], [1.03 * s, 1.1 * s, 0.99 * s], "#2d9959");
    ball(
      [x - 0.29 * s, 2.15 * s, z],
      [0.86 * s, 0.99 * s, 0.86 * s],
      "#58bc4c",
    );
    ball(
      [x + 0.5 * s, 1.96 * s, z + 0.28 * s],
      [0.63 * s, 0.7 * s, 0.6 * s],
      "#86ce44",
    );
    for (let j = 0; j < 3; j++)
      ball(
        [x + (j - 1) * 0.52 * s, (1.7 + (j % 2) * 0.51) * s, z + 0.94 * s],
        [0.14, 0.15, 0.14],
        "#ff603c",
      );
  }
  for (const side of [-1, 1]) {
    for (const z of [-7, -4.6, -2.8, 3.3, 6.6])
      tree(side * 10.25, z, z === -7 ? 1.32 : 0.84);
    for (const x of [1.8, 5.1, 8.1]) tree(side * x, -7.25, 1.05);
    for (const x of [0, 6.8, -6.8]) {
      for (let j = -2; j <= 2; j++)
        box([x + j * 0.87, 0.37, side * 7.76], [0.15, 0.74, 0.17], cream);
      box([x, 0.46, side * 7.76], [3.76, 0.17, 0.12], cream);
      for (const offset of [-2.14, 2.14]) {
        const px = x + offset,
          pz = side * 3.07;
        ball([px, 0.27, pz], [0.53, 0.48, 0.58], "#419c47");
        for (let j = 0; j < 5; j++)
          ball(
            [px + Math.cos(j * 2) * 0.36, 0.64, pz + Math.sin(j * 2) * 0.34],
            [0.127, 0.122, 0.127],
            j % 2 ? "#ffd635" : "#fffade",
          );
      }
    }
  }
  return finish();
}
export const ground = landscape();
