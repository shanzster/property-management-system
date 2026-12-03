/**
 * Klaviyo snapshot for the browser, read only. Fetched through the Node API
 * (which holds the key) once per 15 minutes and shared by every component
 * through useKlaviyo(). Pages fall back to the sample data in src/data/klaviyo
 * when the API is down or the key is not set.
 */
import { useMemo, useSyncExternalStore } from 'react';
import { apiUrl, apiOfflineHint } from './apiBase';

const REFRESH_MS = 15 * 60 * 1000;

let state = { status: 'idle', note: '', data: null, fetchedAt: null, enabled: null };
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());
let timer = null;
let loading = null;

function set(patch) {
  state = { ...state, ...patch };
  emit();
}

export async function loadKlaviyo(force = false) {
  if (loading) return loading;
  if (state.status === 'idle') set({ status: 'loading' });
  loading = (async () => {
    try {
      const r = await fetch(apiUrl(`/api/klaviyo/snapshot${force ? '?force=1' : ''}`), { signal: AbortSignal.timeout(90000) });
      const body = await r.json().catch(() => ({}));
      if (r.status === 503 && body.enabled === false) {
        set({ status: 'off', note: body.error, enabled: false });
        return;
      }
      if (!r.ok) {
        set({ status: state.data ? 'live' : 'error', note: body.error ?? `Klaviyo request failed (${r.status}).`, enabled: true });
        return;
      }
      set({ status: 'live', note: body.stale ? `Showing the last good snapshot: ${body.stale}` : '', data: body, fetchedAt: new Date(body.fetchedAt), enabled: true });
    } catch (err) {
      set({ status: state.data ? 'live' : 'error', note: err.name === 'TimeoutError' ? 'Klaviyo is slow to answer.' : apiOfflineHint, enabled: state.enabled });
    } finally {
      loading = null;
    }
  })();
  return loading;
}

function subscribe(l) {
  listeners.add(l);
  if (listeners.size === 1) {
    loadKlaviyo();
    timer = setInterval(() => loadKlaviyo(), REFRESH_MS);
  }
  return () => {
    listeners.delete(l);
    if (listeners.size === 0 && timer) { clearInterval(timer); timer = null; }
  };
}
const get = () => state;

/** { status: 'idle'|'loading'|'live'|'error'|'off', note, data, fetchedAt, enabled, reload } */
/** The rendered email behind one campaign (its template HTML), for the preview drawer. */
export async function campaignPreview(messageId) {
  const r = await fetch(apiUrl(`/api/klaviyo/preview?message=${encodeURIComponent(messageId)}`), { signal: AbortSignal.timeout(30000) });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error ?? `Preview failed (${r.status}).`);
  return body;
}

export function useKlaviyo() {
  const s = useSyncExternalStore(subscribe, get, get);
  return useMemo(() => ({ ...s, reload: () => loadKlaviyo(true) }), [s]);
}
