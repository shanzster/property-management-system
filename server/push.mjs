/**
 * Push notifications (Web Push, VAPID). No Firebase Cloud Messaging.
 *
 * The browser subscribes through its service worker (public/sw.js) and the
 * subscription lands in Firestore `pushSubscriptions`, one document per
 * device, tagged with the team member who turned alerts on. A tick reads the
 * content calendar and pushes to the post's owner (everyone subscribed when the
 * owner has no device):
 *
 *   15 minutes before a scheduled post  "Instagram post in 15 min"
 *   when it is due                      "Time to post on Instagram" (or "Going out now" when a publisher is on)
 *   after the auto-poster ran           "Posted on Instagram" / "Instagram post failed"
 *
 * Each stage is recorded on the post (`pushed: { soon, due, published, failed }`)
 * so a late or repeated tick never sends twice. The tick runs from the laptop
 * scheduler every minute, from every publish-status poll an open PMS tab makes,
 * and from .github/workflows/push-tick.yml every five minutes so a phone with
 * nothing open still hears about it.
 *
 *   GET  /api/push/key          { enabled, key }                public VAPID key for the browser
 *   POST /api/push/subscribe    { subscription, member }        save this device
 *   POST /api/push/unsubscribe  { endpoint }                    forget this device
 *   POST /api/push/test         { endpoint }                    push "It works" to this device
 *   GET  /api/push/tick         { sent, checked, lastRun }      notify due posts now
 *   GET  /api/push/status       { enabled, devices, lastRun }
 *
 * Env: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (npx web-push generate-vapid-keys),
 * VAPID_SUBJECT (a mailto: or https: contact for the push services).
 */
import { createHash } from 'node:crypto';
import * as webpush from 'web-push';
import { initializeApp } from 'firebase/app';
import { collection, deleteDoc, doc, getDocs, getFirestore, query, setDoc, setLogLevel, updateDoc, where } from 'firebase/firestore';
import { publisherFor } from './publishers.mjs';

const PUBLIC = (process.env.VAPID_PUBLIC_KEY || '').trim();
const PRIVATE = (process.env.VAPID_PRIVATE_KEY || '').trim();
const SUBJECT = (process.env.VAPID_SUBJECT || 'mailto:onemancreatives.co@gmail.com').trim();
export const pushEnabled = Boolean(PUBLIC && PRIVATE);
if (pushEnabled) webpush.setVapidDetails(SUBJECT, PUBLIC, PRIVATE);

const fb = process.env.VITE_FIREBASE_PROJECT_ID
  ? { apiKey: process.env.VITE_FIREBASE_API_KEY, projectId: process.env.VITE_FIREBASE_PROJECT_ID, appId: process.env.VITE_FIREBASE_APP_ID }
  : null;
setLogLevel('silent');
const db = fb ? getFirestore(initializeApp(fb, 'push')) : null;
const SUBS = 'pushSubscriptions';
const POSTS = 'socialPosts';

const HEADS_UP_MS = 15 * 60000;
const LATE_MS = 45 * 60000; // a tick this late still says "due"; older posts are left alone
const PLATFORM_LABEL = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', pinterest: 'Pinterest', threads: 'Threads', youtube: 'YouTube' };
const label = (p) => PLATFORM_LABEL[p.platform] ?? p.platform;
const subId = (endpoint) => createHash('sha1').update(endpoint).digest('hex');
const state = { lastRun: null, lastError: null, sent: 0, running: false };

const fmtTime = (iso) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) + ' ET';

async function loadSubs() {
  if (!db) return [];
  return (await getDocs(collection(db, SUBS))).docs.map((d) => ({ id: d.id, ...d.data() }));
}

/** Push one payload to one saved subscription; a dead one (410/404) is removed. */
async function sendTo(sub, payload) {
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, JSON.stringify(payload), { TTL: 60 * 60, urgency: 'high' });
    state.sent += 1;
    return true;
  } catch (err) {
    if (err.statusCode === 404 || err.statusCode === 410) await deleteDoc(doc(db, SUBS, sub.id)).catch(() => undefined);
    else console.warn(`[push] ${err.statusCode ?? ''} ${err.body || err.message}`.trim());
    return false;
  }
}

/** The owner's devices, or everyone's when the owner has none. */
const audience = (subs, owner) => {
  const own = owner ? subs.filter((s) => (s.memberName ?? '').toLowerCase() === String(owner).toLowerCase()) : [];
  return own.length ? own : subs;
};

/** Which stage, if any, a post is at right now and has not been pushed about. */
function stageOf(p, now) {
  const start = p.start ? Date.parse(p.start) : NaN;
  const pushed = p.pushed ?? {};
  if (p.status === 'scheduled' && Number.isFinite(start)) {
    if (start <= now && now - start <= LATE_MS && !pushed.due) return 'due';
    if (start > now && start - now <= HEADS_UP_MS && !pushed.soon && !pushed.due) return 'soon';
  } else if (p.status === 'published' && p.publishedAt && now - Date.parse(p.publishedAt) <= LATE_MS && !pushed.published) {
    return 'published';
  } else if (p.status === 'failed' && Number.isFinite(start) && now - start <= LATE_MS && !pushed.failed) {
    return 'failed';
  }
  return null;
}

function payloadFor(p, stage) {
  const url = `/pms/social?post=${encodeURIComponent(p.id)}`;
  const auto = Boolean(publisherFor(p.platform));
  const tag = `post-${p.id}`;
  switch (stage) {
    case 'soon': {
      const mins = Math.max(1, Math.round((Date.parse(p.start) - Date.now()) / 60000));
      return { title: `${label(p)} post in ${mins} min`, body: auto ? `“${p.title}” goes out on its own at ${fmtTime(p.start)}.` : `“${p.title}” needs posting by hand at ${fmtTime(p.start)}.`, url, tag };
    }
    case 'due':
      return auto
        ? { title: `Going out now on ${label(p)}`, body: `“${p.title}” is being published.`, url, tag }
        : { title: `Time to post on ${label(p)}`, body: `“${p.title}” is due now. Post it by hand and mark it published.`, url, tag, requireInteraction: true };
    case 'published':
      return { title: `Posted on ${label(p)}`, body: `“${p.title}” is live.`, url: p.permalink || url, tag };
    case 'failed':
      return { title: `${label(p)} post failed`, body: p.error ? String(p.error).slice(0, 160) : `“${p.title}” did not go out. Open it to see why.`, url, tag, requireInteraction: true };
    default:
      return null;
  }
}

/** Look at the calendar once and push whatever is newly due. Safe to call often. */
export async function notifyDue() {
  if (!pushEnabled || !db || state.running) return { sent: 0, checked: 0, skipped: !pushEnabled ? 'push not configured' : !db ? 'firebase not configured' : 'already running' };
  state.running = true;
  let sent = 0;
  let checked = 0;
  try {
    const subs = await loadSubs();
    if (!subs.length) return { sent: 0, checked: 0, skipped: 'no devices' };
    const now = Date.now();
    const snap = await getDocs(query(collection(db, POSTS), where('status', 'in', ['scheduled', 'published', 'failed'])));
    for (const d of snap.docs) {
      const p = { id: d.id, ...d.data() };
      checked += 1;
      const stage = stageOf(p, now);
      if (!stage) continue;
      // Claim the stage first so two ticks at once (a poll and the cron) cannot both send.
      await updateDoc(doc(db, POSTS, d.id), { [`pushed.${stage}`]: new Date(now).toISOString() });
      const payload = payloadFor(p, stage);
      for (const sub of audience(subs, p.owner)) if (await sendTo(sub, payload)) sent += 1;
    }
    state.lastRun = new Date(now).toISOString();
    state.lastError = null;
  } catch (err) {
    state.lastError = err.message;
    console.warn(`[push] ${err.message}`);
  } finally {
    state.running = false;
  }
  return { sent, checked, lastRun: state.lastRun, error: state.lastError };
}

export function startPushTicker(intervalMs = 60000) {
  if (!pushEnabled) { console.log('[push] VAPID keys missing; no push notifications. Run: npx web-push generate-vapid-keys'); return; }
  if (!db) return;
  console.log('[push] notifying due posts every minute');
  notifyDue();
  setInterval(notifyDue, intervalMs).unref();
}

export function pushStatus() {
  return { enabled: pushEnabled, firestore: Boolean(db), lastRun: state.lastRun, lastError: state.lastError, sent: state.sent };
}

export async function handlePush(req, res, { json, readBody }) {
  if (!req.url.startsWith('/api/push/')) return false;
  const path = req.url.split('?')[0];
  if (req.method === 'GET' && path === '/api/push/key') { json(res, 200, { enabled: pushEnabled, key: pushEnabled ? PUBLIC : null }); return true; }
  if (req.method === 'GET' && path === '/api/push/status') { json(res, 200, { ...pushStatus(), devices: db ? (await loadSubs()).length : 0 }); return true; }
  if (req.method === 'GET' && path === '/api/push/tick') { json(res, 200, await notifyDue()); return true; }
  if (!pushEnabled) { json(res, 503, { error: 'Push is not configured on the server (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY).' }); return true; }
  if (!db) { json(res, 503, { error: 'Firebase is not configured on the server.' }); return true; }
  let body = {};
  try { body = JSON.parse((await readBody(req)) || '{}'); } catch { json(res, 400, { error: 'Bad JSON' }); return true; }
  if (req.method === 'POST' && path === '/api/push/subscribe') {
    const s = body.subscription;
    if (!s?.endpoint || !s.keys?.p256dh || !s.keys?.auth) { json(res, 400, { error: 'A push subscription with endpoint and keys is required.' }); return true; }
    const member = body.member ?? {};
    await setDoc(doc(db, SUBS, subId(s.endpoint)), {
      endpoint: s.endpoint,
      keys: { p256dh: s.keys.p256dh, auth: s.keys.auth },
      memberId: member.id ?? null,
      memberName: member.name ?? null,
      ua: (req.headers['user-agent'] || '').slice(0, 200),
      at: new Date().toISOString(),
    });
    json(res, 200, { ok: true });
    return true;
  }
  if (req.method === 'POST' && path === '/api/push/unsubscribe') {
    if (body.endpoint) await deleteDoc(doc(db, SUBS, subId(body.endpoint))).catch(() => undefined);
    json(res, 200, { ok: true });
    return true;
  }
  if (req.method === 'POST' && path === '/api/push/test') {
    const subs = await loadSubs();
    const sub = subs.find((x) => x.endpoint === body.endpoint);
    if (!sub) { json(res, 404, { error: 'This device is not subscribed.' }); return true; }
    const ok = await sendTo(sub, { title: 'Nirvana alerts are on', body: 'This device will hear when a post is due.', url: '/pms/social', tag: 'push-test' });
    json(res, ok ? 200 : 502, ok ? { ok: true } : { error: 'The push service rejected the message. Turn alerts off and on again.' });
    return true;
  }
  json(res, 404, { error: 'Unknown push route' });
  return true;
}
