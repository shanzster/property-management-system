/**
 * Alerts: three layers, one bell (the menu in the top bar).
 *
 * 1. In-app (always on, no permission needed): the PMS streams chat messages,
 *    post comments, review requests (posts and email campaigns), decisions and tasks through Firestore
 *    listeners, so while a tab is open (even in the background, even with the
 *    OS blocking notifications) a new event rings a chime, shows a toast in
 *    the corner, and counts in the tab title "(2) Nirvana Stays" until the tab
 *    is looked at again. The chime is synthesized with Web Audio (no file to
 *    load); browsers unlock audio on the first click or key press, which any
 *    PMS session has. The sound has its own switch (`nirvana:alerts-sound`).
 * 2. Desktop notifications (the "Desktop notifications" switch,
 *    `nirvana:alerts-on`): the same events also show a system notification
 *    through the Notification API, so they are seen when another window is on
 *    top. Phones only allow these from a service worker, hence the detour
 *    through public/sw.js in production.
 * 3. Push: with desktop notifications on, this device is also subscribed to
 *    Web Push through the service worker and the subscription saved on the API
 *    (server/push.mjs, Firestore `pushSubscriptions`). The server then pushes
 *    "post due" alerts even when no PMS tab is open. Needs VAPID keys on the
 *    server; without them layers 1 and 2 still work.
 *
 * Posts: the watcher also keeps an eye on the content calendar. Fifteen
 * minutes before a scheduled post it says so; at the minute it is due it says
 * "going out now" when a publisher is on for that platform, or "time to post
 * it by hand" when none is; then "posted" or "failed" when the result lands.
 *
 *   const alerts = useAlerts(me);              // { supported, on, sound, permission, push, toggle, toggleSound, test }
 *   useAlertWatcher(me, navigate, publishers); // mount once in the layout
 *   const toasts = useToasts();                // the in-app stack; <AlertToasts /> renders it
 *   const log = useAlertLog();                 // the last fifty alerts, newest first, read/unread; the bell lists them
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useMessages, CHANNEL, mentions } from '../data/chatStore';
import { useSocialPosts } from '../data/socialStore';
import { useEmailApprovals } from '../data/emailApprovalStore';
import { useTasks } from '../data/taskStore';
import { isCeo } from '../data/roles';
import { PLATFORM } from '../data/social';
import { apiUrl } from './apiBase';

const KEY = 'nirvana:alerts-on';
const SOUND_KEY = 'nirvana:alerts-sound';
export const supported = typeof window !== 'undefined' && 'Notification' in window;
const pushSupported = supported && 'serviceWorker' in navigator && 'PushManager' in window;
/** 'off' | 'subscribing' | 'on' | 'unsupported' | 'no-server' | 'error' */
let push = pushSupported ? 'off' : 'unsupported';
let pushNote = '';

const read = (k, fallback) => { try { const v = localStorage.getItem(k); return v == null ? fallback : v === '1'; } catch { return fallback; } };
let on = read(KEY, false);
let sound = read(SOUND_KEY, true); // the chime is on until someone turns it off
const listeners = new Set();
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
const compute = () => ({ supported, on: on && supported && Notification.permission === 'granted', permission: supported ? Notification.permission : 'unsupported', wanted: on, sound, push, pushNote });
// useSyncExternalStore needs the same object back until something changed, or React loops.
let cached = compute();
const emit = () => { cached = compute(); listeners.forEach((l) => l()); };
const snapshot = () => cached;

function setOn(v) {
  on = v;
  try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* private mode */ }
  emit();
}

export function toggleSound() {
  sound = !sound;
  try { localStorage.setItem(SOUND_KEY, sound ? '1' : '0'); } catch { /* private mode */ }
  emit();
  if (sound) chime(true);
  return snapshot();
}

/* ---------- The chime: a two-note ping from Web Audio, nothing to download ---------- */

let audio = null;
function audioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  try {
    audio ??= new Ctx();
    if (audio.state === 'suspended') audio.resume().catch(() => undefined);
    return audio;
  } catch { return null; }
}
// Browsers only let a page make sound after a gesture: the first tap or key press in the PMS unlocks the context for good.
if (typeof window !== 'undefined') {
  const unlock = () => audioContext();
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

/** Play the alert sound (two rising notes, about half a second). `force` plays it even while muted, for the switch itself. */
export function chime(force = false) {
  if (!sound && !force) return;
  const ctx = audioContext();
  if (!ctx) return;
  try {
    const t = ctx.currentTime + 0.01;
    [[880, 0], [1318.5, 0.13]].forEach(([freq, delay]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t + delay);
      gain.gain.exponentialRampToValueAtTime(0.28, t + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + delay + 0.5);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t + delay);
      osc.stop(t + delay + 0.55);
    });
  } catch { /* audio not allowed here */ }
  try { navigator.vibrate?.([80, 40, 80]); } catch { /* no vibration */ }
}

/* ---------- In-app toasts: the stack the layout renders in the corner ---------- */

const TOAST_MS = 10000;
const TOAST_MAX = 5;
let toasts = [];
const toastListeners = new Set();
const toastEmit = () => toastListeners.forEach((l) => l());
const toastSubscribe = (l) => { toastListeners.add(l); return () => toastListeners.delete(l); };
const toastSnapshot = () => toasts;
let toastSeq = 0;

export function dismissToast(id) {
  if (!toasts.some((t) => t.id === id)) return;
  toasts = toasts.filter((t) => t.id !== id);
  toastEmit();
}

function pushToast({ title, body, to, tag }) {
  const id = `t${++toastSeq}`;
  // A second event on the same thing (another chat line in #general) replaces the first toast instead of stacking.
  toasts = [...toasts.filter((t) => !(tag && t.tag === tag)), { id, title, body, to, tag, at: new Date() }].slice(-TOAST_MAX);
  toastEmit();
  setTimeout(() => dismissToast(id), TOAST_MS);
}

export function useToasts() {
  return useSyncExternalStore(toastSubscribe, toastSnapshot, toastSnapshot);
}

/* ---------- The log: the last fifty alerts, so one that was missed can still be opened from the bell ---------- */

const LOG_KEY = 'nirvana:alerts-log';
const LOG_MAX = 50;
let log = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
    return Array.isArray(raw) ? raw.map((e) => ({ ...e, at: new Date(e.at) })) : [];
  } catch { return []; }
})();
const logListeners = new Set();
const logSubscribe = (l) => { logListeners.add(l); return () => logListeners.delete(l); };
const logSnapshot = () => log;
function setLog(next) {
  log = next.slice(0, LOG_MAX);
  try { localStorage.setItem(LOG_KEY, JSON.stringify(log.map((e) => ({ ...e, at: e.at.toISOString() })))); } catch { /* private mode */ }
  logListeners.forEach((l) => l());
}
function logAlert({ title, body, to, tag }) {
  setLog([{ id: `l${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, title, body, to, tag, at: new Date(), read: false }, ...log]);
}
/** Newest first; each { id, title, body, to, at, read }. */
export function useAlertLog() {
  return useSyncExternalStore(logSubscribe, logSnapshot, logSnapshot);
}
export const unreadAlerts = (entries) => entries.filter((e) => !e.read).length;
export function markAlertsRead() {
  if (log.every((e) => e.read)) return;
  setLog(log.map((e) => (e.read ? e : { ...e, read: true })));
}
export function clearAlertLog() {
  if (log.length) setLog([]);
}

/* ---------- Tab title: "(3) Nirvana Stays" while the tab is in the background ---------- */

let baseTitle = null;
let unseen = 0;
function countInTitle() {
  if (typeof document === 'undefined' || !document.hidden) return;
  unseen += 1;
  baseTitle ??= document.title.replace(/^\(\d+\)\s*/, '');
  document.title = `(${unseen}) ${baseTitle}`;
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || baseTitle == null) return;
    document.title = baseTitle;
    baseTitle = null;
    unseen = 0;
  });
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

/** Ask for permission if needed, then switch desktop notifications on; or switch them off. `member` tags the device's push subscription. */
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
  const toggleSoundCb = useCallback(() => toggleSound(), []);
  const test = useCallback(() => testPush(), []);
  // Alerts were on last time: make sure this device is still subscribed and tagged with the right person.
  useEffect(() => { if (member && s.on && (push === 'off' || push === 'error')) syncPush(member); }, [member?.id, s.on]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...s, toggle, toggleSound: toggleSoundCb, test };
}

/**
 * Raise an alert: toast + chime + tab-title count always; a system
 * notification too when desktop notifications are on. `to` is where a click
 * goes (a PMS path, or an http(s) link opened in a new tab).
 */
export function show(title, body, to, navigate, tag) {
  pushToast({ title, body, to, tag });
  logAlert({ title, body, to, tag });
  chime();
  countInTitle();
  if (!snapshot().on) return;
  const opts = { body, tag, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', silent: false, renotify: Boolean(tag), data: { url: to || '/pms' } };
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

/** The bell's "Send a test alert": rings every layer that is on, so it can be checked on the spot. */
export function testAlert(navigate) {
  show('Test alert', 'This is what a comment, a message or an approval sounds and looks like.', '/pms', navigate, 'test-alert');
}

const HEADS_UP_MS = 15 * 60000;
const platformLabel = (p) => PLATFORM[p.platform]?.label ?? p.platform;
const postLink = (p, ceo) => (ceo ? `/pms/review/${p.id}` : `/pms/social?post=${encodeURIComponent(p.id)}`);

/**
 * Watches chat, post comments, approvals, tasks and the calendar for `me` and
 * raises an alert for anything new since the page opened. `publishers` is the
 * API's { instagram: true, ... } map, so a due post can say whether it goes
 * out on its own or needs a hand.
 */
export function useAlertWatcher(me, navigate, publishers = {}) {
  const messages = useMessages();
  const posts = useSocialPosts();
  const emails = useEmailApprovals();
  const tasks = useTasks();
  const since = useRef(Date.now());
  const seen = useRef(new Set()); // message, comment and task ids already announced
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
      // A failure is alerted once, when it happens; reopening the tab later does not ring it again (failedAt since 2026-12-11; older failures fall back to the post's time).
      } else if (p.status === 'failed' && stage !== 'failed' && (p.failedAt ? p.failedAt.getTime() > since.current : start > since.current - HEADS_UP_MS)) {
        told.current.set(p.id, 'failed');
        show(`${platformLabel(p)} post failed`, p.error ? p.error.slice(0, 160) : `“${p.title}” did not go out. Open it to see why.`, to, navigate, `post-${p.id}`);
      }
    });
  }, [posts, me, navigate, publishers, tick]);

  // Chat: a line from someone else in a channel I am not looking at right now.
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

  // Review requests and decisions.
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

  // Email campaigns sent for a go-ahead, and the decisions on them.
  useEffect(() => {
    if (!me) return;
    const ceo = isCeo(me);
    emails.forEach((r) => {
      const stamp = r.status === 'review' ? r.requestedAt?.getTime() : r.approval?.at?.getTime();
      if (!stamp || stamp <= since.current) return;
      const key = `email-${r.id}`;
      if (approvals.current.get(key) === stamp) return;
      approvals.current.set(key, stamp);
      if (r.status === 'review' && ceo && r.requestedById !== me.id) {
        show('Email waiting for your approval', `${r.requestedBy} sent “${r.subject}”${r.audience ? ` to ${r.audience}` : ''}`, `/pms/approvals?item=email-${r.id}`, navigate, `review-${key}`);
      } else if (r.approval && r.approval.byId !== me.id && (r.requestedById === me.id || !ceo)) {
        show(`${r.approval.by} ${r.approval.decision} the email “${r.subject}”`, r.approval.note || (r.approval.decision === 'approved' ? (r.source === 'direct' ? 'Send it from Gmail and mark it sent.' : 'Schedule it in Klaviyo.') : 'See the note on the request.'), r.source === 'direct' ? `/pms/email-marketing?direct=${encodeURIComponent(r.directEmailId)}` : `/pms/email-marketing?campaign=${encodeURIComponent(r.campaignId)}`, navigate, `decision-${key}`);
      }
    });
  }, [emails, me, navigate]);

  // Comments on a post: for the post's owner, anyone already in the thread, and the CEOs. Approval notes are announced as decisions above.
  useEffect(() => {
    if (!me) return;
    const ceo = isCeo(me);
    posts.forEach((p) => {
      const thread = p.comments ?? [];
      thread.forEach((c) => {
        if (c.kind !== 'comment' || !c.at || c.at.getTime() <= since.current || seen.current.has(c.id)) return;
        seen.current.add(c.id);
        if (c.authorId === me.id) return;
        const involved = ceo || p.owner === me.name || thread.some((x) => x.authorId === me.id);
        if (!involved) return;
        show(`${c.author} commented on “${p.title}”`, (c.text || '').slice(0, 160), postLink(p, ceo), navigate, `comment-${p.id}`);
      });
    });
  }, [posts, me, navigate]);

  // A task someone else just gave me.
  useEffect(() => {
    if (!me) return;
    tasks.forEach((t) => {
      if (!t.createdAt || t.createdAt.getTime() <= since.current || seen.current.has(t.id)) return;
      seen.current.add(t.id);
      const by = t.createdBy?.id ?? t.createdBy;
      if (t.assignee !== me.id || by === me.id) return;
      const due = t.due ? ` · due ${t.due.toLocaleDateString([], { month: 'short', day: 'numeric' })}` : '';
      show('New task for you', `${t.title}${due}`, '/pms/tasks', navigate, `task-${t.id}`);
    });
  }, [tasks, me, navigate]);
}
