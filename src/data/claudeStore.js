/**
 * Asking Claude from the PMS, wherever the PMS is open (laptop, the hosted site, a phone).
 *
 *   claudeTasks   one doc per ask { id, text, page, authorId, author, at, status, reply, repliedAt }
 *                 status: 'sent' (waiting) -> 'has' (Claude took it) -> 'done' (reply written)
 *   claudeStatus  one doc, `watcher`: { at, handoff, host } written every 10 s by scripts/claude-wait.mjs
 *                 on Sean's laptop. A fresh `at` means Claude is listening; `handoff` means it just took a task.
 *
 * The laptop does the reaching: nothing on the internet can call it, so it long-polls Firestore
 * (scripts/claude-wait.mjs), exits the moment a task lands, and Claude Code restarts it after reading
 * what it printed. Replies come back through scripts/claude-reply.mjs and appear here live.
 */
import { useEffect, useState } from 'react';
import { createStore, newId } from './store';

const toISO = (d) => (d instanceof Date ? d.toISOString() : d ?? null);
const toDate = (v) => (v ? new Date(v) : null);

export const claudeTasks = createStore({
  col: 'claudeTasks',
  key: 'nirvana:claude-tasks',
  version: 1,
  hydrate: (t) => ({ ...t, at: toDate(t.at), takenAt: toDate(t.takenAt), repliedAt: toDate(t.repliedAt) }),
  serialize: (t) => ({ ...t, at: toISO(t.at), takenAt: toISO(t.takenAt), repliedAt: toISO(t.repliedAt) }),
  sort: (a, b) => (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0),
  order: { field: 'at', dir: 'desc' },
  max: 50,
});

export const claudeStatus = createStore({ col: 'claudeStatus', key: 'nirvana:claude-status', version: 1 });

export const useClaudeTasks = claudeTasks.use;
export const useClaudeSync = claudeTasks.useSync;

/** Send an ask. It waits in Firestore until the watcher on the laptop takes it, even if that is later. */
export function askClaude({ text, page = '', member = null }) {
  const body = String(text ?? '').trim().slice(0, 4000);
  if (!body) return null;
  return claudeTasks.set({
    id: newId('ct'),
    text: body,
    page: String(page).slice(0, 500),
    authorId: member?.id ?? 'unknown',
    author: member?.name ?? 'Someone',
    at: new Date(),
    status: 'sent',
    reply: null,
    takenAt: null,
    repliedAt: null,
  });
}

export const LIVE_S = 25; // a heartbeat older than this means the watcher is gone
export const HANDOFF_S = 15 * 60; // after a handoff, Claude is "working" until it restarts the watcher or this passes

/**
 * { state: 'live' | 'working' | 'off', at: Date | null, host, ageS }
 * Re-evaluated every 5 s so the widget turns off by itself when the laptop goes quiet.
 */
export function useClaudeState() {
  const docs = claudeStatus.use();
  const tasks = claudeTasks.use();
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 5000);
    return () => clearInterval(t);
  }, []);
  const w = docs.find((d) => d.id === 'watcher');
  const at = w?.at ? new Date(w.at) : null;
  const ageS = at ? (Date.now() - at.getTime()) / 1000 : Infinity;
  const taken = tasks.some((t) => t.status === 'has');
  let state = 'off';
  if (w?.handoff || taken) state = ageS < HANDOFF_S ? 'working' : 'off';
  else if (ageS < LIVE_S) state = 'live';
  return { state, at, host: w?.host ?? null, ageS };
}
