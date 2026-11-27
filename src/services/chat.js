/**
 * Chat extras that need the Node API: the Claude daily digest.
 *
 *   POST /api/chat/summarize { channel, date?, force?, messages? }
 */
import { apiUrl, apiOfflineHint } from './apiBase';
async function call(path, init) {
  let r;
  try {
    r = await fetch(apiUrl(path), { ...init, signal: AbortSignal.timeout(120000) });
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

/**
 * Summarise one channel for a day. `messages` is the browser's copy of that
 * day's messages, sent along so the digest also works when Firestore is off.
 * Returns the result for that channel: { written, summary, record, skipped?, error? }.
 */
export async function summarizeChannel(channel, { date, force = false, messages = [] } = {}) {
  const payload = {
    channel,
    date,
    force,
    messages: messages.map((m) => ({ id: m.id, channel: m.channel, text: m.text, author: m.author, authorId: m.authorId, role: m.role, kind: m.kind, at: m.at instanceof Date ? m.at.toISOString() : m.at })),
  };
  const body = await call('/api/chat/summarize', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  return body.results?.[0] ?? { written: false, error: 'No result.' };
}

export const digestStatus = () => call('/api/chat/digest/status');
