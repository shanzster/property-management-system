/**
 * Google Search Console + GA4 snapshot for the browser, through the Node API
 * (which holds the service-account key). Shared through useSite(); refreshed
 * every 30 minutes. The Website page keeps its sample panels for whichever
 * part is not configured.
 */
import { useMemo, useSyncExternalStore } from 'react';
import { apiUrl, apiOfflineHint } from './apiBase';

const REFRESH_MS = 30 * 60 * 1000;

let state = { status: 'idle', note: '', data: null, fetchedAt: null, enabled: null };
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());
let timer = null;
let loading = null;

function set(patch) {
  state = { ...state, ...patch };
  emit();
}

export async function loadSite(force = false) {
  if (loading) return loading;
  if (state.status === 'idle') set({ status: 'loading' });
  loading = (async () => {
    try {
      const r = await fetch(apiUrl(`/api/site/snapshot${force ? '?force=1' : ''}`), { signal: AbortSignal.timeout(90000) });
      const body = await r.json().catch(() => ({}));
      if (r.status === 503 && body.enabled === false) {
        set({ status: 'off', note: body.error, enabled: false });
        return;
      }
      if (!r.ok) {
        set({ status: state.data ? 'live' : 'error', note: body.error ?? `Google request failed (${r.status}).`, enabled: true });
        return;
      }
      const partNotes = Object.entries(body.errors ?? {}).map(([k, v]) => `${k === 'searchConsole' ? 'Search Console' : 'GA4'}: ${v}`);
      set({ status: 'live', note: body.stale ? `Showing the last good snapshot: ${body.stale}` : partNotes.join(' · '), data: body, fetchedAt: new Date(body.fetchedAt), enabled: true });
    } catch (err) {
      set({ status: state.data ? 'live' : 'error', note: err.name === 'TimeoutError' ? 'Google is slow to answer.' : apiOfflineHint, enabled: state.enabled });
    } finally {
      loading = null;
    }
  })();
  return loading;
}

function subscribe(l) {
  listeners.add(l);
  if (listeners.size === 1) {
    loadSite();
    timer = setInterval(() => loadSite(), REFRESH_MS);
  }
  return () => {
    listeners.delete(l);
    if (listeners.size === 0 && timer) { clearInterval(timer); timer = null; }
  };
}
const get = () => state;

/** { status: 'idle'|'loading'|'live'|'error'|'off', note, data: { searchConsole, ga4, enabled, errors } | null, fetchedAt, reload } */
export function useSite() {
  const s = useSyncExternalStore(subscribe, get, get);
  return useMemo(() => ({ ...s, reload: () => loadSite(true) }), [s]);
}
