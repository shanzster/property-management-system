/**
 * What the Node API has switched on (GET /api/health): which integrations hold
 * a key, which platforms auto-post, whether media and the SOP index are up.
 * Fetched once per page load and shared; the Settings integrations tab reads it.
 */
import { useEffect, useState } from 'react';
import { apiUrl, apiOfflineHint } from './apiBase';

let cache = null;
let inflight = null;

export async function loadHealth(force = false) {
  if (cache && !force) return cache;
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const r = await fetch(apiUrl('/api/health'), { signal: AbortSignal.timeout(6000) });
      const body = await r.json().catch(() => ({}));
      cache = r.ok ? { status: 'live', data: body, note: '' } : { status: 'error', data: null, note: body.error ?? `The API answered ${r.status}.` };
    } catch {
      cache = { status: 'off', data: null, note: apiOfflineHint };
    } finally {
      inflight = null;
    }
    return cache;
  })();
  return inflight;
}

/** { status: 'loading' | 'live' | 'error' | 'off', data, note, reload } */
export function useApiHealth() {
  const [state, setState] = useState(cache ?? { status: 'loading', data: null, note: '' });
  useEffect(() => {
    let on = true;
    loadHealth().then((s) => { if (on) setState(s); });
    return () => { on = false; };
  }, []);
  return { ...state, reload: () => loadHealth(true).then(setState) };
}
