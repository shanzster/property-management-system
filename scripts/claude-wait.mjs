/**
 * The laptop half of "ask Claude from the PMS" (src/data/claudeStore.js).
 *
 *   node scripts/claude-wait.mjs        wait for an ask: heartbeat every 10 s, exit the moment one lands
 *   node scripts/claude-wait.mjs todo   list asks Claude took but has not answered
 *
 * Claude Code runs `wait` in the background. When it exits it prints what arrived; Claude starts
 * it again first, then does the work and answers with scripts/claude-reply.mjs. Run with
 * `node --env-file-if-exists=.env` (npm run claude:wait) so VITE_FIREBASE_* is set.
 */
import os from 'node:os';
import { initializeApp } from 'firebase/app';
import { collection, doc, getDocs, getFirestore, onSnapshot, query, runTransaction, setDoc, setLogLevel, where } from 'firebase/firestore';

const fb = process.env.VITE_FIREBASE_PROJECT_ID
  ? { apiKey: process.env.VITE_FIREBASE_API_KEY, projectId: process.env.VITE_FIREBASE_PROJECT_ID, appId: process.env.VITE_FIREBASE_APP_ID }
  : null;
if (!fb) { console.log('STOP: VITE_FIREBASE_* is not set in .env, so there is no Firestore to watch.'); process.exit(1); }
setLogLevel('silent');
const db = getFirestore(initializeApp(fb, 'claude-wait'));
const TASKS = 'claudeTasks';
const WATCHER = doc(db, 'claudeStatus', 'watcher');
const WAIT_MS = 55 * 60 * 1000;
const HOST = os.hostname();
const iso = () => new Date().toISOString();

const beat = (handoff = false) => setDoc(WATCHER, { id: 'watcher', at: iso(), handoff, host: HOST });
const show = (tasks) => tasks.forEach((t) => console.log(JSON.stringify({ id: t.id, kind: t.kind ?? 'ask', text: t.text, input: t.input ?? null, page: t.page, author: t.author })));

async function claim(snapDocs) {
  const got = [];
  for (const d of snapDocs) {
    try {
      const ok = await runTransaction(db, async (tx) => {
        const cur = await tx.get(d.ref);
        if (!cur.exists() || cur.data().status !== 'sent') return false;
        tx.update(d.ref, { status: 'has', takenAt: iso() });
        return true;
      });
      if (ok) got.push({ id: d.id, ...d.data() });
    } catch { /* someone else took it or Firestore blinked: skip */ }
  }
  return got;
}

function leave(code, line) {
  console.log(line);
  process.exit(code);
}

async function todo() {
  try {
    const snap = await getDocs(query(collection(db, TASKS), where('status', '==', 'has')));
    const left = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    left.length ? show(left) : console.log('Nothing is waiting.');
    process.exit(0);
  } catch (err) {
    leave(1, `STOP: Firestore refused (${err.code ?? err.message}). Fix the rules (firestore.rules).`);
  }
}

async function wait() {
  try { await beat(); } catch (err) {
    leave(1, `STOP: Firestore refused the heartbeat (${err.code ?? err.message}). Fix the rules (firestore.rules), then start the watcher again.`);
  }
  const hb = setInterval(() => beat().catch(() => {}), 10_000);
  const quit = setTimeout(async () => { clearInterval(hb); await setDoc(WATCHER, { id: 'watcher', at: new Date(0).toISOString(), handoff: false, host: HOST }).catch(() => {}); leave(0, 'WAIT: nothing new. Start the watcher again in the background.'); }, WAIT_MS);
  let busy = false;
  onSnapshot(query(collection(db, TASKS), where('status', '==', 'sent')), async (snap) => {
    if (busy || snap.empty || snap.metadata.fromCache) return;
    busy = true;
    await new Promise((r) => setTimeout(r, 1500)); // a second ask may be right behind the first
    const got = await claim(snap.docs);
    if (!got.length) { busy = false; return; }
    clearInterval(hb); clearTimeout(quit);
    await beat(true).catch(() => {});
    console.log('FROM THE PMS. Start the watcher again in the background first (npm run claude:wait), then do these. See CLAUDE.md "Jobs from the PMS" for what each kind expects; answer with npm run claude:reply -- <id> --json <file> (caption, ideas, sop, newsletter) or npm run claude:reply -- <id> "<one short line>" (ask):');
    show(got);
    process.exit(0);
  }, (err) => { clearInterval(hb); clearTimeout(quit); leave(1, `STOP: Firestore listener failed (${err.code ?? err.message}). Fix the rules, then start the watcher again.`); });
}

process.argv[2] === 'todo' ? todo() : wait();
