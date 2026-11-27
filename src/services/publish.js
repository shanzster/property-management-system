/**
 * Auto-posting client. The Node API (server/scheduler.mjs) owns the tokens and
 * does the posting; the browser only asks for status or an immediate publish.
 */
import { useEffect, useState } from 'react';
import { apiUrl, apiOfflineHint } from './apiBase';

async function call(path, init) {
  let r;
  try {
    r = await fetch(apiUrl(path), { ...init, signal: AbortSignal.timeout(180000) });
  } catch (err) {
    throw Object.assign(new Error(apiOfflineHint), { offline: true, cause: err });
  }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const offline = r.status === 502 || r.status === 504 || (r.status === 500 && !body.error);
    throw Object.assign(new Error(body.error ?? `Request failed (${r.status}).`), { offline, status: r.status });
  }
  return body;
}

export const publishStatus = () => call('/api/publish/status');

/** Publish one post now. Returns the patch to apply to the post (status, permalink, error, log). */
export function publishNow(post) {
  // Caption and hashtags are kept apart in the PMS; the platforms get them as one text.
  const caption = [post.caption?.trim(), post.hashtags?.trim()].filter(Boolean).join('\n\n');
  // Only frames that made it to Cloudinary have a public URL the platforms can fetch.
  const media = (post.media ?? []).filter((m) => m.url).map(({ id, url }) => ({ id, url }));
  const payload = { ...post, caption, media, start: post.start instanceof Date ? post.start.toISOString() : post.start, property: post.property?.id ?? post.property };
  return call('/api/publish', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ post: payload }) });
}

/** Which platforms the API can post to right now. { publishers, firestore, lastRun, online } */
export function usePublishStatus() {
  const [s, setS] = useState({ online: false, publishers: {}, firestore: false, lastRun: null });
  useEffect(() => {
    let alive = true;
    const load = () => publishStatus().then((d) => alive && setS({ ...d, online: true })).catch(() => alive && setS((x) => ({ ...x, online: false })));
    load();
    const t = setInterval(load, 60000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  return s;
}
