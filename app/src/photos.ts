import { type LngLat, type Map as WorldMap, Marker } from 'maplibre-gl';
import type { Key } from './i18n';

/** Photos are looked for from this zoom on, about the size of a city. */
const NEAR = 11;
const API = 'https://commons.wikimedia.org/w/api.php';

interface Photo { title: string; by: string; license: string; page: string; small: string; large: string; lat: number; lon: number }

export interface Photos { language(): void }

/** Real photos of the places in view, from Wikimedia Commons, and links to Street View and Google Maps. */
export function createPhotos(map: WorldMap, host: HTMLElement, t: (key: Key) => string): Photos {
  const bar = document.createElement('div');
  bar.className = 'open-in';
  const street = link('primary'), google = link('');
  bar.append(street, google);
  const head = document.createElement('p');
  const strip = document.createElement('div');
  strip.className = 'strip';
  host.append(bar, head, strip);

  const viewer = document.createElement('dialog');
  viewer.className = 'viewer';
  const big = document.createElement('img');
  const words = document.createElement('p');
  const [back, close, next] = ['‹', '×', '›'].map((sign) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = sign;
    return b;
  });
  const source = link('');
  viewer.append(big, words, source, back, close, next);
  document.body.append(viewer);

  let photos: Photo[] = [];
  let markers: Marker[] = [];
  let at = 0;
  let status: Key | null = 'zoomForPhotos';
  let work: AbortController | null = null;
  let timer = 0;
  /** The searches already done; a small move of the map uses the last one again. */
  const seen: Array<{ at: LngLat; radius: number; found: Photo[] }> = [];

  function link(className: string): HTMLAnchorElement {
    const a = document.createElement('a');
    a.className = `button ${className}`;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }

  function open(index: number): void {
    at = (index + photos.length) % photos.length;
    const p = photos[at];
    big.src = p.small;
    big.alt = p.title;
    const full = new Image();
    full.onload = () => { if (photos[at] === p) big.src = p.large; };
    full.src = p.large;
    words.textContent = `${p.title} · ${t('photoBy')}: ${p.by} · ${p.license}`;
    source.href = p.page;
    if (!viewer.open) viewer.showModal();
  }
  back.addEventListener('click', () => open(at - 1));
  next.addEventListener('click', () => open(at + 1));
  close.addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', (e) => { if (e.target === viewer) viewer.close(); });
  viewer.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') open(at - 1);
    if (e.key === 'ArrowRight') open(at + 1);
  });

  function thumb(p: Photo, index: number, className: string): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = className;
    b.setAttribute('aria-label', p.title);
    const img = document.createElement('img');
    img.src = p.small;
    img.alt = '';
    img.loading = 'lazy';
    b.append(img);
    b.addEventListener('click', (e) => { e.stopPropagation(); open(index); });
    return b;
  }

  function draw(): void {
    markers.forEach((m) => m.remove());
    markers = [];
    // On the map, only as many photos as fit without covering each other.
    const box = map.getContainer();
    // The middle is kept free for the name of the chosen place.
    const taken: Array<{ x: number; y: number }> = [{ x: box.clientWidth / 2, y: box.clientHeight / 2 }];
    photos.forEach((p, i) => {
      if (taken.length > 14) return;
      const spot = map.project([p.lon, p.lat]);
      if (spot.x < 30 || spot.y < 60 || spot.x > box.clientWidth - 30 || spot.y > box.clientHeight - 10) return;
      // Not under the buttons in the corners.
      if (spot.x > box.clientWidth - 170 && spot.y > box.clientHeight - 100) return;
      if ((spot.x > box.clientWidth - 85 && spot.y < 250) || (spot.x < 215 && spot.y < 120)) return;
      if (taken.some((o) => Math.abs(o.x - spot.x) < 58 && Math.abs(o.y - spot.y) < 62)) return;
      taken.push(spot);
      markers.push(new Marker({ element: thumb(p, i, 'photo-pin'), anchor: 'bottom' }).setLngLat([p.lon, p.lat]).addTo(map));
    });
    strip.replaceChildren(...photos.map((p, i) => thumb(p, i, 'shot')));
    strip.scrollLeft = 0;
    strip.hidden = photos.length === 0;
    say();
  }
  function say(): void {
    head.textContent = status ? t(status) : `${t('photosHere')} (${photos.length})`;
  }

  async function look(): Promise<void> {
    const { lat, lng } = map.getCenter().wrap();
    const spot = `${lat.toFixed(6)},${lng.toFixed(6)}`;
    street.href = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${encodeURIComponent(spot)}`;
    google.href = `https://www.google.com/maps/@?api=1&map_action=map&center=${encodeURIComponent(spot)}&zoom=${Math.min(21, Math.round(map.getZoom()) + 1)}&basemap=satellite`;
    bar.hidden = map.getZoom() < NEAR;
    work?.abort();
    if (map.getZoom() < NEAR) { photos = []; status = 'zoomForPhotos'; draw(); return; }
    const mine = new AbortController();
    work = mine;
    const corner = map.getBounds().getNorthEast();
    const radius = Math.round(Math.min(10_000, Math.max(300, map.getCenter().distanceTo(corner))));
    try {
      const middle = map.getCenter().wrap();
      let found = seen.find((s) => s.at.distanceTo(middle) < radius * 0.2 && s.radius < radius * 1.3 && s.radius > radius * 0.75)?.found;
      if (!found) {
        status = 'findingPhotos';
        say();
        found = await near(lat, lng, radius, mine.signal, (some) => { photos = some; status = null; draw(); });
        seen.unshift({ at: middle, radius, found });
        seen.length = Math.min(seen.length, 40);
      }
      if (mine.signal.aborted) return;
      photos = found;
      status = found.length ? null : 'noPhotos';
    } catch {
      if (mine.signal.aborted) return;
      photos = [];
      status = 'photosFailed';
    }
    draw();
  }
  map.on('moveend', () => { clearTimeout(timer); timer = window.setTimeout(look, 800); });

  function language(): void {
    street.textContent = t('streetView');
    google.textContent = t('openGoogle');
    source.textContent = 'Wikimedia Commons';
    back.setAttribute('aria-label', t('before'));
    next.setAttribute('aria-label', t('after'));
    close.setAttribute('aria-label', t('close'));
    say();
  }
  language();
  void look();
  return { language };
}

interface Page {
  pageid: number;
  title: string;
  coordinates?: Array<{ lat: number; lon: number }>;
  imageinfo?: Array<{ mime: string; width: number; url: string; thumburl: string; descriptionurl: string; extmetadata?: Record<string, { value: unknown }> }>;
}

/**
 * Up to 50 photos around a point, spread over the area so that they are not all of one building.
 * The first ones go to `early` at once, because the rest can take some seconds.
 */
async function near(lat: number, lon: number, radius: number, signal: AbortSignal, early: (photos: Photo[]) => void): Promise<Photo[]> {
  const spots = await around(lat, lon, radius, 500, signal);
  if (!spots.length) return [];
  // In a crowded city the nearest 500 are all in the middle, so the four corners are asked too, one at a time.
  const crowded = spots.length === 500 && spots[499].dist < radius * 0.6;
  const first = await details(spread(spots, lat, lon, radius, crowded ? 26 : 50), signal);
  if (!crowded) return first;
  early(first);
  const step = (radius * 0.5) / 111_320;
  const outer: number[] = [];
  try {
    for (const [y, x] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const a = lat + y * step, o = lon + (x * step) / Math.cos(lat * Math.PI / 180);
      outer.push(...spread(await around(a, o, radius * 0.35, 60, signal, 1), a, o, radius, 6));
    }
  } catch { signal.throwIfAborted(); }
  if (!outer.length) return first;
  try {
    const more = await details([...new Set(outer)], signal);
    const have = new Set(first.map((p) => p.page));
    return [...first, ...more.filter((p) => !have.has(p.page))];
  } catch { signal.throwIfAborted(); return first; }
}

/** Chooses photos from different spots first, then fills up with the nearest. */
function spread(spots: Spot[], lat: number, lon: number, radius: number, count: number): number[] {
  const cell = radius / 111_320 / 8;
  const used = new Set<string>();
  const first: number[] = [], rest: number[] = [];
  for (const s of spots) {
    const square = `${Math.round((s.lat - lat) / cell)}|${Math.round(((s.lon - lon) * Math.cos(lat * Math.PI / 180)) / cell)}`;
    (used.has(square) ? rest : first).push(s.pageid);
    used.add(square);
  }
  return [...even(first, count), ...rest].slice(0, count);
}

async function details(ids: number[], signal: AbortSignal): Promise<Photo[]> {
  const found = await ask<{ pages: Page[] }>({
    pageids: ids.join('|'), prop: 'imageinfo|coordinates', colimit: 'max', iiprop: 'url|mime|size|extmetadata',
    iiextmetadatafilter: 'Artist|LicenseShortName', iiurlwidth: '330',
  }, signal);
  const order = new Map(ids.map((id, i) => [id, i]));
  return (found?.pages ?? []).sort((a, b) => order.get(a.pageid)! - order.get(b.pageid)!).flatMap(read);
}

interface Spot { pageid: number; lat: number; lon: number; dist: number }

/** The point is rounded to about 100 m, so that a person's exact position is not sent. */
async function around(lat: number, lon: number, radius: number, limit: number, signal: AbortSignal, turns = 3): Promise<Spot[]> {
  const list = await ask<{ geosearch: Spot[] }>({
    list: 'geosearch', gsnamespace: '6', gscoord: `${lat.toFixed(3)}|${lon.toFixed(3)}`, gsradius: String(Math.max(10, Math.round(radius))), gslimit: String(limit),
  }, signal, turns);
  return list?.geosearch ?? [];
}

/** Takes at most `count` items, evenly from the start to the end of the list. */
function even<T>(items: T[], count: number): T[] {
  if (items.length <= count) return items;
  return Array.from({ length: count }, (_, i) => items[Math.floor((i * items.length) / count)]);
}

/** The service is sometimes busy, so it is asked again, more slowly each time. */
async function ask<T>(what: Record<string, string>, signal: AbortSignal, turns = 3): Promise<T | undefined> {
  const query = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', ...what });
  for (let turn = 1; ; turn++) {
    const answer = await fetch(`${API}?${query}`, { signal });
    const data = answer.ok ? ((await answer.json()) as { error?: unknown; query?: T }) : null;
    if (data && !data.error) return data.query;
    if (turn >= turns) throw new Error('Photo search is busy');
    await new Promise((r) => setTimeout(r, 2500 * turn));
    signal.throwIfAborted();
  }
}

function read(page: Page): Photo[] {
  const info = page.imageinfo?.[0], spot = page.coordinates?.[0];
  if (!info || !spot || info.mime !== 'image/jpeg' || info.width < 600) return [];
  // The author comes as HTML; only its text is used.
  const text = (k: string): string => new DOMParser().parseFromString(String(info.extmetadata?.[k]?.value ?? ''), 'text/html').body.textContent!.replace(/\s+/g, ' ').trim().slice(0, 80);
  return [{
    title: page.title.replace(/^File:/, '').replace(/\.\w+$/, '').replace(/_/g, ' '),
    by: text('Artist') || '?', license: text('LicenseShortName') || '?', page: info.descriptionurl,
    small: info.thumburl, large: info.width > 960 ? info.thumburl.replace('/330px-', '/960px-') : info.url,
    lat: spot.lat, lon: spot.lon,
  }];
}
