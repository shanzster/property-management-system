/**
 * Client for the newsletter summarizer (server/summarize.mjs, proxied at /api).
 * When the API is not running, `summarizeArticle` throws with `offline: true`
 * so the page can offer a sample digest instead.
 */
import { apiUrl, apiOfflineHint } from './apiBase';
import { bridgeOnline, runOnBridge } from './bridge';

export async function apiHealth() {
  try {
    const r = await fetch(apiUrl('/api/health'), { signal: AbortSignal.timeout(1500) });
    if (!r.ok) return { ok: false };
    return await r.json();
  } catch {
    return { ok: false };
  }
}

/**
 * @param {{url?: string, text?: string, source?: string}} input
 * @returns {Promise<{title, source, topics, gist, points, forNirvana, readSeconds, url, model}>}
 */
export async function summarizeArticle(input) {
  if (bridgeOnline()) return runOnBridge('newsletter', input, { timeoutMs: 6 * 60 * 1000 });
  let r;
  try {
    r = await fetch(apiUrl('/api/summarize'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(120000),
    });
  } catch (err) {
    throw Object.assign(new Error(apiOfflineHint), { offline: true, cause: err });
  }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    // Vite returns 500/502 when the proxy target is down.
    const offline = r.status === 502 || r.status === 504 || (r.status === 500 && !body.error);
    throw Object.assign(new Error(body.error ?? `Summarize failed (${r.status}).`), { offline, status: r.status });
  }
  return body;
}

/**
 * Ask Claude (bridge only) to find new STR marketing articles worth reading and write their digests.
 * input { count, topics[], already[] (urls and titles already in the list) } -> { digests: [...] }
 */
export function findArticles(input) {
  return runOnBridge('find', { count: 5, ...input }, { timeoutMs: 8 * 60 * 1000 });
}
