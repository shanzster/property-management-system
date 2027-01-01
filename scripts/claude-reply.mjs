/**
 * Answer a job that came through the PMS (see scripts/claude-wait.mjs and CLAUDE.md "Jobs from the PMS").
 *
 *   node scripts/claude-reply.mjs <id> "what I did"          plain reply (kind "ask"); "@file.txt" reads the text from a file
 *   node scripts/claude-reply.mjs <id> --json <file.json>    structured result (caption, ideas, sop, newsletter)
 *   node scripts/claude-reply.mjs <id> --fail "why"          could not do it; the page shows the reason
 *   node scripts/claude-reply.mjs say "a line"               show a line on the dashboard widget
 */
import { readFileSync } from 'node:fs';
import { initializeApp } from 'firebase/app';
import { doc, getDoc, getFirestore, setDoc, setLogLevel, updateDoc } from 'firebase/firestore';

const fb = process.env.VITE_FIREBASE_PROJECT_ID
  ? { apiKey: process.env.VITE_FIREBASE_API_KEY, projectId: process.env.VITE_FIREBASE_PROJECT_ID, appId: process.env.VITE_FIREBASE_APP_ID }
  : null;
if (!fb) { console.log('VITE_FIREBASE_* is not set in .env.'); process.exit(1); }
setLogLevel('silent');
const db = getFirestore(initializeApp(fb, 'claude-reply'));
const [a, b, c] = process.argv.slice(2);
const iso = () => new Date().toISOString();
const text = (v) => (v?.startsWith('@') ? readFileSync(v.slice(1), 'utf8').trim() : v ?? '');

try {
  if (a === 'say' && b) {
    const id = `ct-say-${Date.now().toString(36)}`;
    await setDoc(doc(db, 'claudeTasks', id), { id, kind: 'ask', text: '', input: null, page: '', authorId: 'claude', author: 'Claude', at: iso(), status: 'done', reply: text(b).slice(0, 4000), result: null, error: null, takenAt: null, repliedAt: iso() });
  } else if (a && b) {
    const ref = doc(db, 'claudeTasks', a);
    const cur = await getDoc(ref);
    if (!cur.exists()) { console.log(`No job ${a}. Run: npm run claude:todo`); process.exit(1); }
    if (b === '--json') {
      const result = JSON.parse(readFileSync(c, 'utf8'));
      await updateDoc(ref, { status: 'done', result, reply: null, error: null, repliedAt: iso() });
    } else if (b === '--fail') {
      await updateDoc(ref, { status: 'failed', error: text(c).slice(0, 1000) || 'Claude could not do this one.', repliedAt: iso() });
    } else {
      await updateDoc(ref, { status: 'done', reply: text(b).slice(0, 4000), error: null, repliedAt: iso() });
    }
  } else {
    console.log('Usage: claude-reply.mjs <id> "reply" | <id> --json <file> | <id> --fail "why" | say "line"');
    process.exit(1);
  }
  console.log('Shown in the PMS.');
  process.exit(0);
} catch (err) {
  console.log(`Could not write the reply (${err.code ?? err.message}).`);
  process.exit(1);
}
