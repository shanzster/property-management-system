/**
 * Guest conversations from Hospitable, for the Guest inbox and the sidebar
 * badge. One shared store, refreshed every minute while something is
 * subscribed, so Kim sees a new guest message within a minute of it landing.
 * Sending goes through the API, which holds the token.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { apiUrl } from './apiBase';
import { needsReply } from '../utils/guestTopics';

const REFRESH_MS = 60000;

let state = { status: 'idle', note: '', conversations: [], unanswered: 0, fetchedAt: null };
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());
let timer = null;
let loading = null;
const seen = new Set(); // message ids already seen, for "new message" callbacks
let primed = false;
const newListeners = new Set();

function set(patch) { state = { ...state, ...patch }; emit(); }

export async function loadGuestInbox(force = false) {
  if (loading) return loading;
  if (state.status === 'idle') set({ status: 'loading' });
  loading = (async () => {
    try {
      const r = await fetch(apiUrl(`/api/hospitable/inbox${force ? '?force=1' : ''}`), { signal: AbortSignal.timeout(60000) });
      const body = await r.json().catch(() => ({}));
      if (r.status === 503 && body.enabled === false) { set({ status: 'off', note: body.error }); return; }
      if (!r.ok) { set({ status: state.conversations.length ? 'live' : 'error', note: body.error ?? `Guest inbox failed (${r.status}).` }); return; }
      const fresh = [];
      body.conversations.forEach((c) => c.messages.forEach((m) => {
        if (!seen.has(m.id)) { seen.add(m.id); if (primed && m.from === 'guest') fresh.push({ ...m, conversation: c }); }
      }));
      primed = true;
      set({ status: 'live', note: '', conversations: body.conversations, unanswered: body.conversations.filter(needsReply).length, fetchedAt: new Date(body.fetchedAt) });
      if (fresh.length) newListeners.forEach((fn) => fn(fresh));
    } catch (err) {
      set({ status: state.conversations.length ? 'live' : 'error', note: err.name === 'TimeoutError' ? 'Hospitable took too long.' : err.message });
    } finally {
      loading = null;
    }
  })();
  return loading;
}

function subscribe(fn) {
  listeners.add(fn);
  if (!timer) {
    loadGuestInbox();
    timer = setInterval(() => loadGuestInbox(), REFRESH_MS);
  }
  return () => {
    listeners.delete(fn);
    if (listeners.size === 0 && timer) { clearInterval(timer); timer = null; }
  };
}

/** The inbox; pass false to read the last state without polling. */
export function useGuestInbox(active = true) {
  const snap = useSyncExternalStore((fn) => (active ? subscribe(fn) : () => {}), () => state, () => state);
  return { ...snap, reload: () => loadGuestInbox(true) };
}

/** Run `fn(messages)` whenever the poll finds guest messages that were not there before. */
export function useNewGuestMessages(fn) {
  useEffect(() => {
    if (!fn) return undefined;
    newListeners.add(fn);
    return () => newListeners.delete(fn);
  }, [fn]);
}

export async function fetchThread(resId, force = false) {
  const r = await fetch(apiUrl(`/api/hospitable/thread/${encodeURIComponent(resId)}${force ? '?force=1' : ''}`), { signal: AbortSignal.timeout(45000) });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error ?? `Thread failed (${r.status}).`);
  return body;
}

export async function sendGuestMessage(resId, text) {
  const r = await fetch(apiUrl(`/api/hospitable/thread/${encodeURIComponent(resId)}/send`), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: text }), signal: AbortSignal.timeout(45000) });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error ?? `Send failed (${r.status}).`);
  // Fold the fresh thread into the store so the list updates at once.
  state = { ...state, conversations: state.conversations.map((c) => (c.id === resId ? { ...c, messages: body.messages, count: body.messages.length, last: body.messages[body.messages.length - 1] ?? c.last, unanswered: false, waitingSince: null } : c)) };
  state.unanswered = state.conversations.filter(needsReply).length;
  body.messages.forEach((m) => seen.add(m.id));
  emit();
  return body;
}
