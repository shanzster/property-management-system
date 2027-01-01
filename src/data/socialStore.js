/**
 * Content calendar store.
 *
 * With Firebase configured (VITE_FIREBASE_* in .env) posts live in the
 * Firestore collection `socialPosts`, shared by everyone and updated live.
 * Without it, or while Firestore is unreachable, posts live in localStorage
 * (`nirvana:social-posts`). The calendar starts empty and only holds posts
 * someone made in the app. Every page reads the same store through
 * useSocialPosts().
 *
 * Approval flow: Sean sends a post for review (status "review"); Yash or Khush
 * approve it (status "scheduled", with an `approval` record) or decline it
 * (status "declined", with their comment). Approved posts either auto-post
 * through the Node API scheduler or Sean posts them by hand and marks them
 * published with the live link. Each post carries a comment thread and a list
 * of file links (Drive, Canva…). Review requests and decisions also land in the
 * #marketing chat channel.
 */
import { useSyncExternalStore } from 'react';
import { collection, deleteDoc, doc, onSnapshot, setDoc, writeBatch } from 'firebase/firestore';
import { PROPS, PLATFORM, PLATFORM_FORMATS } from './social';
import { db, describeFirestoreError, projectId } from '../services/firebase';
import { registerSync } from './store';
import { createOutbox } from './outbox';
import { postSystem } from './chatStore';
import { mergeImported } from './calendarImport.js';

const KEY = 'nirvana:social-posts';
const VERSION = 2; // v1 carried the sample set; bumping it starts everyone empty
const COL = 'socialPosts';

/**
 * The generated sample set that used to ship with the app had ids like p-1, p3,
 * p+2. Real posts are s-<base36>, so anything matching this is sample data
 * and gets dropped wherever it is still saved (localStorage or Firestore).
 */
const SAMPLE_ID = /^p[-+]?\d+$/;
const isSample = (p) => SAMPLE_ID.test(p.id);

/** Firestore rejects undefined values, so drop them. */
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const iso = (d) => (d instanceof Date ? d.toISOString() : d ?? null);
const date = (v) => (v ? new Date(v) : null);

const serialize = (p) => clean({
  ...p,
  start: p.start.toISOString(),
  property: p.property.id,
  media: p.media ?? [],
  links: p.links ?? [],
  comments: (p.comments ?? []).map((c) => ({ ...c, at: iso(c.at) })),
  approval: p.approval ? { ...p.approval, at: iso(p.approval.at) } : null,
  publishedAt: iso(p.publishedAt),
  failedAt: iso(p.failedAt),
  reviewAt: iso(p.reviewAt),
  permalink: p.permalink ?? null,
});
const hydrate = (p) => ({
  ...p,
  start: new Date(p.start),
  property: PROPS[p.property] ?? PROPS.brand,
  media: p.media ?? [],
  hashtags: p.hashtags ?? '',
  links: p.links ?? [],
  comments: (p.comments ?? []).map((c) => ({ ...c, at: new Date(c.at) })),
  approval: p.approval ? { ...p.approval, at: new Date(p.approval.at) } : null,
  publishedAt: date(p.publishedAt),
  failedAt: date(p.failedAt),
  reviewAt: date(p.reviewAt),
  permalink: p.permalink ?? null,
  checks: p.checks ?? {},
});

function loadLocal() {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (data && data.v === VERSION && Array.isArray(data.posts)) return data.posts.filter((p) => !isSample(p)).map(hydrate);
    }
  } catch {
    /* storage unavailable: start empty */
  }
  return [];
}

function saveLocal(posts) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ v: VERSION, posts: posts.map(serialize) }));
  } catch {
    /* private mode or quota: keep the in-memory copy */
  }
}

// Writes Firestore refused (rules denied, bad data) wait here and stay visible until they go through.
const outbox = createOutbox(KEY);
let state = outbox.overlay(loadLocal(), hydrate);
let sync = db
  ? { mode: 'firebase', status: 'connecting', note: '', project: projectId, pending: outbox.count() }
  : { mode: 'local', status: 'off', note: 'Firebase is not configured (VITE_FIREBASE_* in .env).', project: null, pending: 0 };
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());

function setSync(patch) {
  sync = { ...sync, ...patch, pending: outbox.count() };
  emit();
}

function commitLocal(next) {
  state = next;
  saveLocal(next);
  emit();
}

function remoteError(err) {
  setSync({ status: 'error', note: describeFirestoreError(err) });
}

// A refused write is kept in the outbox and laid back over the state, so the post stays on screen
// and on this device instead of being rolled back by the SDK and lost on the next reload.
const refused = (entry) => (err) => {
  outbox.add(entry);
  state = outbox.overlay(state, hydrate);
  saveLocal(state);
  remoteError(err);
};
const settled = (id) => () => { if (outbox.remove(id)) setSync({}); };
const remoteSet = (post) => {
  if (!db) return Promise.resolve();
  const data = serialize(post);
  return setDoc(doc(db, COL, post.id), data).then(settled(post.id)).catch(refused({ id: post.id, op: 'set', data }));
};
const remoteDelete = (id) => (db ? deleteDoc(doc(db, COL, id)).then(settled(id)).catch(refused({ id, op: 'delete' })) : Promise.resolve());

// Once the server answers again, send the waiting writes; whatever still fails waits for the next try.
let replaying = false;
async function replay() {
  if (replaying || !db || !outbox.count()) return;
  replaying = true;
  for (const x of outbox.list()) {
    try {
      if (x.op === 'delete') await deleteDoc(doc(db, COL, x.id));
      else await setDoc(doc(db, COL, x.id), x.data);
      outbox.remove(x.id);
    } catch (err) {
      remoteError(err);
      break;
    }
  }
  replaying = false;
  setSync({});
}

if (db) {
  const applySnap = (snap) => {
    if (snap.empty && snap.metadata.fromCache && state.length) return; // nothing cached yet, keep the local copy until the server answers
    const docs = snap.docs.map((d) => hydrate(d.data()));
    const samples = docs.filter(isSample);
    if (samples.length && !snap.metadata.fromCache) {
      // Sample posts left over from the old build: remove them for everyone, once.
      const batch = writeBatch(db);
      samples.forEach((p) => batch.delete(doc(db, COL, p.id)));
      batch.commit().catch(remoteError);
    }
    state = outbox.overlay(docs.filter((p) => !isSample(p)), hydrate);
    saveLocal(state);
    setSync({
      status: 'live',
      note: snap.metadata.fromCache ? 'Showing the local copy, syncing when Firestore answers.' : snap.metadata.hasPendingWrites ? 'Saving…' : '',
    });
    if (!snap.metadata.fromCache) replay();
  };
  // Firestore ends the listener on permission-denied, so a rules fix would never reach an open tab:
  // listen again every 30 s after an error until the stream holds.
  let retry = null;
  const listen = () => {
    onSnapshot(collection(db, COL), { includeMetadataChanges: true }, applySnap, (err) => {
      remoteError(err);
      clearTimeout(retry);
      retry = setTimeout(listen, 30_000);
    });
  };
  listen();
  // The SDK retries quietly when the Firestore API is off or the database does not exist yet,
  // so say so instead of showing "connecting" forever. The listener stays on and recovers by itself.
  setTimeout(() => {
    if (sync.status === 'connecting') {
      setSync({ status: 'error', note: 'Firestore is not answering. Create the database in the Firebase console (Build > Firestore Database) and check the API key; the local copy syncs once it connects.' });
    }
  }, 8000);
}
if (typeof window !== 'undefined') {
  // Another tab saved: pick it up.
  window.addEventListener('storage', (e) => {
    if (e.key === KEY && (!db || sync.status !== 'live')) {
      state = loadLocal();
      emit();
    }
  });
}

function subscribe(l) {
  listeners.add(l);
  return () => listeners.delete(l);
}
const getPostsSnapshot = () => state;
const getSyncSnapshot = () => sync;
registerSync({ col: COL, subscribe, getSync: getSyncSnapshot });

/** All posts, live. Re-renders when any post changes, here or in Firestore. */
export function useSocialPosts() {
  return useSyncExternalStore(subscribe, getPostsSnapshot, getPostsSnapshot);
}

/** { mode: 'firebase' | 'local', status: 'connecting' | 'live' | 'error' | 'off', note, project, pending } — pending = refused writes waiting on this device */
export function useSocialSync() {
  return useSyncExternalStore(subscribe, getSyncSnapshot, getSyncSnapshot);
}

export function getPosts() {
  return state;
}

const newId = (prefix = 's') => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** A format the platform accepts; falls back to the platform's first format. */
export function formatFor(platform, format) {
  const ok = PLATFORM_FORMATS[platform] ?? [];
  return ok.includes(format) ? format : ok[0] ?? format;
}

export function addPost({ id: givenId, ...fields }) {
  const post = {
    id: givenId ?? newId(),
    platform: 'instagram',
    format: 'reel',
    title: 'Untitled post',
    status: 'draft',
    start: new Date(),
    duration: 60,
    caption: '',
    plan: '',
    hashtags: '',
    groupId: undefined,
    campaign: undefined,
    owner: 'Sean',
    ugc: false,
    error: undefined,
    assets: 1,
    checks: {},
    media: [],
    links: [],
    comments: [],
    approval: null,
    publishedAt: null,
    permalink: null,
    ...fields,
    property: typeof fields.property === 'string' ? PROPS[fields.property] ?? PROPS.brand : fields.property ?? PROPS.brand,
  };
  post.format = formatFor(post.platform, post.format);
  commitLocal([...state, post]);
  remoteSet(post);
  return post;
}

export function updatePost(id, patch) {
  let changed = null;
  commitLocal(state.map((p) => {
    if (p.id !== id) return p;
    const next = { ...p, ...(typeof patch === 'function' ? patch(p) : patch) };
    if (typeof next.property === 'string') next.property = PROPS[next.property] ?? PROPS.brand;
    next.format = formatFor(next.platform, next.format);
    changed = next;
    return next;
  }));
  if (changed) remoteSet(changed);
  return changed;
}

export function setStatus(id, status) {
  updatePost(id, { status, error: status === 'failed' ? state.find((p) => p.id === id)?.error : undefined });
}

export function movePost(id, start) {
  updatePost(id, { start });
}

export function removePost(id) {
  commitLocal(state.filter((p) => p.id !== id));
  remoteDelete(id);
}

/** Copy a post to another platform as a draft at the same time. */
export function duplicatePost(id, platform) {
  const src = state.find((p) => p.id === id);
  if (!src) return null;
  return addPost({ ...src, id: undefined, platform, format: formatFor(platform, src.format), status: 'draft', error: undefined, checks: {}, comments: [], approval: null, publishedAt: null, permalink: null });
}

/* ---------- Review, approval, comments, files ---------- */

const who = (member) => (member ? { id: member.id, name: member.name } : { id: 'unknown', name: 'Someone' });
const label = (p) => `${PLATFORM[p.platform]?.label ?? p.platform} · “${p.title}”`;

/** Sean asks Yash or Khush to look at a post. */
export function sendForReview(id, member) {
  const post = updatePost(id, { status: 'review', approval: null, error: undefined, reviewAt: new Date() });
  if (post) postSystem('marketing', `${who(member).name} sent ${label(post)} for approval.`, member, { kind: 'approval', meta: { postId: post.id, status: 'review', title: post.title, platform: post.platform } });
  return post;
}

/** A CEO approves (-> scheduled) or declines (-> declined) a post, with an optional note. */
export function decidePost(id, decision, note, member) {
  const by = who(member);
  const at = new Date();
  const text = (note ?? '').trim();
  const post = updatePost(id, (p) => ({
    status: decision === 'approved' ? 'scheduled' : 'declined',
    approval: { decision, by: by.name, byId: by.id, at, note: text },
    error: undefined,
    comments: text ? [...(p.comments ?? []), { id: newId('c'), text, author: by.name, authorId: by.id, at, kind: decision }] : p.comments ?? [],
  }));
  if (post) postSystem('marketing', `${by.name} ${decision} ${label(post)}${text ? `: “${text}”` : '.'}`, member, { kind: 'approval', meta: { postId: post.id, status: decision, title: post.title, platform: post.platform, note: text || null } });
  return post;
}

/** The reviewer changes their mind: the post goes back to waiting, the decision and its note are dropped. */
export function undoDecision(id, member) {
  const by = who(member);
  const post = updatePost(id, (p) => ({
    status: 'review',
    approval: null,
    error: undefined,
    comments: (p.comments ?? []).filter((c) => !(c.kind !== 'comment' && c.authorId === p.approval?.byId && c.at?.getTime?.() === p.approval?.at?.getTime?.())),
  }));
  if (post) postSystem('marketing', `${by.name} took back their decision on ${label(post)}; it is waiting again.`, member, { kind: 'approval', meta: { postId: post.id, status: 'review', title: post.title, platform: post.platform } });
  return post;
}

export function addComment(id, text, member) {
  const body = (text ?? '').trim();
  if (!body) return null;
  const by = who(member);
  return updatePost(id, (p) => ({ comments: [...(p.comments ?? []), { id: newId('c'), text: body, author: by.name, authorId: by.id, at: new Date(), kind: 'comment' }] }));
}

export function removeComment(id, commentId) {
  return updatePost(id, (p) => ({ comments: (p.comments ?? []).filter((c) => c.id !== commentId) }));
}

/** Attach a Drive / Canva / Dropbox link (anything with a URL). */
export function addLink(id, url, title) {
  const href = (url ?? '').trim();
  if (!/^https?:\/\//i.test(href)) return null;
  let host = '';
  try { host = new URL(href).hostname.replace(/^www\./, ''); } catch { host = ''; }
  const kind = /drive\.google|docs\.google/.test(host) ? 'Google Drive' : /canva/.test(host) ? 'Canva' : /dropbox/.test(host) ? 'Dropbox' : /notion/.test(host) ? 'Notion' : /figma/.test(host) ? 'Figma' : host;
  return updatePost(id, (p) => ({ links: [...(p.links ?? []).filter((l) => l.url !== href), { url: href, title: (title ?? '').trim() || kind, kind, addedAt: new Date().toISOString() }] }));
}

export function removeLink(id, url) {
  return updatePost(id, (p) => ({ links: (p.links ?? []).filter((l) => l.url !== url) }));
}

/** Sean posted it by hand (or the scheduler did): record when and where. */
export function markPublished(id, permalink, member) {
  const post = updatePost(id, { status: 'published', publishedAt: new Date(), permalink: (permalink ?? '').trim() || null, error: undefined });
  if (post) postSystem('marketing', `${who(member).name} published ${label(post)}${post.permalink ? ` ${post.permalink}` : '.'}`, member, { kind: 'approval', meta: { postId: post.id, status: 'published', title: post.title, platform: post.platform, permalink: post.permalink ?? null } });
  return post;
}

/* ---------- Public review link ---------- */

/**
 * A post can be reviewed from a link that needs no sign-in (/review/:id?k=KEY),
 * for the CEOs before they have PMS accounts. The key is made the first time
 * Sean copies the link and stays on the post, so the link keeps working.
 */
export function ensureShareKey(id) {
  const post = state.find((p) => p.id === id);
  if (!post) return null;
  if (post.shareKey) return post.shareKey;
  const key = `${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 10)}`;
  updatePost(id, { shareKey: key });
  return key;
}

/**
 * The absolute link to send, or null when the post has no key yet. On the
 * laptop the link would say localhost, which Yash cannot open, so
 * VITE_PUBLIC_URL (the Vercel address) wins when it is set.
 */
export function shareUrl(post, origin = (import.meta.env.VITE_PUBLIC_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, '')) {
  if (!post?.shareKey) return null;
  return `${origin}/review/${encodeURIComponent(post.id)}?k=${post.shareKey}`;
}

/** Everything waiting on a CEO, oldest request first. */
export function awaitingApproval(posts = state) {
  return posts.filter((p) => p.status === 'review').sort((a, b) => a.start - b.start);
}

/** For undo: take a snapshot before a destructive change, restore it after. */
export function snapshot() {
  return state;
}

export function restore(posts) {
  const before = state;
  commitLocal(posts);
  if (!db) return;
  const keep = new Set(posts.map((p) => p.id));
  const batch = writeBatch(db);
  posts.forEach((p) => batch.set(doc(db, COL, p.id), serialize(p)));
  before.filter((p) => !keep.has(p.id)).forEach((p) => batch.delete(doc(db, COL, p.id)));
  batch.commit().catch(remoteError);
}

/** Empty the calendar (undo through the snapshot the caller took). */
export function clearPosts() {
  restore([]);
}

/** Distinct campaign names, for the editor's suggestions. */
export function campaignsOf(posts) {
  return [...new Set(posts.map((p) => p.campaign).filter(Boolean))].sort();
}

/* ---------- Bulk import (monthly calendar sheet) ---------- */

/**
 * Add or refresh many posts at once from a calendar sheet (serialized posts
 * from src/data/calendarImport.js). Existing posts keep what the app owns
 * (status, caption, media, comments...); new ones are created as given.
 * Returns { created, updated }.
 */
export function importPosts(serialized) {
  const byId = new Map(state.map((p) => [p.id, p]));
  let created = 0;
  let updated = 0;
  const incoming = serialized.map((raw) => {
    const was = byId.get(raw.id);
    if (was) updated += 1; else created += 1;
    const post = hydrate(mergeImported(raw, was ? serialize(was) : null));
    post.format = formatFor(post.platform, post.format);
    return post;
  });
  const ids = new Set(incoming.map((p) => p.id));
  commitLocal([...state.filter((p) => !ids.has(p.id)), ...incoming]);
  if (db) {
    const batch = writeBatch(db);
    incoming.forEach((p) => batch.set(doc(db, COL, p.id), serialize(p)));
    batch.commit().catch(remoteError);
  }
  return { created, updated };
}
