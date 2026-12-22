import { CITIES, type CityId } from './cities';
import type { Lang } from './i18n';

export interface Saved { lang: Lang; h24: boolean; base: CityId }

const KEY = 'timezone-settings';
const DEFAULTS: Saved = { lang: 'en', h24: false, base: 'np' };

/** Saved data can be changed by anyone using the device, so every value is checked. */
export function load(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    return {
      lang: raw.lang === 'ne' ? 'ne' : DEFAULTS.lang,
      h24: raw.h24 === true,
      base: CITIES.find((c) => c.id === raw.base)?.id ?? DEFAULTS.base,
    };
  } catch {
    return { ...DEFAULTS };
  }
}
export function save({ lang, h24, base }: Saved): void {
  try { localStorage.setItem(KEY, JSON.stringify({ lang, h24, base })); } catch { /* storage may be blocked */ }
}
export function clearSaved(): void {
  try { localStorage.removeItem(KEY); } catch { /* storage may be blocked */ }
}
