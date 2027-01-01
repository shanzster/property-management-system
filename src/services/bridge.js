/**
 * Run an AI job on Sean's laptop through the Claude bridge (src/data/claudeStore.js), instead of
 * the Node API and an Anthropic key. The page writes a typed task to Firestore, Claude Code takes it,
 * does the work and writes the result back; this resolves when it lands.
 *
 *   await runOnBridge('caption', { caption, title, platform, format, voice })  -> { caption, changes }
 *
 * Throws with `offline: true` when the watcher is not running, so callers can fall back to the API
 * or show "Claude is offline".
 */
import { bridgeOnline, createClaudeTask, awaitClaudeTask } from '../data/claudeStore';

export const bridgeOfflineHint = 'Claude is offline: the bridge on Sean\u2019s laptop is not running (say "start the bridge" in Claude Code).';

function whoami() {
  try {
    const u = JSON.parse(window.localStorage.getItem('nirvana:pms-user') || 'null');
    return u ? { id: u.username, name: u.name } : null;
  } catch {
    return null;
  }
}

export { bridgeOnline };

export async function runOnBridge(kind, input, { text = '', timeoutMs } = {}) {
  if (!bridgeOnline()) throw Object.assign(new Error(bridgeOfflineHint), { offline: true });
  const task = createClaudeTask({ kind, text, input, page: typeof window !== 'undefined' ? window.location.pathname : '', member: whoami() });
  if (!task) throw new Error('Nothing to send.');
  return awaitClaudeTask(task.id, { timeoutMs });
}
