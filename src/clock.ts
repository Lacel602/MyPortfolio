// Kept free of three.js so the page shell can read it without the 3D bundle.
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// The village keeps Hanoi time (UTC+7, no daylight saving), the same clock as
// the homepage cover. `?hour=20.5` pins the clock for previews and screenshots.
const pinned = Number.parseFloat(new URLSearchParams(location.search).get("hour") ?? "");
export function hanoiHour() {
  if (Number.isFinite(pinned)) return ((pinned % 24) + 24) % 24;
  return (Date.now() / 3600000 + 7) % 24;
}
/** 0 at night, 1 by day; dawn 05:00–07:30, dusk 16:30–19:00. */
export const daylight = (hour = hanoiHour()) => smooth(5, 7.5, hour) * (1 - smooth(16.5, 19, hour));
