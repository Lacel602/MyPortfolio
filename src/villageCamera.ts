import { MathUtils, PerspectiveCamera, Vector3 } from "three";
import { coast, pier, sites, toWorld } from "./village";
import { houses, houseToWorld } from "./buildings";

export const FOV = 30;
const elevation = MathUtils.degToRad(47);
const azimuth = MathUtils.degToRad(29);
// The camera always looks along -outward, so cottage doors (which face the
// camera side) stay readable across screen sizes.
export const outward = new Vector3().setFromSphericalCoords(1, Math.PI / 2 - elevation, azimuth);
const right = new Vector3(outward.z, 0, -outward.x).normalize();
const up = new Vector3().crossVectors(outward, right);

export type Pose = { pos: Vector3; target: Vector3 };
export const pose = (): Pose => ({ pos: new Vector3(), target: new Vector3() });

const fitPoints: Vector3[] = [];
for (let k = 0; k < 48; k++) {
  const a = (k / 48) * Math.PI * 2;
  const r = coast(a) - 0.2;
  fitPoints.push(new Vector3(Math.sin(a) * r, 0.1, Math.cos(a) * r));
}
houses.forEach((h, i) => fitPoints.push(new Vector3(...houseToWorld(i, [0, h.top, 0]))));
for (const [u, v] of [
  [pier.u1 + 0.2, pier.v - 1.5],
  [sites[5].u + 3, sites[5].v - 0.85],
] as [number, number][]) {
  const [x, z] = toWorld(u, v);
  fitPoints.push(new Vector3(x, 0, z));
}
const d = new Vector3();
export function overviewPose(aspect: number, out: Pose) {
  const tanV = Math.tan(MathUtils.degToRad(FOV / 2)) * 0.9;
  const tanH = tanV * aspect * 1.02;
  out.target.set(0, 0.8, 0);
  let D = 0;
  for (let iter = 0; iter < 3; iter++) {
    D = 0;
    for (const p of fitPoints) {
      d.subVectors(p, out.target);
      const x = d.dot(right),
        y = d.dot(up),
        z = d.dot(outward);
      D = Math.max(D, z + Math.abs(x) / tanH, z + Math.abs(y) / tanV);
    }
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (const p of fitPoints) {
      d.subVectors(p, out.target);
      const depth = D - d.dot(outward);
      const sx = d.dot(right) / (depth * tanH),
        sy = d.dot(up) / (depth * tanV);
      minX = Math.min(minX, sx);
      maxX = Math.max(maxX, sx);
      minY = Math.min(minY, sy);
      maxY = Math.max(maxY, sy);
    }
    out.target
      .addScaledVector(right, ((minX + maxX) / 2) * D * tanH)
      .addScaledVector(up, ((minY + maxY) / 2) * D * tanV);
  }
  out.pos.copy(out.target).addScaledVector(outward, D);
  return out;
}

// The homepage cover: low over the water on the overview's own bearing, so
// stepping into the world is one smooth crane up and over the shore.
const heroDir = new Vector3();
export function heroPose(aspect: number, out: Pose, time = 0) {
  const tanV = Math.tan(MathUtils.degToRad(FOV / 2));
  const tanH = tanV * aspect;
  // Fit the island to about two thirds of the width (cropping it on phones).
  // The camera skims the water, so the village rises off the horizon in the
  // top third and the lower part of the cover is open lake behind the name.
  const D = Math.min(52, Math.max(40, 34 / (0.6 * 2 * tanH)));
  const drift = 0.045 * Math.sin(time * 0.06);
  heroDir.set(Math.sin(azimuth + drift), 0, Math.cos(azimuth + drift));
  out.pos.copy(heroDir).multiplyScalar(D);
  out.pos.y = 2.6 + 0.012 * D + 0.15 * Math.sin(time * 0.21);
  out.target.set(0, out.pos.y - D * Math.tan(MathUtils.degToRad(aspect < 1.6 ? 4.6 : 6)), 0);
  return out;
}

// Poses for the walk-in: framed square on the door, then pushed through it.
export function doorPoses(i: number) {
  const site = sites[i];
  const h = houses[i];
  const n = new Vector3(site.fx, 0, site.fz).normalize();
  const door = new Vector3(...houseToWorld(i, [0, h.sill + h.doorH * 0.55, h.doorZ]));
  if (h.ship) {
    // Broadside on, low over the water, then a push in toward the hull.
    const mid = new Vector3(...houseToWorld(i, [0, 1.6, 0]));
    return {
      door,
      normal: n,
      far: { pos: mid.clone().addScaledVector(n, 9.5).add(new Vector3(0, 1.4, 0)), target: mid.clone().add(new Vector3(0, -0.1, 0)) },
      near: { pos: mid.clone().addScaledVector(n, 3.2).add(new Vector3(0, -0.2, 0)), target: mid.clone().addScaledVector(n, -2).add(new Vector3(0, -0.4, 0)) },
    };
  }
  return {
    door,
    normal: n,
    far: { pos: door.clone().addScaledVector(n, 7.2).add(new Vector3(0, 2.4, 0)), target: door.clone().add(new Vector3(0, 0.35, 0)) },
    near: { pos: door.clone().addScaledVector(n, 0.5).add(new Vector3(0, 0.04, 0)), target: door.clone().addScaledVector(n, -3) },
  };
}

export function applyPose(camera: PerspectiveCamera, p: Pose) {
  camera.position.copy(p.pos);
  camera.lookAt(p.target);
}

const projected = new Vector3();
const roofs = houses.map((h, i) => new Vector3(...houseToWorld(i, [0, h.top + 0.3, 0])));
export function placeSigns(
  camera: PerspectiveCamera,
  width: number,
  height: number,
  player: Vector3,
  labels: (HTMLButtonElement | null)[],
  hint: HTMLDivElement | null,
  hidden: boolean,
) {
  projected.copy(player).setY(player.y + 0.9).project(camera);
  const px = (projected.x * 0.5 + 0.5) * width,
    py = (-projected.y * 0.5 + 0.5) * height;
  // Anchor the speech tail to the player, even at the edges of the viewport.
  const w = hint?.offsetWidth ?? 0, h = hint?.offsetHeight ?? 0;
  const center = px - w / 2;
  const scale = height / (2 * Math.tan(camera.fov * Math.PI / 360) * camera.position.distanceTo(player));
  const above = py - scale * 0.62 - 10 - h;
  const below = py + scale * 1.23 + 10;
  // Find the usable horizontal interval on either side of the character.
  let topLeft = 8, bottomLeft = 8, topRight = width - 8, bottomRight = width - 8;
  for (let i = 0; i < labels.length; i++) {
    const sign = labels[i];
    if (!sign) continue;
    projected.copy(roofs[i]).project(camera);
    const x = (projected.x * 0.5 + 0.5) * width,
      y = Math.max(sign.offsetHeight + 6, (-projected.y * 0.5 + 0.5) * height - 6);
    const half = sign.offsetWidth / 2;
    const overlapsPlayer =
      Math.abs(px - x) < half + 24 && py - y < sign.offsetHeight + 40 && py - y > -10;
    sign.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    sign.style.visibility =
      hidden || projected.z > 1 || projected.y > 1 || overlapsPlayer || x < half || x > width - half || y > height
        ? "hidden"
        : "visible";
    if (hint && sign.style.visibility === "visible") {
      const top = y - sign.offsetHeight - 4;
      if (top < above + h && y + 8 > above) {
        if (x < px) topLeft = Math.max(topLeft, x + half + 4);
        else topRight = Math.min(topRight, x - half - 4);
      }
      if (top < below + h && y + 8 > below) {
        if (x < px) bottomLeft = Math.max(bottomLeft, x + half + 4);
        else bottomRight = Math.min(bottomRight, x - half - 4);
      }
    }
  }
  if (hint) {
    const topX = Math.max(topLeft, Math.min(topRight - w, center));
    const bottomX = Math.max(bottomLeft, Math.min(bottomRight - w, center));
    const topCost = above < 68 || topX + w > topRight ? Infinity : Math.abs(topX - center);
    const bottomCost = below + h > height - 80 || bottomX + w > bottomRight ? Infinity : Math.abs(bottomX - center);
    const flip = bottomCost < topCost;
    const left = flip ? bottomX : topX;
    hint.classList.toggle("below", flip);
    hint.style.visibility = hidden || Math.min(topCost, bottomCost) > w * 0.65 ? "hidden" : "visible";
    hint.style.setProperty("--tail", Math.round(px - left) + "px");
    hint.style.transform = `translate(${Math.round(left)}px, ${Math.round(flip ? below : above)}px)`;
  }
}
