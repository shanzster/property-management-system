/**
 * Answer an ask that came through the PMS (see scripts/claude-wait.mjs).
 *
 *   node scripts/claude-reply.mjs <id> "what I did"     mark it done; the reply shows in the dashboard widget
 *   node scripts/claude-reply.mjs say "a question"      show a line on the widget without finishing anything
 */
import { initializeApp } from 'firebase/app';
import { doc, getDoc, getFirestore, setDoc, setLogLevel, updateDoc } from 'firebase/firestore';

const fb = process.env.VITE_FIREBASE_PROJECT_ID
  ? { apiKey: process.env.VITE_FIREBASE_API_KEY, projectId: process.env.VITE_FIREBASE_PROJECT_ID, appId: process.env.VITE_FIREBASE_APP_ID }
  : null;
if (!fb) { console.log('VITE_FIREBASE_* is not set in .env.'); process.exit(1); }
setLogLevel('silent');
const db = getFirestore(initializeApp(fb, 'claude-reply'));
const [a, b] = process.argv.slice(2);
const iso = () => new Date().toISOString();

try {
  if (a === 'say' && b) {
    const id = `ct-say-${Date.now().toString(36)}`;
    await setDoc(doc(db, 'claudeTasks', id), { id, text: '', page: '', authorId: 'claude', author: 'Claude', at: iso(), status: 'done', reply: b.slice(0, 4000), takenAt: null, repliedAt: iso() });
  } else if (a && b) {
    const ref = doc(db, 'claudeTasks', a);
    const cur = await getDoc(ref);
    if (!cur.exists()) { console.log(`No ask ${a}. Run: npm run claude:todo`); process.exit(1); }
    await updateDoc(ref, { status: 'done', reply: b.slice(0, 4000), repliedAt: iso() });
  } else {
    console.log('Usage: claude-reply.mjs <id> "reply"  |  claude-reply.mjs say "line"');
    process.exit(1);
  }
  console.log('Shown in the PMS.');
  process.exit(0);
} catch (err) {
  console.log(`Could not write the reply (${err.code ?? err.message}).`);
  process.exit(1);
}
