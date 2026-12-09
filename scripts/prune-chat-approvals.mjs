/**
 * Remove the automatic approval lines in Team chat (#marketing cards: "sent for
 * approval", "approved", "published"…) that point at posts which no longer
 * exist in the content calendar. Ordinary messages are never touched.
 *
 *   node --env-file=.env scripts/prune-chat-approvals.mjs [--dry] [--owner Sean]
 *
 * --owner limits it to cards posted by that member; without it every orphaned
 * card goes.
 */
import { initializeApp } from 'firebase/app';
import { collection, getDocsFromServer, getFirestore, setLogLevel, writeBatch } from 'firebase/firestore';

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const ownerIdx = args.indexOf('--owner');
const owner = ownerIdx === -1 ? null : (args[ownerIdx + 1] || '').toLowerCase();
const fb = process.env.VITE_FIREBASE_PROJECT_ID
  ? { apiKey: process.env.VITE_FIREBASE_API_KEY, projectId: process.env.VITE_FIREBASE_PROJECT_ID, appId: process.env.VITE_FIREBASE_APP_ID }
  : null;
if (!fb) { console.error('VITE_FIREBASE_* missing: run with node --env-file=.env'); process.exit(1); }
setLogLevel('silent');
const db = getFirestore(initializeApp(fb, 'prune'));
const giveUp = setTimeout(() => { console.error('Firestore did not answer in 30s.'); process.exit(1); }, 30000);

const posts = new Set((await getDocsFromServer(collection(db, 'socialPosts'))).docs.map((d) => d.id));
const msgs = (await getDocsFromServer(collection(db, 'chatMessages'))).docs;
const stale = msgs.filter((d) => {
  const m = d.data();
  if (m.kind !== 'approval' || m.meta?.emailApprovalId) return false;
  if (owner && String(m.author ?? '').toLowerCase() !== owner && String(m.authorId ?? '').toLowerCase() !== owner) return false;
  return !m.meta?.postId || !posts.has(m.meta.postId);
});
console.log(`${msgs.length} chat messages, ${posts.size} posts; ${stale.length} approval cards point at posts that are gone${owner ? ` (by ${owner})` : ''}`);
stale.forEach((d) => { const m = d.data(); console.log(`  ${String(m.at).slice(0, 16)} #${m.channel} ${m.author}: ${String(m.text).slice(0, 90)}`); });
if (dry || !stale.length) { clearTimeout(giveUp); console.log(dry ? 'dry run, nothing deleted' : 'nothing to delete'); process.exit(0); }
for (let i = 0; i < stale.length; i += 400) {
  const batch = writeBatch(db);
  stale.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
  await batch.commit();
}
clearTimeout(giveUp);
console.log(`done: deleted ${stale.length} approval cards`);
process.exit(0);
