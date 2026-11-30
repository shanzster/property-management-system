/**
 * Load a monthly content calendar workbook into the shared content calendar
 * (Firestore `socialPosts`) from the command line. The "Import sheet" button
 * on /pms/social does the same from the browser; use this one for bulk loads
 * or when nobody has the app open.
 *
 *   node --env-file=.env scripts/import-posts.mjs "<calendar>.xlsx" [--property a22] [--sheet December] [--dry]
 *
 * Mapping lives in src/data/calendarImport.js: one Instagram post per row,
 * deterministic ids, so re-running updates the same posts and keeps what the
 * app owns (status, caption, media, comments…).
 *
 * Firestore is reached with the web SDK and the same VITE_FIREBASE_* config as
 * the browser (the scheduler does the same; fine for test-mode rules).
 */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { initializeApp } from 'firebase/app';
import { collection, doc, getDocsFromServer, getFirestore, setLogLevel, writeBatch } from 'firebase/firestore';
import { mergeImported, postsFromWorkbook } from '../src/data/calendarImport.js';
import { dateStrIn, zoneOf } from '../src/utils/zones.js';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--') && !args[args.indexOf(a) - 1]?.startsWith('--'));
const flag = (name) => { const i = args.indexOf(`--${name}`); return i === -1 ? null : args[i + 1]; };
const dry = args.includes('--dry');
const propertyId = flag('property') ?? 'a22';
if (!file) { console.error('usage: node --env-file=.env scripts/import-posts.mjs "<calendar>.xlsx" [--property a22] [--sheet <name>] [--dry]'); process.exit(2); }

const { sheet, posts } = await postsFromWorkbook(new Uint8Array(readFileSync(file)), { propertyId, fileName: basename(file), sheetName: flag('sheet') ?? undefined });
const count = (key) => JSON.stringify(posts.reduce((a, p) => ({ ...a, [p[key]]: (a[p[key]] ?? 0) + 1 }), {}));
const days = [...new Set(posts.map((p) => dateStrIn(new Date(p.start), zoneOf(propertyId))))];
console.log(`${posts.length} posts on sheet "${sheet}" for ${propertyId}: ${days.length} days, formats ${count('format')}, campaigns ${count('campaign')}`);
if (!posts.length) process.exit(1);
if (dry) { console.log('example:', JSON.stringify(posts[0], null, 1)); console.log('dry run, nothing written'); process.exit(0); }

const fb = process.env.VITE_FIREBASE_PROJECT_ID
  ? { apiKey: process.env.VITE_FIREBASE_API_KEY, projectId: process.env.VITE_FIREBASE_PROJECT_ID, appId: process.env.VITE_FIREBASE_APP_ID }
  : null;
if (!fb) { console.error('VITE_FIREBASE_* missing: run with node --env-file=.env'); process.exit(1); }

setLogLevel('silent');
const db = getFirestore(initializeApp(fb, 'import'));
const col = collection(db, 'socialPosts');
const giveUp = setTimeout(() => {
  console.error(`Firestore ${fb.projectId} did not answer in 30s. Create the database in the Firebase console (Build > Firestore Database) and check the rules, then run this again.`);
  process.exit(1);
}, 30000);

let existing;
try {
  existing = new Map((await getDocsFromServer(col)).docs.map((d) => [d.id, d.data()]));
} catch (err) {
  console.error(`Cannot read Firestore ${fb.projectId}/socialPosts: ${err.code ?? ''} ${err.message}`);
  if (err.code === 'unavailable') console.error("The backend refused the project (\"Permission denied on the service\"), which means no Firestore database exists yet. Firebase console > Build > Firestore Database > Create database, then run this again. Until then the app keeps posts in each browser's local storage; the Import sheet button on /pms/social loads them there.");
  process.exit(1);
}
console.log(`Firestore ${fb.projectId}/socialPosts has ${existing.size} posts`);

const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
let created = 0;
let updated = 0;
const batch = writeBatch(db);
for (const p of posts) {
  const was = existing.get(p.id);
  if (was) updated += 1; else created += 1;
  batch.set(doc(col, p.id), clean(mergeImported(p, was)));
}
await batch.commit();
clearTimeout(giveUp);
console.log(`done: ${created} created, ${updated} updated (brief refreshed, app edits kept)`);
process.exit(0);
