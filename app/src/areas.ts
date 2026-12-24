import { type Continent, COUNTRIES, type Country } from './countries';
import type { Key } from './i18n';
import type { World } from './world';

const CONTINENTS: ReadonlyArray<readonly [Continent, Key, number, number]> = [
  ['as', 'asia', 34, 88], ['eu', 'europe', 52, 16], ['af', 'africa', 3, 20], ['na', 'northAmerica', 44, -98],
  ['sa', 'southAmerica', -17, -60], ['oc', 'oceania', -24, 140], ['an', 'antarctica', -82, 0],
];
const SEARCH = 'https://photon.komoot.io/api/';

export interface Areas { language(): void }

interface Found { features: Array<{ geometry: { coordinates: [number, number] }; properties: Record<string, unknown> }> }

/** The list beside the map: every continent and country, and a search for any place. */
export function createAreas(host: HTMLElement, world: World, lang: () => 'en' | 'ne', t: (key: Key) => string): Areas {
  let open: Continent = 'as';
  const form = document.createElement('form');
  const input = document.createElement('input');
  input.type = 'search';
  input.autocomplete = 'off';
  input.enterKeyHint = 'search';
  input.maxLength = 80;
  const go = document.createElement('button');
  go.type = 'submit';
  go.className = 'primary';
  form.append(input, go);
  const chips = document.createElement('div');
  chips.className = 'chips';
  const list = document.createElement('div');
  list.className = 'countries';
  list.setAttribute('role', 'group');
  host.append(form, chips, list);

  const nameOf = (c: Country): string => (lang() === 'ne' ? c[3] : c[2]);
  const plain = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  function row(name: string, detail: string, onClick: () => void): HTMLElement {
    const el = document.createElement('button');
    el.type = 'button';
    const a = document.createElement('b'), b = document.createElement('small');
    a.textContent = name;
    b.textContent = detail;
    el.append(a, b);
    el.addEventListener('click', () => {
      for (const other of list.children) other.classList.toggle('is-on', other === el);
      onClick();
      document.getElementById('globe')!.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
    return el;
  }
  const countryRow = (c: Country): HTMLElement => row(nameOf(c), c[4], () => world.fly(c[5], c[6], c[7], nameOf(c)));
  function message(key: Key): void {
    const p = document.createElement('p');
    p.textContent = t(key);
    list.replaceChildren(p);
  }

  function matches(): Country[] {
    const q = plain(input.value.trim());
    return COUNTRIES.filter((c) => plain(c[2]).includes(q) || c[3].includes(input.value.trim()) || plain(c[4]).includes(q));
  }
  function draw(): void {
    const typed = input.value.trim() !== '';
    chips.replaceChildren(...CONTINENTS.map(([id, key, lat, lon]) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.textContent = t(key);
      el.setAttribute('aria-pressed', String(!typed && id === open));
      el.addEventListener('click', () => {
        open = id;
        input.value = '';
        draw();
        world.fly(lat, lon, id === 'eu' ? 2.6 : 1.7);
      });
      return el;
    }));
    const shown = typed ? matches() : COUNTRIES.filter((c) => c[1] === open).sort((a, b) => nameOf(a).localeCompare(nameOf(b), lang()));
    if (shown.length) list.replaceChildren(...shown.map(countryRow));
    else message('pressSearch');
    list.scrollTop = 0;
  }

  input.addEventListener('input', draw);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) return;
    input.blur();
    const near = matches();
    const exact = near.find((c) => plain(c[2]) === plain(q) || c[3] === q);
    if (exact) { list.replaceChildren(countryRow(exact)); (list.firstElementChild as HTMLElement).click(); return; }
    message('searching');
    try {
      const answer = await fetch(`${SEARCH}?limit=8&lang=en&q=${encodeURIComponent(q)}`);
      if (!answer.ok) throw new Error(String(answer.status));
      const found = (await answer.json()) as Found;
      if (input.value.trim() !== q) return;
      const rows = found.features.map(({ geometry, properties: at }) => {
        const word = (k: string): string => (typeof at[k] === 'string' ? (at[k] as string).trim() : '');
        const name = word('name') || word('street') || q;
        const detail = [word('city'), word('state'), word('country')].filter((s) => s && s !== name).join(', ');
        const zoom = ({ country: 4.5, state: 6, county: 8.5, city: 11, district: 13, locality: 13 } as Record<string, number>)[word('type')] ?? 14;
        return row(name, detail, () => world.fly(geometry.coordinates[1], geometry.coordinates[0], zoom, name));
      });
      if (rows.length + near.length === 0) { message('notFound'); return; }
      list.replaceChildren(...rows, ...near.map(countryRow));
      (list.firstElementChild as HTMLElement).click();
    } catch { message('noSearch'); }
  });

  function language(): void {
    input.placeholder = t('searchPlace');
    input.setAttribute('aria-label', t('searchPlace'));
    go.textContent = t('search');
    draw();
  }
  language();
  return { language };
}
