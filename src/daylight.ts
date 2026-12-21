import { Color, Vector3 } from "three";
import { smooth } from "./geo";
import { toWorld } from "./village";
import { daylight, hanoiHour } from "./clock";

export { hanoiHour };

const mixed = (night: string, day: string, dusk?: string) => ({
  night: new Color(night),
  day: new Color(day),
  dusk: new Color(dusk ?? day),
});
const palette = {
  zenith: mixed("#040a1f", "#2f86e6", "#38559c"),
  horizon: mixed("#14254f", "#bfe7ff", "#ffb48a"),
  sun: mixed("#8fb0ff", "#ffe2b8", "#ffab6b"),
  sky: mixed("#5274d6", "#cfe9ff", "#ffd0b4"),
  soil: mixed("#2b2050", "#6b8a4a", "#6d5a4a"),
  fill: mixed("#7a62e0", "#9fc8ff", "#b48cff"),
  deep: mixed("#020b24", "#0a55b2", "#1d3f86"),
  mid: mixed("#05254a", "#1599cc", "#2a6ea8"),
  shallow: mixed("#0b4a62", "#3ddcd2", "#5cc6c4"),
};
type Key = keyof typeof palette;

/** Shared, mutable lighting state. Shaders keep references to these uniforms. */
export const sky = {
  day: { value: 1 },
  twilight: { value: 0 },
  night: { value: 0 },
  sunDir: { value: new Vector3(0, 1, 0) },
  moonDir: { value: new Vector3(0, 1, 0) },
  ...(Object.fromEntries(Object.keys(palette).map((k) => [k, { value: new Color() }])) as Record<
    Key,
    { value: Color }
  >),
  hour: 12,
  sunIntensity: 2.5,
  hemiIntensity: 1.05,
  ambientIntensity: 0.18,
  fillIntensity: 0.55,
  /** Position for the shadow-casting light: the sun by day, the moon by night. */
  light: new Vector3(),
};

const noon = (() => {
  const [x, z] = toWorld(-9, -6);
  return new Vector3(x, 15, z);
})();
const moon = new Vector3(-noon.x * 0.6, 13, -noon.z * 0.6 + 4);
const up = new Vector3(0, 1, 0);

export function updateSky(hour = hanoiHour()) {
  // Blend continuously through dawn (5:00–7:30) and dusk (16:30–19:00).
  const day = daylight(hour);
  const twilight = 4 * day * (1 - day);
  sky.hour = hour;
  sky.day.value = day;
  sky.twilight.value = twilight;
  sky.night.value = 1 - day;
  for (const key of Object.keys(palette) as Key[]) {
    const { night, day: lit, dusk } = palette[key];
    sky[key].value.copy(night).lerp(lit, day).lerp(dusk, twilight * 0.85);
  }
  // The sun swings east to west around the art-directed noon position and
  // dips toward the horizon at the ends of the day; the moon takes over after dark.
  const swing = ((hour - 12) / 6) * 0.95;
  const lit = sky.light.copy(noon).applyAxisAngle(up, -swing);
  lit.y = 4 + 11 * Math.max(0, Math.cos(swing * 0.9)) * (0.35 + 0.65 * day);
  sky.sunDir.value.copy(lit).normalize();
  sky.moonDir.value.copy(moon).normalize();
  // A high moon on the far side keeps night shadows soft and readable.
  lit.lerp(moon, 1 - smooth(0.2, 0.65, day));
  sky.sunIntensity = 0.55 + 1.95 * day;
  sky.hemiIntensity = 0.42 + 0.63 * day;
  sky.ambientIntensity = 0.12 + 0.06 * day;
  sky.fillIntensity = 0.3 + 0.25 * day;
  return sky;
}
updateSky();
