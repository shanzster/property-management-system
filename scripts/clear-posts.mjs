/**
 * Delete every post in the shared content calendar (Firestore `socialPosts`).
 * The "Clear all" button on /pms/social does the same from the browser.
 *
 *   node --env-file=.env scripts/clear-posts.mjs [--dry]
 *
 * Re-load a month afterwards with scripts/import-posts.mjs.
 */
import { initializeApp } from 'firebase/app';
import { collection, getDocsFromServer, getFirestore, setLogLevel, writeBatch } from 'firebase/firestore';

const dry = process.argv.includes('--dry');
const fb = process.env.VITE_FIREBASE_PROJECT_ID
  ? { apiKey: process.env.VITE_FIREBASE_API_KEY, projectId: process.env.VITE_FIREBASE_PROJECT_ID, appId: process.env.VITE_FIREBASE_APP_ID }
  : null;
if (!fb) { console.error('VITE_FIREBASE_* missing: run with node --env-file=.env'); process.exit(1); }

setLogLevel('silent');
const db = getFirestore(initializeApp(fb, 'clear'));
const col = collection(db, 'socialPosts');
const giveUp = setTimeout(() => { console.error(`Firestore ${fb.projectId} did not answer in 30s.`); process.exit(1); }, 30000);

const snap = await getDocsFromServer(col);
console.log(`Firestore ${fb.projectId}/socialPosts has ${snap.size} posts`);
if (dry || !snap.size) { clearTimeout(giveUp); console.log(dry ? 'dry run, nothing deleted' : 'nothing to delete'); process.exit(0); }

const docs = snap.docs;
for (let i = 0; i < docs.length; i += 400) {
  const batch = writeBatch(db);
  docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
  await batch.commit();
}
clearTimeout(giveUp);
console.log(`done: deleted ${docs.length} posts`);
process.exit(0);
