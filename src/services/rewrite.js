/**
 * Caption rewrite. Goes to Claude Code on Sean's laptop through the bridge when it is online
 * (no API key needed); otherwise to the Node API (POST /api/rewrite), which needs ANTHROPIC_API_KEY.
 * Offline detection as in summarize.js: the calendar shows a hint instead of failing.
 */
import { apiUrl, apiOfflineHint } from './apiBase';
import { bridgeOnline, runOnBridge, bridgeOfflineHint } from './bridge';

export async function rewriteCaption(input) {
  if (bridgeOnline()) return runOnBridge('caption', input);
  let r;
  try {
    r = await fetch(apiUrl('/api/rewrite'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(60000),
    });
  } catch (err) {
    throw Object.assign(new Error(`${bridgeOfflineHint} ${apiOfflineHint}`), { offline: true, cause: err });
  }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const offline = r.status === 502 || r.status === 504 || (r.status === 500 && !body.error);
    throw Object.assign(new Error(body.error ?? `Rewrite failed (${r.status}).`), { offline, status: r.status });
  }
  return body;
}
