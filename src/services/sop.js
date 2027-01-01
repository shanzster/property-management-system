/**
 * Client for the "Ask the SOPs" bot (server/sop.mjs, proxied at /api).
 * When the API is not running, `askSops` throws with `offline: true`.
 */
import { apiUrl, apiOfflineHint } from './apiBase';
import { bridgeOnline, runOnBridge } from './bridge';

async function call(path, init, timeout = 90000) {
  let r;
  try {
    r = await fetch(apiUrl(path), { ...init, signal: AbortSignal.timeout(timeout) });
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
 * @param {string} question
 * @param {{role: 'user'|'assistant', text: string}[]} history  earlier turns, oldest first
 * @returns {Promise<{found, answer, followUp, sources: [{docId, title, kind, tag, section, sectionId, quote}], related, model}>}
 */
export function askSops(question, history = []) {
  // Claude Code on the laptop answers from the same index (scripts/sop-find.mjs) when the bridge is on.
  if (bridgeOnline()) return runOnBridge('sop', { question, history: history.slice(-6) });
  return call('/api/sop/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question, history }) });
}

/** The documents the bot can answer from. */
export function sopDocs() {
  return call('/api/sop/docs', { method: 'GET' }, 8000);
}

/** One document with the full text of one section. */
export function sopSection(docId, sectionId) {
  const q = new URLSearchParams({ doc: docId, ...(sectionId ? { section: sectionId } : {}) });
  return call(`/api/sop/section?${q}`, { method: 'GET' }, 8000);
}
