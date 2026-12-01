// Day and night: the island clock, sky colours and how dark the world gets.
// Time t is the fraction of one full day: 0 is 06:00 at dawn, 0.25 is noon,
// 0.5 is 18:00 at sunset, 0.75 is midnight and 1 is 06:00 again.

/** Seconds for one full day-night cycle. */
export const DAY_LENGTH_SECONDS = 300;

/** The hour of day (0-24) for a day fraction t. */
export function hourOf(t) {
  return (6 + t * 24) % 24;
}

/** True while wolves hunt, from dusk until just before dawn. */
export function isNight(t) {
  return t >= 0.62 && t < 0.97;
}

/** True in the orange hour around sunset. */
export function isDusk(t) {
  return t >= 0.48 && t < 0.64;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smooth(a, b, v) {
  const x = clamp01((v - a) / (b - a));
  return x * x * (3 - 2 * x);
}

/**
 * How dark the night overlay is, 0 in daylight up to 0.85 in deep night.
 * Ramps up after sunset and back down before dawn.
 */
export function darknessLevel(t) {
  if (t < 0.55) return 0;
  if (t < 0.68) return 0.85 * smooth(0.55, 0.68, t);
  if (t < 0.94) return 0.85;
  if (t < 0.99) return 0.85 * (1 - smooth(0.94, 0.99, t));
  return 0;
}

/**
 * Warm wash of colour over the world: orange at sunset, faint pink at dawn.
 * Returns { r, g, b, alpha } to paint over the scene, or null when the sky
 * is plain daylight.
 */
export function ambientTint(t) {
  // Sunset: a bell centred on t = 0.55.
  const dusk = Math.exp(-Math.pow((t - 0.55) / 0.09, 2));
  if (dusk > 0.05) return { r: 255, g: 122, b: 40, alpha: 0.32 * dusk };
  // Dawn: a bell centred on t = 0 (wraps to 1).
  const dawnT = t < 0.5 ? t : t - 1;
  const dawn = Math.exp(-Math.pow(dawnT / 0.05, 2));
  if (dawn > 0.05) return { r: 255, g: 170, b: 150, alpha: 0.14 * dawn };
  return null;
}

/** "Day 2 · 21:40" for the HUD clock. */
export function clockLabel(t, day) {
  const h = hourOf(t);
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  const pad = (n) => String(n).padStart(2, '0');
  return `Day ${day} · ${pad(hh)}:${pad(mm)}`;
}

/** Sun or moon, for the little icon beside the clock. */
export function skyBody(t) {
  return isNight(t) ? 'moon' : 'sun';
}
