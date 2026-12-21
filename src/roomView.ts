import { useSyncExternalStore } from "react";
import { Vector3 } from "three";
import { cases, projectYears, projects, type Entry } from "./content";

/*
 * What a room shows and what the visitor is looking at in it. The 3D room
 * writes here (a wall to walk up to, a book or frame to open); the camera
 * and the DOM reader read from it.
 */
export type Wall = {
  /** Centre of the display on the wall, in room space. */
  center: Vector3;
  /** Direction the display faces (toward the visitor). */
  normal: Vector3;
  width: number;
  height: number;
};
export type Reading =
  | { kind: "project"; entry: Entry }
  | { kind: "study"; entry: Entry; look: "frame" | "screen" }
  | { kind: "about" };

const state = { wall: null as Wall | null, reading: null as Reading | null };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** Camera state the room view eases toward (read every frame, not reactive). */
export const gaze = { wall: null as Wall | null, last: null as Wall | null, k: 0 };

export function lookAt(wall: Wall | null) {
  if (wall) gaze.last = wall;
  gaze.wall = wall;
  state.wall = wall;
  emit();
}
export function read(reading: Reading | null) {
  state.reading = reading;
  emit();
}
/** Step back one level: close the reader, then leave the wall. Returns false if there was nothing to undo. */
export function stepBack() {
  if (state.reading) read(null);
  else if (state.wall) lookAt(null);
  else return false;
  return true;
}
export function resetExhibits() {
  gaze.wall = null;
  state.wall = null;
  state.reading = null;
  emit();
}
export const useWall = () => useSyncExternalStore(subscribe, () => state.wall);
export const useReading = () => useSyncExternalStore(subscribe, () => state.reading);

/** Field of view while standing at a wall: wider, so the camera can come close. */
export const WALL_FOV = 64;
/**
 * Pose that fits a wall display in view at this aspect ratio. A display too
 * wide for a narrow screen is framed by its height and panned with `pan`
 * (-1 to 1) instead.
 */
export function wallPose(wall: Wall, aspect: number, pan: number, pos: Vector3, target: Vector3) {
  const tan = Math.tan((WALL_FOV / 2) * (Math.PI / 180));
  const tall = wall.height / 2 / tan;
  const wide = wall.width / 2 / (tan * aspect);
  const distance = Math.max(tall, Math.min(wide, tall * 1.15)) * 1.06 + 0.15;
  const overflow = Math.max(0, wall.width / 2 - distance * tan * aspect + 0.1);
  // Sideways along the wall: the normal turned a quarter to the right.
  const sx = -wall.normal.z,
    sz = wall.normal.x;
  target.copy(wall.center);
  target.x += sx * pan * overflow;
  target.z += sz * pan * overflow;
  pos.copy(target).addScaledVector(wall.normal, distance);
  pos.y += 0.1;
}

/* ------------------------------ Shelf data ------------------------------ */
export const SHELF_YEARS = ["2024", "2025", "2026"];
/** A project sits on the shelf of the year it shipped (the last year of its period). */
export const shelfYear = (project: Entry) => projectYears(project).at(-1) ?? "";
const started = (project: Entry) => project.period?.[0] ?? project.year ?? "";
export const shelves = SHELF_YEARS.map((year) => ({
  year,
  books: projects
    .filter((project) => shelfYear(project) === year)
    .sort((a, b) => started(a).localeCompare(started(b)) || (a.order ?? 99) - (b.order ?? 99)),
}));
export const studiesFor = (domain: string) => cases.filter((entry) => entry.domain === domain);

const illustrations: Record<string, string> = {
  "kawaii-tower": "/home/kawaii-tower.webp",
  "hyper-ragdoll": "/home/hyper-ragdoll.webp",
  "bike-skate-obby": "/home/bike-skate-obby.webp",
};
/** Concept art for a project, when there is any. */
export const artFor = (entry: Entry) => illustrations[entry.slug];
