const RAD = Math.PI / 180;
const MINUTE = 60_000;

export interface SunPosition {
  /** Latitude where the Sun is straight overhead, in degrees. */
  lat: number;
  /** Longitude where the Sun is straight overhead, in degrees. */
  lon: number;
  /** Equation of time, in minutes. */
  eot: number;
}

/** Low-precision solar position (about 0.01 degrees), enough for day and night. */
export function sunPosition(ms: number): SunPosition {
  const days = ms / 86_400_000 - 10957.5; // days since J2000
  const g = (357.529 + 0.98560028 * days) * RAD;
  const q = 280.459 + 0.98564736 * days;
  const l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const e = (23.439 - 0.00000036 * days) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) / RAD;
  const eot = wrap(q - ra) * 4;
  const utcMinutes = (ms / MINUTE) % 1440;
  return {
    lat: Math.asin(Math.sin(e) * Math.sin(l)) / RAD,
    lon: wrap(-(utcMinutes - 720 + eot) / 4),
    eot,
  };
}

/** Height of the Sun above the horizon at a place, in degrees. */
export function sunAltitude(sun: SunPosition, lat: number, lon: number): number {
  const s = Math.sin(lat * RAD) * Math.sin(sun.lat * RAD)
    + Math.cos(lat * RAD) * Math.cos(sun.lat * RAD) * Math.cos((lon - sun.lon) * RAD);
  return Math.asin(s) / RAD;
}

/** Sunrise and sunset for a calendar day (given as its UTC midnight) at a place. */
export function sunTimes(dayUtc: number, lat: number, lon: number): { rise: number; set: number } | null {
  const noonGuess = dayUtc + (720 - 4 * lon) * MINUTE;
  const sun = sunPosition(noonGuess);
  const cosH = (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * Math.sin(sun.lat * RAD))
    / (Math.cos(lat * RAD) * Math.cos(sun.lat * RAD));
  if (cosH < -1 || cosH > 1) return null;
  const half = (Math.acos(cosH) / RAD) * 4 * MINUTE;
  const noon = noonGuess - sun.eot * MINUTE;
  return { rise: noon - half, set: noon + half };
}

function wrap(deg: number): number {
  return ((((deg + 180) % 360) + 360) % 360) - 180;
}
