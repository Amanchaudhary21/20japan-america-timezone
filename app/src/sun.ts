const RAD = Math.PI / 180;

export interface SunPosition {
  /** Latitude where the Sun is straight overhead, in degrees. */
  lat: number;
  /** Longitude where the Sun is straight overhead, in degrees. */
  lon: number;
  /** Direction of the Sun among the stars (ecliptic longitude), in radians. The Earth is on the opposite side. */
  path: number;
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
  const utcMinutes = (ms / 60_000) % 1440;
  return {
    lat: Math.asin(Math.sin(e) * Math.sin(l)) / RAD,
    lon: wrap(-(utcMinutes - 720 + eot) / 4),
    path: l,
  };
}

/** Height of the Sun above the horizon at a place, in degrees. */
export function sunAltitude(sun: SunPosition, lat: number, lon: number): number {
  const s = Math.sin(lat * RAD) * Math.sin(sun.lat * RAD)
    + Math.cos(lat * RAD) * Math.cos(sun.lat * RAD) * Math.cos((lon - sun.lon) * RAD);
  return Math.asin(s) / RAD;
}

function wrap(deg: number): number {
  return ((((deg + 180) % 360) + 360) % 360) - 180;
}
