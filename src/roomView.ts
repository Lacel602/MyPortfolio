import { useSyncExternalStore } from "react";
import type { Vector3 } from "three";
import { sound } from "./audio";
import { projectYears, type Entry } from "./content";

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
  kind: "library" | "gallery";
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

let opening: number | undefined;

export function lookAt(wall: Wall | null) {
  clearTimeout(opening);
  if (wall && wall !== state.wall) {
    sound.unlock();
    sound.zoom();
    gaze.last = wall;
  }
  gaze.wall = wall;
  state.wall = wall;
  emit();
}
export function openAfterMotion(reading: Reading, delay: number) {
  clearTimeout(opening);
  opening = window.setTimeout(() => read(reading), delay);
}
export function read(reading: Reading | null) {
  clearTimeout(opening);
  if (!reading && state.reading?.kind === "project") sound.bookPlace();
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
  clearTimeout(opening);
  document.documentElement.classList.remove("exhibit-hover");
  gaze.last = null;
  gaze.k = 0;
  gaze.wall = null;
  state.wall = null;
  state.reading = null;
  emit();
}
export const useWall = () => useSyncExternalStore(subscribe, () => state.wall);
export const useReading = () => useSyncExternalStore(subscribe, () => state.reading);

// Keep the camera in front of the furnishings and fit the entire collection.
// A portrait gallery wraps into two columns at this width.
export const PORTRAIT_WIDTH = 3.5;
export const WALL_DISTANCE = 2.8;
export function wallFov(wall: Wall, aspect: number) {
  const width = aspect < 1 && wall.kind === "gallery" ? PORTRAIT_WIDTH : wall.width;
  const viewHeight = Math.max(wall.height * 1.16, (width + 0.25) / aspect);
  return 2 * Math.atan(viewHeight / (2 * WALL_DISTANCE)) * 180 / Math.PI;
}

/* ------------------------------ Shelf data ------------------------------ */
export const SHELF_YEARS = ["2024", "2025", "2026"];
/** A project sits on the shelf of the year it shipped (the last year of its period). */
export const shelfYear = (project: Entry) => projectYears(project).at(-1) ?? "";
const started = (project: Entry) => project.period?.[0] ?? project.year ?? "";
export const buildShelves = (projects: Entry[]) => SHELF_YEARS.map((year) => ({
  year,
  books: projects
    .filter((project) => shelfYear(project) === year)
    .sort((a, b) => started(a).localeCompare(started(b)) || (a.order ?? 99) - (b.order ?? 99)),
}));

const illustrations: Record<string, string> = {
  "kawaii-tower": "/home/kawaii-tower.webp",
  "hyper-ragdoll": "/home/hyper-ragdoll.webp",
  "bike-skate-obby": "/home/bike-skate-obby.webp",
};
/** Concept art for a project, when there is any. */
export const artFor = (entry: Entry) => illustrations[entry.slug];
