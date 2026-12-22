import '@fontsource/mukta/latin-400.css';
import '@fontsource/mukta/latin-600.css';
import '@fontsource/mukta/devanagari-400.css';
import '@fontsource/mukta/devanagari-600.css';
import './style.css';
import { CITIES, type City, type CityId } from './cities';
import type { Globe } from './globe';
import { nepaliDate, text, type Key } from './i18n';
import { runChecks } from './security';
import { clearSaved, load, save } from './store';
import { sunAltitude, sunPosition, sunTimes } from './sun';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const HOUR = 3_600_000;

const state = { ...load(), ahead: 0, playing: false };
let globe: Globe | null = null;
let lastFrame = 0;

const t = (key: Key, values?: Record<string, string>): string => text(state.lang, key, values);
const cityName = (c: City): string => c[state.lang];

/* Formatters are slow to create, so each one is made once. */
const cache = new Map<string, Intl.DateTimeFormat>();
function formatter(name: string, tz: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${name}|${tz}`;
  let f = cache.get(key);
  if (!f) cache.set(key, (f = new Intl.DateTimeFormat('en-US', { timeZone: tz, ...options })));
  return f;
}
const hours = (): Intl.DateTimeFormatOptions => (state.h24 ? { hourCycle: 'h23', hour: '2-digit' } : { hour: 'numeric', hour12: true });
const clock = (ms: number, tz: string, seconds: boolean): string =>
  formatter(`t${state.h24}${seconds}`, tz, { ...hours(), minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}) }).format(ms);

/** The wall clock of a place, written as if it were UTC. */
function wall(ms: number, tz: string): number {
  const v: Record<string, number> = {};
  for (const p of formatter('w', tz, { hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(ms)) v[p.type] = Number(p.value);
  return Date.UTC(v.year, v.month - 1, v.day, v.hour, v.minute);
}
function span(minutes: number): string {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return [h ? `${h} ${t('h')}` : '', m ? `${m} ${t('m')}` : ''].filter(Boolean).join(' ');
}

const cards = CITIES.map((city) => {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = `card card-${city.group}`;
  const part = (cls: string): HTMLElement => {
    const s = document.createElement('span');
    s.className = cls;
    el.append(s);
    return s;
  };
  const ui = { city, el, name: part('name'), time: part('time'), date: part('date'), gap: part('gap'), sky: part('sky'), sun: part('suntimes') };
  el.addEventListener('click', () => pick(city.id));
  $(city.group).append(el);
  return ui;
});

function pick(id: CityId): void {
  state.base = id;
  save(state);
  globe?.select(id);
  globe?.focus(id, sunPosition(Date.now() + state.ahead * HOUR));
  draw();
}

function draw(): void {
  const when = Date.now() + state.ahead * HOUR;
  const sun = sunPosition(when);
  const base = CITIES.find((c) => c.id === state.base)!;
  const baseWall = wall(when, base.tz);

  for (const c of cards) {
    const { city } = c;
    const here = wall(when, city.tz);
    const gap = Math.round((here - baseWall) / 60_000);
    const day = sunAltitude(sun, city.lat, city.lon) > -0.833;
    const isBase = city.id === base.id;
    c.el.classList.toggle('is-base', isBase);
    c.el.classList.toggle('is-day', day);
    c.el.setAttribute('aria-pressed', String(isBase));
    put(c.name, cityName(city));
    put(c.time, clock(when, city.tz, true));
    put(c.date, state.lang === 'ne' ? nepaliDate(here) : formatter('d', city.tz, { weekday: 'short', month: 'short', day: 'numeric' }).format(when));
    put(c.gap, isBase ? t('base') : gap === 0 ? t('same', { c: cityName(base) }) : t(gap > 0 ? 'later' : 'earlier', { t: span(Math.abs(gap)), c: cityName(base) }));
    put(c.sky, t(day ? 'day' : 'night'));
    const s = sunTimes(Math.floor(here / 86_400_000) * 86_400_000, city.lat, city.lon);
    put(c.sun, s ? `${t('rise')} ${clock(s.rise, city.tz, false)}\n${t('set')} ${clock(s.set, city.tz, false)}` : '');
  }
  const minutes = Math.round(state.ahead * 60);
  put($('status'), minutes ? t('ahead', { t: span(minutes) }) : t('live'));
  $('status').classList.toggle('is-live', !minutes);
  globe?.update(sun);
}
function put(el: HTMLElement, value: string): void {
  if (el.textContent !== value) el.textContent = value;
}

function language(): void {
  document.documentElement.lang = state.lang;
  document.title = t('title');
  document.querySelectorAll<HTMLElement>('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t as Key); });
  $('turn').setAttribute('aria-label', t('slider'));
  $('lang').textContent = state.lang === 'en' ? 'नेपाली' : 'English';
  $('format').textContent = state.h24 ? '24h' : '12h';
  $('play').textContent = t(state.playing ? 'pause' : 'play');
  globe?.labels(Object.fromEntries(CITIES.map((c) => [c.id, c.mark[state.lang]])) as Record<CityId, string>, t('sun'));
  draw();
}

function setPlaying(on: boolean): void {
  state.playing = on;
  lastFrame = 0;
  $('play').textContent = t(on ? 'pause' : 'play');
  if (on) requestAnimationFrame(frame);
}
function frame(now: number): void {
  if (!state.playing) return;
  if (lastFrame) state.ahead = (state.ahead + (Math.min(now - lastFrame, 100) / 1000) * 1.2) % 24;
  lastFrame = now;
  $<HTMLInputElement>('turn').value = String(state.ahead);
  draw();
  requestAnimationFrame(frame);
}

$('play').addEventListener('click', () => setPlaying(!state.playing));
$('now').addEventListener('click', () => { setPlaying(false); state.ahead = 0; $<HTMLInputElement>('turn').value = '0'; draw(); });
$('turn').addEventListener('input', (e) => { setPlaying(false); state.ahead = Number((e.target as HTMLInputElement).value); draw(); });
$('home').addEventListener('click', () => globe?.home());
$('lang').addEventListener('click', () => { state.lang = state.lang === 'en' ? 'ne' : 'en'; save(state); language(); checks(); });
$('format').addEventListener('click', () => { state.h24 = !state.h24; save(state); language(); });
$('clear').addEventListener('click', () => { clearSaved(); $('cleared').textContent = t('cleared'); });

const tabs = [...document.querySelectorAll<HTMLButtonElement>('[role=tab]')];
function openTab(tab: HTMLButtonElement, focus = false): void {
  for (const other of tabs) {
    const on = other === tab;
    other.setAttribute('aria-selected', String(on));
    other.tabIndex = on ? 0 : -1;
    $(other.getAttribute('aria-controls')!).hidden = !on;
  }
  if (focus) tab.focus();
  if (tab.id === 'tab-security') checks();
}
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => openTab(tab));
  tab.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') openTab(tabs[(i + 1) % tabs.length], true);
  });
});

async function checks(): Promise<void> {
  if ($('panel-security').hidden) return;
  const list = $('checks');
  const results = await runChecks();
  list.replaceChildren(...results.map(({ key, ok }) => {
    const li = document.createElement('li');
    li.className = ok ? 'ok' : 'no';
    const a = document.createElement('span'), b = document.createElement('strong');
    a.textContent = t(key);
    b.textContent = t(ok ? 'on' : 'off');
    li.append(a, b);
    return li;
  }));
}

language();
setInterval(() => { if (!state.playing) draw(); }, 1000);

import('./globe')
  .then((m) => m.createGlobe($('globe'), pick))
  .then((g) => { globe = g; g.select(state.base); $('globe').classList.add('is-ready'); language(); })
  .catch(() => { $('no-globe').hidden = false; $('globe').classList.add('is-ready'); });
