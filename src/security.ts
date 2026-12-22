import type { Key } from './i18n';

export interface Check { key: Key; ok: boolean }

/** Looks at how this page was really delivered. A check that cannot be confirmed counts as not on. */
export async function runChecks(): Promise<Check[]> {
  let csp = '', frame = '';
  try {
    const { headers } = await fetch(location.pathname, { method: 'HEAD', cache: 'no-store' });
    csp = headers.get('content-security-policy') ?? '';
    frame = headers.get('x-frame-options') ?? '';
  } catch { /* no answer: leave both empty */ }
  const outside = performance.getEntriesByType('resource').filter((r) => /^https?:/.test(r.name) && new URL(r.name).origin !== location.origin);
  let cookies = true;
  try { cookies = document.cookie !== ''; } catch { cookies = false; }
  return [
    { key: 'https', ok: location.protocol === 'https:' },
    { key: 'csp', ok: /script-src 'self'(;|$)/.test(csp) },
    { key: 'frame', ok: /frame-ancestors 'none'/.test(csp) || /deny/i.test(frame) },
    { key: 'cookies', ok: !cookies },
    { key: 'third', ok: outside.length === 0 },
  ];
}
