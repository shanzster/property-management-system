/**
 * Alerts, two layers, one switch (the bell in the top bar).
 *
 * 1. In-tab: the PMS streams chat messages and post approvals through
 *    Firestore listeners, so while a tab is open (even in the background) a
 *    system notification shows for a new message from someone else or an
 *    approval event that concerns you. Nothing leaves the machine.
 * 2. Push: the same switch also subscribes this device to Web Push through the
 *    service worker (public/sw.js) and saves the subscription on the API
 *    (server/push.mjs, Firestore `pushSubscriptions`). The server then pushes
 *    "post due" alerts to the phone or laptop even when no PMS tab is open:
 *    Android and desktop browsers, and iPhones once the PMS is added to the
 *    Home Screen (iOS 16.4+). Needs VAPID keys on the server; without them the
 *    switch still gives the in-tab alerts.
 *
 * Posts: the watcher also keeps an eye on the content calendar. Fifteen
 * minutes before a scheduled post it says so; at the minute it is due it says
 * "going out now" when a publisher is on for that platform, or "time to post
 * it by hand" when none is; then "posted" or "failed" when the result lands.
 *
 *   const alerts = useAlerts();                 // { supported, on, permission, toggle }
 *   useAlertWatcher(me, navigate, publishers);  // mount once in the layout
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useMessages, CHANNEL, mentions } from '../data/chatStore';
import { useSocialPosts } from '../data/socialStore';
import { isCeo } from '../data/roles';
import { PLATFORM } from '../data/social';
import { apiUrl } from './apiBase';

const KEY = 'nirvana:alerts-on';
export const supported = typeof window !== 'undefined' && 'Notification' in window;
const pushSupported = supported && 'serviceWorker' in navigator && 'PushManager' in window;
/** 'off' | 'subscribing' | 'on' | 'unsupported' | 'no-server' | 'error' */
let push = pushSupported ? 'off' : 'unsupported';
let pushNote = '';

let on = (() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })();
const listeners = new Set();
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
const compute = () => ({ supported, on: on && supported && Notification.permission === 'granted', permission: supported ? Notification.permission : 'unsupported', wanted: on, push, pushNote });
// useSyncExternalStore needs the same object back until something changed, or React loops.
let cached = compute();
const emit = () => { cached = compute(); listeners.forEach((l) => l()); };
const snapshot = () => cached;

function setOn(v) {
  on = v;
  try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* private mode */ }
  emit();
}

/* ---------- Web Push: keep this device's subscription in step with the switch ---------- */

const setPush = (v, note = '') => { push = v; pushNote = note; emit(); };
const api = async (path, body) => {
  const r = await fetch(apiUrl(path), body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error ?? `Request failed (${r.status}).`);
  return data;
};
const b64ToBytes = (b64) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};
// The worker is registered on load in production; in dev there is none, so push is simply unavailable there.
const registration = async () => {
  if (!pushSupported) return null;
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 4000))]);
  return reg ?? (await navigator.serviceWorker.getRegistration('/')) ?? null;
};

/** Subscribe (or refresh) this device and tell the server who it belongs to. */
export async function syncPush(member) {
  if (!pushSupported) return;
  if (!(on && Notification.permission === 'granted')) return;
  try {
    const reg = await registration();
    if (!reg) { setPush('unsupported', 'No service worker here (dev build or unsupported browser).'); return; }
    const { enabled, key } = await api('/api/push/key');
    if (!enabled) { setPush('no-server', 'The server has no VAPID keys yet; in-tab alerts only.'); return; }
    setPush('subscribing');
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
    await api('/api/push/subscribe', { subscription: sub.toJSON(), member: member ? { id: member.id, name: member.name } : null });
    setPush('on');
  } catch (err) {
    setPush('error', err.message);
  }
}

async function dropPush() {
  if (!pushSupported) return;
  try {
    const reg = await registration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub) { await api('/api/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => undefined); await sub.unsubscribe(); }
  } catch { /* nothing to drop */ }
  setPush('off');
}

/** Push "It works" to this device, so the phone can be checked from the phone. */
export async function testPush() {
  const reg = await registration();
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (!sub) throw new Error('This device is not subscribed. Turn alerts off and on again.');
  return api('/api/push/test', { endpoint: sub.endpoint });
}

/** Ask for permission if needed, then switch alerts on; or switch them off. `member` tags the device's push subscription. */
export async function toggleAlerts(member = null) {
  if (!supported) return snapshot();
  if (on && Notification.permission === 'granted') { setOn(false); dropPush(); return snapshot(); }
  if (Notification.permission === 'default') await Notification.requestPermission();
  setOn(Notification.permission === 'granted');
  emit();
  if (Notification.permission === 'granted') await syncPush(member);
  return snapshot();
}

export function useAlerts(member = null) {
  const s = useSyncExternalStore(subscribe, snapshot, snapshot);
  const toggle = useCallback(() => toggleAlerts(member), [member?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const test = useCallback(() => testPush(), []);
  // Alerts were on last time: make sure this device is still subscribed and tagged with the right person.
  useEffect(() => { if (member && s.on && (push === 'off' || push === 'error')) syncPush(member); }, [member?.id, s.on]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...s, toggle, test };
}

export function show(title, body, to, navigate, tag) {
  if (!snapshot().on) return;
  const opts = { body, tag, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', silent: false, data: { url: to || '/pms' } };
  // Phones only allow notifications from a service worker; the worker's click handler opens `to`.
  if (pushSupported) {
    navigator.serviceWorker.getRegistration('/').then((reg) => {
      if (reg) return reg.showNotification(title, opts);
      throw new Error('no worker');
    }).catch(() => fallback());
  } else fallback();
  function fallback() {
    try {
      const n = new Notification(title, opts);
      n.onclick = () => { window.focus(); if (to && /^https?:/.test(to)) window.open(to, '_blank', 'noopener'); else if (to && navigate) navigate(to); n.close(); };
    } catch { /* not allowed here */ }
  }
}

const HEADS_UP_MS = 15 * 60000;
const platformLabel = (p) => PLATFORM[p.platform]?.label ?? p.platform;

/**
 * Watches chat, approvals and the calendar for `me` and shows a desktop
 * notification for anything new since the page opened. `publishers` is the
 * API's { instagram: true, ... } map, so a due post can say whether it goes
 * out on its own or needs a hand.
 */
export function useAlertWatcher(me, navigate, publishers = {}) {
  const messages = useMessages();
  const posts = useSocialPosts();
  const since = useRef(Date.now());
  const seen = useRef(new Set());
  const approvals = useRef(new Map()); // post id -> last approval/review stamp we told the user about
  const told = useRef(new Map()); // post id -> the last stage we announced: soon | due | published | failed
  const [tick, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 30000); return () => clearInterval(t); }, []);

  useEffect(() => {
    if (!me) return;
    const now = Date.now();
    posts.forEach((p) => {
      if (!p.start) return;
      const start = p.start.getTime();
      const stage = told.current.get(p.id);
      const to = `/pms/social?post=${p.id}`;
      if (p.status === 'scheduled') {
        const auto = Boolean(publishers?.[p.platform]);
        if (start <= now && stage !== 'due') {
          told.current.set(p.id, 'due');
          // a post that was already due when the tab opened is handled by the calendar, not by a late alert
          if (start < since.current - HEADS_UP_MS) return;
          show(auto ? `Going out now on ${platformLabel(p)}` : `Time to post on ${platformLabel(p)}`, auto ? `“${p.title}” is being published.` : `“${p.title}” is due now. Post it by hand and mark it published.`, to, navigate, `post-${p.id}`);
        } else if (start > now && start - now <= HEADS_UP_MS && !stage) {
          told.current.set(p.id, 'soon');
          const mins = Math.max(1, Math.round((start - now) / 60000));
          show(`${platformLabel(p)} post in ${mins} min`, auto ? `“${p.title}” goes out on its own at ${p.start.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` : `“${p.title}” needs posting by hand at ${p.start.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`, to, navigate, `post-${p.id}`);
        }
      } else if (p.status === 'published' && p.publishedAt && p.publishedAt.getTime() > since.current && stage !== 'published') {
        told.current.set(p.id, 'published');
        show(`Posted on ${platformLabel(p)}`, `“${p.title}” is live.`, p.permalink || to, navigate, `post-${p.id}`);
      } else if (p.status === 'failed' && stage !== 'failed' && (start > since.current - HEADS_UP_MS)) {
        told.current.set(p.id, 'failed');
        show(`${platformLabel(p)} post failed`, p.error ? p.error.slice(0, 160) : `“${p.title}” did not go out. Open it to see why.`, to, navigate, `post-${p.id}`);
      }
    });
  }, [posts, me, navigate, publishers, tick]);

  useEffect(() => {
    if (!me) return;
    const here = window.location.pathname;
    messages.forEach((m) => {
      if (m.at.getTime() <= since.current || seen.current.has(m.id) || m.authorId === me.id || m.kind === 'system') return;
      seen.current.add(m.id);
      const onChannel = !document.hidden && here === `/pms/chat/${m.channel}`;
      if (onChannel) return;
      const ch = CHANNEL[m.channel]?.label ?? m.channel;
      const mine = mentions(m.text, me.id);
      const title = m.kind === 'approval' ? `#${ch} · approvals` : `${m.author} in #${ch}${mine ? ' mentioned you' : ''}`;
      show(title, m.text.slice(0, 160), `/pms/chat/${m.channel}`, navigate, `chat-${m.channel}`);
    });
  }, [messages, me, navigate]);

  useEffect(() => {
    if (!me) return;
    const ceo = isCeo(me);
    posts.forEach((p) => {
      const stamp = p.status === 'review' ? p.reviewAt?.getTime() : p.approval?.at?.getTime();
      if (!stamp || stamp <= since.current) return;
      if (approvals.current.get(p.id) === stamp) return;
      approvals.current.set(p.id, stamp);
      if (p.status === 'review' && ceo) {
        show('Post waiting for your approval', `${p.owner} sent “${p.title}”`, `/pms/review/${p.id}`, navigate, `review-${p.id}`);
      } else if (p.approval && !ceo && p.approval.byId !== me.id) {
        show(`${p.approval.by} ${p.approval.decision} “${p.title}”`, p.approval.note || (p.approval.decision === 'approved' ? 'It is on the schedule.' : 'See the note on the post.'), `/pms/social?post=${encodeURIComponent(p.id)}`, navigate, `decision-${p.id}`);
      }
    });
  }, [posts, me, navigate]);
}
