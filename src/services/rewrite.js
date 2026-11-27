/**
 * Caption rewrite through the Node API (server/summarize.mjs, POST /api/rewrite).
 * Same offline detection as summarize.js: the calendar shows a hint instead
 * of failing when `npm run api` is not running.
 */
import { apiUrl, apiOfflineHint } from './apiBase';
export async function rewriteCaption(input) {
  let r;
  try {
    r = await fetch(apiUrl('/api/rewrite'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(60000),
    });
  } catch (err) {
    throw Object.assign(new Error(apiOfflineHint), { offline: true, cause: err });
  }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const offline = r.status === 502 || r.status === 504 || (r.status === 500 && !body.error);
    throw Object.assign(new Error(body.error ?? `Rewrite failed (${r.status}).`), { offline, status: r.status });
  }
  return body;
}
