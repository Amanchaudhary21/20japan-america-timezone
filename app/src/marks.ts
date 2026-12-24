import { type Camera, type Object3D, Vector3 } from 'three';
import { CITIES, type CityId } from './cities';

const RAD = Math.PI / 180;

export interface Marks {
  /** Moves every dot and name. The Earth is the ball at centre, turned by spin. */
  place(camera: Camera, spin: Object3D, centre: Vector3, radius: number, width: number, height: number): void;
  /** Writes the name of the Sun just below it. */
  placeSun(camera: Camera, sun: Vector3, below: number, opacity: number, width: number, height: number): void;
  select(id: CityId): void;
  labels(names: Record<CityId, string>, sun: string): void;
}

/** The dots and names that lie over a 3D Earth. */
export function createMarks(host: HTMLElement, onPick: (id: CityId) => void): Marks {
  const layer = document.createElement('div');
  layer.className = 'marks';
  host.append(layer);
  const marks = CITIES.map((city) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `mark mark-${city.group}`;
    el.tabIndex = -1;
    const label = document.createElement('span');
    const line = document.createElement('i');
    el.append(line, label);
    el.addEventListener('click', () => onPick(city.id));
    layer.append(el);
    const lat = city.lat * RAD, lon = city.lon * RAD;
    return { city, el, label, line, local: new Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)) };
  });
  const sunLabel = document.createElement('span');
  sunLabel.className = 'sun-label';
  layer.append(sunLabel);
  const p = new Vector3(), out = new Vector3(), eye = new Vector3();
  let sunBox: number[] | null = null;

  return {
    place(camera, spin, centre, radius, width, height) {
      eye.copy(camera.position).sub(centre).divideScalar(radius);
      p.copy(centre).project(camera);
      const midX = ((p.x + 1) / 2) * width, midY = ((1 - p.y) / 2) * height;
      const seen: Array<{ mark: (typeof marks)[number]; x: number; y: number }> = [];
      for (const mark of marks) {
        p.copy(mark.local).applyMatrix4(spin.matrixWorld);
        const facing = out.copy(p).sub(centre).divideScalar(radius).dot(eye) > 1.06;
        mark.el.classList.toggle('is-hidden', !facing);
        if (!facing) continue;
        p.project(camera);
        const x = ((p.x + 1) / 2) * width, y = ((1 - p.y) / 2) * height;
        mark.el.style.transform = `translate(${x}px, ${y}px)`;
        seen.push({ mark, x, y });
      }
      const taken = seen.map(({ x, y }) => [x - 5, y - 5, x + 5, y + 5]);
      if (sunBox) taken.push(sunBox);
      for (const { mark, x, y } of seen) {
        let ux = x - midX, uy = y - midY;
        const length = Math.hypot(ux, uy);
        if (length < 12) { ux = 1; uy = 0; } else { ux /= length; uy /= length; }
        const w = mark.label.offsetWidth / 2, h = 11;
        let cx = x, cy = y;
        // Try straight out first, then a little to each side.
        search: for (const side of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7]) {
          const dx = ux * Math.cos(side) - uy * Math.sin(side), dy = ux * Math.sin(side) + uy * Math.cos(side);
          for (let out = 9; out < 70; out += 5) {
            // Reach past the box of the name in the direction it moves.
            const reach = Math.min(w / Math.max(Math.abs(dx), 1e-3), h / Math.max(Math.abs(dy), 1e-3)) + out;
            cx = Math.max(w + 4, Math.min(width - w - 4, x + dx * reach));
            cy = Math.max(h + 2, Math.min(height - h - 2, y + dy * reach));
            if (!taken.some((o) => cx - w < o[2] && cx + w > o[0] && cy - h < o[3] && cy + h > o[1])) break search;
          }
        }
        taken.push([cx - w - 1, cy - h - 1, cx + w + 1, cy + h + 1]);
        mark.label.style.transform = `translate(${cx - x - w}px, ${cy - y - h}px)`;
        mark.line.style.width = `${Math.hypot(cx - x, cy - y)}px`;
        mark.line.style.transform = `rotate(${Math.atan2(cy - y, cx - x)}rad)`;
      }
    },
    placeSun(camera, sun, below, opacity, width, height) {
      p.copy(sun).project(camera);
      const x = ((p.x + 1) / 2) * width, y = ((1 - p.y) / 2) * height + below;
      sunLabel.style.transform = `translate(${x}px, ${y}px)`;
      sunLabel.style.opacity = String(opacity);
      sunBox = opacity > 0.1 ? [x - 22, y - below * 2, x + 22, y + 22] : null;
    },
    select(id) { for (const m of marks) m.el.classList.toggle('is-base', m.city.id === id); },
    labels(names, sun) {
      for (const m of marks) { m.label.textContent = names[m.city.id]; m.el.title = m.city.en; }
      sunLabel.textContent = sun;
    },
  };
}
