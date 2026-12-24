import {
  AttributionControl, FullscreenControl, type LayerSpecification, Map as WorldMap, Marker, NavigationControl, ScaleControl,
  setWorkerUrl, type StyleSpecification,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Key } from './i18n';

setWorkerUrl(workerUrl);

const STYLE = 'https://tiles.openfreemap.org/styles/liberty';
/** The 2016 mosaic may be used freely with this credit (CC BY 4.0). */
const PHOTO = {
  tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'],
  attribution: '<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless</a> by EOX (modified Copernicus Sentinel data 2016 &amp; 2017)',
};

export type Look = 'photo' | 'map';

/** The real Earth, from the whole globe down to the streets. */
export interface World {
  readonly map: WorldMap;
  fly(lat: number, lon: number, zoom: number, name?: string): void;
  home(): void;
  look(look: Look): void;
  language(): void;
}

export async function createWorld(host: HTMLElement, t: (key: Key) => string): Promise<World> {
  const answer = await fetch(STYLE);
  if (!answer.ok) throw new Error(`Map style: ${answer.status}`);
  const base = (await answer.json()) as StyleSpecification;

  const wide = { center: [85, 24] as [number, number], zoom: 1, pitch: 0, bearing: 0 };
  /** The zoom at which the whole globe just fits. */
  const homeZoom = (): number => Math.log2((Math.min(host.clientWidth, host.clientHeight) * 0.43 * Math.cos(24 * Math.PI / 180)) / 81.5);

  const map = new WorldMap({
    container: host, style: withPhoto(base), ...wide, zoom: homeZoom(), minZoom: -1, maxZoom: 19, maxPitch: 70, attributionControl: false,
  });
  map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right');
  map.addControl(new FullscreenControl(), 'top-right');
  map.addControl(new ScaleControl(), 'bottom-left');
  map.addControl(new AttributionControl({ compact: true }), 'bottom-right');
  // Bottom controls stack upwards, so this sits just above the credits button.
  const me = document.createElement('button');
  me.type = 'button';
  me.className = 'maplibregl-ctrl my-location';
  map.addControl({ onAdd: () => me, onRemove: () => me.remove() }, 'bottom-right');
  // One tile that does not load should not stop the page.
  map.on('error', () => {});
  await new Promise<void>((done, fail) => {
    const late = setTimeout(() => fail(new Error('Map took too long')), 20_000);
    map.once('style.load', () => { clearTimeout(late); done(); });
  });

  // The credits show while the map loads, then fold behind their button so that they do not cover the Earth.
  map.once('idle', () => {
    const credits = host.querySelector('.maplibregl-ctrl-attrib');
    credits?.classList.remove('maplibregl-compact-show');
    credits?.removeAttribute('open');
  });

  let pin: Marker | null = null;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const notice = document.createElement('p');
  notice.className = 'notice';
  notice.setAttribute('role', 'status');
  notice.hidden = true;
  host.append(notice);
  let hide = 0;
  function say(key: Key | null, forMs = 0): void {
    clearTimeout(hide);
    notice.hidden = !key;
    notice.textContent = key ? t(key) : '';
    if (forMs) hide = window.setTimeout(() => { notice.hidden = true; }, forMs);
  }
  /** The blue dot. The position is only read when the button is pressed, and is not stored. */
  let dot: Marker | null = null;
  me.addEventListener('click', () => {
    if (!navigator.geolocation) { say('locationFailed', 8000); return; }
    say('findingMe');
    me.disabled = true;
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      me.disabled = false;
      say(null);
      if (!dot) {
        const el = document.createElement('div');
        el.className = 'me-dot';
        dot = new Marker({ element: el });
      }
      dot.setLngLat([coords.longitude, coords.latitude]).addTo(map);
      world.fly(coords.latitude, coords.longitude, coords.accuracy > 3000 ? 11.5 : 15);
    }, (error) => {
      me.disabled = false;
      say(error.code === error.PERMISSION_DENIED ? 'locationOff' : 'locationFailed', 8000);
    }, { enableHighAccuracy: true, timeout: 20_000, maximumAge: 30_000 });
  });

  const world: World = {
    map,
    language() { me.textContent = t('myLocation'); },
    fly(lat, lon, zoom, name) {
      pin?.remove();
      pin = null;
      if (name) {
        const el = document.createElement('div');
        el.className = 'pin';
        el.textContent = name;
        pin = new Marker({ element: el, anchor: 'bottom' }).setLngLat([lon, lat]).addTo(map);
      }
      const goal = { center: [lon, lat] as [number, number], zoom, pitch: 0, bearing: 0 };
      if (still.matches) map.jumpTo(goal);
      else map.flyTo({ ...goal, duration: 2600 });
    },
    home() {
      pin?.remove();
      pin = null;
      map.resize();
      map.jumpTo({ ...wide, zoom: homeZoom() });
    },
    look(look) {
      const photo = look === 'photo';
      for (const layer of map.getStyle().layers) {
        const part = (layer.metadata as { part?: string } | undefined)?.part;
        if (part) map.setLayoutProperty(layer.id, 'visibility', (part === 'photo') === photo ? 'visible' : 'none');
      }
    },
  };
  world.language();
  // A tap on a place, once zoomed in, goes to it. Its photos and Street View follow the middle of the map.
  map.on('click', (e) => {
    if (map.getZoom() < 11) return;
    const { x, y } = e.point;
    const named = map.queryRenderedFeatures([[x - 14, y - 14], [x + 14, y + 14]])
      .find((f) => f.layer.type === 'symbol' && f.geometry.type === 'Point' && (f.properties.name_en || f.properties.name));
    const [lon, lat] = named?.geometry.type === 'Point' ? named.geometry.coordinates : [e.lngLat.lng, e.lngLat.lat];
    const p = named?.properties;
    world.fly(lat, lon, Math.max(map.getZoom(), 14), String(p?.name_en || p?.['name:latin'] || p?.name || t('thisPlace')));
  });
  return world;
}

/**
 * Joins the photo and the drawn map in one style. Each layer is marked as part of the photo look or
 * the drawn look, except borders, which both use.
 */
function withPhoto(base: StyleSpecification): StyleSpecification {
  const photo: LayerSpecification[] = [];
  const drawn: LayerSpecification[] = [];
  const shared: LayerSpecification[] = [];
  for (const layer of base.layers) {
    if (layer.type === 'symbol') {
      const label = structuredClone(layer);
      // English names, because the map cannot join Nepali letters correctly.
      if (label.layout?.['text-field'] && !/shield/.test(label.id)) label.layout['text-field'] = ['coalesce', ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']];
      drawn.push({ ...label, layout: { ...label.layout, visibility: 'none' }, metadata: { part: 'drawn' } });
      if (/shield|one_way/.test(label.id)) continue;
      photo.push({
        ...label, id: `photo-${label.id}`, metadata: { part: 'photo' },
        paint: { ...label.paint, 'text-color': /water/.test(label.id) ? '#cfe6ff' : '#ffffff', 'text-halo-color': 'rgba(5,10,22,.85)', 'text-halo-width': 1.4, 'text-halo-blur': 0.4 },
      });
    } else if (/^boundary/.test(layer.id) && layer.type === 'line') {
      drawn.push({ ...layer, layout: { ...layer.layout, visibility: 'none' }, metadata: { part: 'drawn' } });
      shared.push({ ...layer, id: `photo-${layer.id}`, metadata: { part: 'photo' }, paint: { ...layer.paint, 'line-color': 'rgba(255,255,255,.65)' } });
    } else {
      drawn.push({ ...layer, layout: { ...layer.layout, visibility: 'none' }, metadata: { part: 'drawn' } } as LayerSpecification);
      // Streets over the photo, once it is close enough to need them.
      if (layer.type === 'line' && /^(road|bridge)_(minor|street|service_track|path_pedestrian|secondary_tertiary|trunk_primary|motorway|link|motorway_link)$/.test(layer.id)) {
        shared.push({ ...layer, id: `photo-${layer.id}`, minzoom: Math.max(layer.minzoom ?? 0, 9), metadata: { part: 'photo' }, paint: { ...layer.paint, 'line-color': 'rgba(255,236,190,.6)' } });
      }
      // Houses too, because the photo itself is not sharp enough to show them.
      if (layer.type === 'fill' && layer.id === 'building') {
        shared.push({ ...layer, id: 'photo-building', minzoom: 15, maxzoom: 24, metadata: { part: 'photo' }, paint: { 'fill-color': 'rgba(255,255,255,.22)', 'fill-outline-color': 'rgba(255,255,255,.6)' } });
      }
    }
  }
  return {
    ...base,
    projection: { type: 'globe' },
    sky: { 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0] },
    sources: { ...base.sources, photo: { type: 'raster', tileSize: 256, maxzoom: 14, ...PHOTO } },
    layers: [
      { id: 'photo-sea', type: 'background', paint: { 'background-color': '#0b1f3a' }, metadata: { part: 'photo' } },
      { id: 'photo', type: 'raster', source: 'photo', metadata: { part: 'photo' } },
      ...drawn.filter((l) => l.type !== 'symbol'), ...shared, ...drawn.filter((l) => l.type === 'symbol'), ...photo,
    ],
  };
}
