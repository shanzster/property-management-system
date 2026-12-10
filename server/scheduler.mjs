/**
 * Auto-posting scheduler, mounted by server/summarize.mjs.
 *
 * Every minute it reads Firestore `socialPosts` for posts with status
 * "scheduled" whose start time has passed, claims each one in a transaction
 * (status -> "publishing", so two runs never double-post), publishes through
 * server/publishers.mjs and writes back "published" (platform id, permalink)
 * or "failed" (error, attempts). Platforms without a publisher are left alone.
 *
 * Routes:
 *   GET  /api/publish/status        { publishers: {...}, firestore, lastRun, running }
 *   POST /api/publish  { post }     publish one post right now; the caller updates its own copy
 *
 * Firestore is reached with the web SDK and the same VITE_FIREBASE_* config as
 * the browser (fine for test-mode rules; move to a service account for prod).
 */
import { initializeApp } from 'firebase/app';
import { collection, doc, getDocs, getFirestore, query, runTransaction, setLogLevel, where } from 'firebase/firestore';
import { publisherFor, publisherStatus } from './publishers.mjs';

const INTERVAL_MS = 60000;
const MAX_ATTEMPTS = 3;
const COL = 'socialPosts';

const fb = process.env.VITE_FIREBASE_PROJECT_ID
  ? { apiKey: process.env.VITE_FIREBASE_API_KEY, projectId: process.env.VITE_FIREBASE_PROJECT_ID, appId: process.env.VITE_FIREBASE_APP_ID }
  : null;
setLogLevel('silent'); // the SDK repeats its own reconnect warnings; the scheduler reports once
const db = fb ? getFirestore(initializeApp(fb, 'scheduler')) : null;

const state = { lastRun: null, lastError: null, running: false, published: 0, failed: 0 };

const stamp = () => new Date().toISOString();
const logLine = (post, msg) => [...(post.log ?? []).slice(-19), `${stamp()} ${msg}`];

/** Publish one post object. Returns the fields to merge into the post. */
export async function publishOne(post) {
  const publish = publisherFor(post.platform);
  if (!publish) return { status: 'scheduled', log: logLine(post, `No auto-publish for ${post.platform}; post it by hand and mark it published.`) };
  const attempts = (post.attempts ?? 0) + 1;
  try {
    const result = await publish(post);
    state.published += 1;
    return {
      status: 'published',
      publishedAt: stamp(),
      platformPostId: result.id,
      ...(result.ids ? { storyIds: result.ids } : {}),
      permalink: result.permalink ?? null,
      error: null,
      failedAt: null,
      attempts,
      log: logLine(post, `Published to ${post.platform}${result.count > 1 ? ` as ${result.count} stories in sequence` : ''}${result.permalink ? ` ${result.permalink}` : ''}`),
    };
  } catch (err) {
    state.failed += 1;
    const retry = attempts < MAX_ATTEMPTS && (err.status === 429 || err.status >= 500 || /timed out|ECONN|fetch failed/i.test(err.message));
    return {
      status: retry ? 'scheduled' : 'failed',
      error: err.message,
      failedAt: new Date().toISOString(),
      ...(Array.isArray(err.partial) && err.partial.length ? { storyIds: err.partial, permalink: post.permalink ?? null } : {}),
      attempts,
      log: logLine(post, `${retry ? 'Retrying after' : 'Failed:'} ${err.message}`),
    };
  }
}

async function claim(ref) {
  return runTransaction(db, async (t) => {
    const snap = await t.get(ref);
    if (!snap.exists() || snap.data().status !== 'scheduled') return null;
    const post = { id: snap.id, ...snap.data() };
    t.update(ref, { status: 'publishing', log: logLine(post, 'Picked up by the scheduler') });
    return post;
  });
}

export async function runOnce() {
  if (!db || state.running) return;
  state.running = true;
  try {
    const now = new Date().toISOString();
    const due = await getDocs(query(collection(db, COL), where('status', '==', 'scheduled')));
    for (const d of due.docs) {
      const data = d.data();
      if (!data.start || data.start > now) continue;
      if (!publisherFor(data.platform)) continue;
      const ref = doc(db, COL, d.id);
      const post = await claim(ref);
      if (!post) continue;
      const patch = await publishOne(post);
      await runTransaction(db, async (t) => t.update(ref, patch));
      console.log(`[scheduler] ${post.platform} "${post.title}" -> ${patch.status}${patch.error ? `: ${patch.error}` : ''}`);
    }
    state.lastRun = now;
    state.lastError = null;
  } catch (err) {
    state.lastError = err.message;
    if (!state.warned) {
      console.warn(`[scheduler] ${err.message}`);
      state.warned = true;
    }
  } finally {
    state.running = false;
  }
}

export function startScheduler() {
  if (!db) {
    console.log('[scheduler] Firebase not configured; only "Publish now" works.');
    return;
  }
  console.log(`[scheduler] watching Firestore ${fb.projectId}/${COL} every ${INTERVAL_MS / 1000}s`);
  runOnce();
  setInterval(runOnce, INTERVAL_MS).unref();
}

/** What the auto-poster is doing: publishers on, the last run, counts. */
export function publishStatus() {
  return { publishers: publisherStatus(), firestore: Boolean(db), intervalMs: INTERVAL_MS, ...state };
}

/** Route handler. Returns true when it handled the request. */
export async function handlePublish(req, res, { json, readBody }) {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith('/api/publish')) return false;

  if (req.method === 'GET' && url.pathname === '/api/publish/status') {
    json(res, 200, publishStatus());
    return true;
  }
  if (req.method === 'POST' && url.pathname === '/api/publish') {
    try {
      const body = JSON.parse((await readBody(req)) || '{}');
      const post = body.post;
      if (!post || !post.platform) return json(res, 400, { error: 'Send { post } with at least a platform.' }), true;
      if (!publisherFor(post.platform)) return json(res, 400, { error: `No auto-publish for ${post.platform}.` }), true;
      const patch = await publishOne(post);
      json(res, 200, patch);
    } catch (err) {
      json(res, err.status ?? 500, { error: err.message ?? 'Publish failed.' });
    }
    return true;
  }
  json(res, 404, { error: 'Not found' });
  return true;
}
