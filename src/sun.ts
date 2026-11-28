/* Sun and sky for a time of day. The plan's north is up (-y), so in 3D
 * north is -z and east is +x. The sun rises at 05:00 a little north of east,
 * is due south and 65° high at noon, and sets at 19:00 a little north of
 * west: a simple mid-latitude summer day, for mood and shadows, not a
 * solar-position calculation. */

export const SUN_MIN = 5;
export const SUN_MAX = 21;
const NOON_HEIGHT = 65,
  SUNRISE = 5,
  DAY_LENGTH = 14;

export type SunState = {
  /** Unit vector from the scene toward the sun (three.js x, y, z). */
  dir: [number, number, number];
  /** Degrees above the horizon (negative at night). */
  elevation: number;
  /** 0 at night, 1 in full daylight. */
  day: number;
  sunColor: string;
  skyColor: string;
  groundColor: string;
  background: string;
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
function mix(a: string, b: string, t: number) {
  const p = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  return (
    "#" +
    [0, 1, 2]
      .map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t).toString(16).padStart(2, "0"))
      .join("")
  );
}

export function sunAt(hour: number): SunState {
  const h = Math.min(SUN_MAX, Math.max(SUN_MIN, hour)),
    elevation = NOON_HEIGHT * Math.sin((Math.PI * (h - SUNRISE)) / DAY_LENGTH),
    swing = ((h - 12) / 6) * (Math.PI / 2), // 0 = south, -90° = east
    e = (Math.max(elevation, 2) * Math.PI) / 180, // keep a low light below the horizon
    dir: [number, number, number] = [
      -Math.sin(swing) * Math.cos(e),
      Math.sin(e),
      Math.cos(swing) * Math.cos(e),
    ],
    day = smooth(-6, 12, elevation),
    golden = 1 - smooth(4, 30, elevation); // warm near the horizon
  // Sky: night blue -> dusk peach -> day haze.
  const dayBg = "#e8e8df",
    duskBg = "#ecc7a0",
    nightBg = "#1f2633",
    background =
      elevation < 0 ? mix(nightBg, duskBg, smooth(-8, 0, elevation)) : mix(dayBg, duskBg, golden * 0.85);
  return {
    dir,
    elevation,
    day,
    sunColor: mix("#fff0d5", "#ff9447", golden),
    skyColor: mix("#3c4a6e", mix("#fff6e4", "#ffd2a6", golden), day),
    groundColor: mix("#2a2d33", "#9a9b87", day),
    background,
  };
}

/** "06:30" */
export const clock = (hour: number) => {
  const m = Math.round(hour * 60);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
