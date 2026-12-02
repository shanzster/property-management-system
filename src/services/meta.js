/**
 * Meta snapshot for the browser: Instagram and Facebook Page stats, the social
 * inbox (comments, DMs, mentions) and Meta Ads. Fetched through the Node API
 * (which holds the token) every 5 minutes and shared through useMeta().
 * Pages fall back to the sample data when the API is down or Meta is not set up.
 */
import { useMemo, useSyncExternalStore } from 'react';
import { apiUrl, apiOfflineHint } from './apiBase';

const REFRESH_MS = 5 * 60 * 1000;

let state = { status: 'idle', note: '', data: null, fetchedAt: null, enabled: null };
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());
let timer = null;
let loading = null;

function set(patch) {
  state = { ...state, ...patch };
  emit();
}

export async function loadMeta(force = false) {
  if (loading) return loading;
  if (state.status === 'idle') set({ status: 'loading' });
  loading = (async () => {
    try {
      const r = await fetch(apiUrl(`/api/meta/snapshot${force ? '?force=1' : ''}`), { signal: AbortSignal.timeout(90000) });
      const body = await r.json().catch(() => ({}));
      if (r.status === 503 && body.enabled === false) {
        set({ status: 'off', note: body.error, enabled: false });
        return;
      }
      if (!r.ok) {
        set({ status: state.data ? 'live' : 'error', note: body.error ?? `Meta request failed (${r.status}).`, enabled: true });
        return;
      }
      set({ status: 'live', note: body.stale ? `Showing the last good snapshot: ${body.stale}` : '', data: body, fetchedAt: new Date(body.fetchedAt), enabled: true });
    } catch (err) {
      set({ status: state.data ? 'live' : 'error', note: err.name === 'TimeoutError' ? 'Meta is slow to answer.' : apiOfflineHint, enabled: state.enabled });
    } finally {
      loading = null;
    }
  })();
  return loading;
}

/**
 * Send a reply through the API. `item` is an inbox item from the snapshot
 * (replyKind + replyTo). Resolves to { ok, id }; throws with a readable message.
 * The local snapshot is patched so the thread shows the reply at once.
 */
export async function replyMeta(item, text, author = 'Sean') {
  const r = await fetch(apiUrl('/api/meta/reply'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: item.replyKind, id: item.replyTo, recipient: item.replyTo, text }),
    signal: AbortSignal.timeout(30000),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error ?? `Reply failed (${r.status}).`);
  if (state.data) {
    const at = new Date().toISOString();
    const inbox = state.data.inbox.map((i) => (i.id === item.id ? { ...i, open: false, thread: [...i.thread, { from: 'us', author, text, at }] } : i));
    set({ data: { ...state.data, inbox } });
  }
  setTimeout(() => loadMeta(true), 4000);
  return body;
}

function subscribe(l) {
  listeners.add(l);
  if (listeners.size === 1) {
    loadMeta();
    timer = setInterval(() => loadMeta(), REFRESH_MS);
  }
  return () => {
    listeners.delete(l);
    if (listeners.size === 0 && timer) { clearInterval(timer); timer = null; }
  };
}
const get = () => state;

/** { status: 'idle'|'loading'|'live'|'error'|'off', note, data, fetchedAt, enabled, reload } */
export function useMeta() {
  const s = useSyncExternalStore(subscribe, get, get);
  return useMemo(() => ({ ...s, reload: () => loadMeta(true) }), [s]);
}
