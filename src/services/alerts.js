/**
 * Desktop alerts without Firebase Cloud Messaging.
 *
 * FCM needs a service worker, a VAPID key and a server to send through, and
 * it did not come up for this project. This does the useful part another way:
 * the PMS already streams chat messages and post approvals through Firestore
 * listeners, so while a tab is open (even in the background) the browser's own
 * Notification API shows a system notification for a new message from someone
 * else or an approval event that concerns you. Nothing leaves the machine;
 * the limit is that a closed browser gets nothing (that would need a server
 * push or an email).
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

const KEY = 'nirvana:alerts-on';
export const supported = typeof window !== 'undefined' && 'Notification' in window;

let on = (() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })();
const listeners = new Set();
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
const compute = () => ({ supported, on: on && supported && Notification.permission === 'granted', permission: supported ? Notification.permission : 'unsupported', wanted: on });
// useSyncExternalStore needs the same object back until something changed, or React loops.
let cached = compute();
const emit = () => { cached = compute(); listeners.forEach((l) => l()); };
const snapshot = () => cached;

function setOn(v) {
  on = v;
  try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* private mode */ }
  emit();
}

/** Ask for permission if needed, then switch alerts on; or switch them off. */
export async function toggleAlerts() {
  if (!supported) return snapshot();
  if (on && Notification.permission === 'granted') { setOn(false); return snapshot(); }
  if (Notification.permission === 'default') await Notification.requestPermission();
  setOn(Notification.permission === 'granted');
  emit();
  return snapshot();
}

export function useAlerts() {
  const s = useSyncExternalStore(subscribe, snapshot, snapshot);
  const toggle = useCallback(() => toggleAlerts(), []);
  return { ...s, toggle };
}

export function show(title, body, to, navigate, tag) {
  if (!snapshot().on) return;
  try {
    const n = new Notification(title, { body, tag, icon: '/icons/icon-192.png', silent: false });
    n.onclick = () => { window.focus(); if (to && /^https?:/.test(to)) window.open(to, '_blank', 'noopener'); else if (to && navigate) navigate(to); n.close(); };
  } catch {
    /* some browsers only allow notifications from a service worker */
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
