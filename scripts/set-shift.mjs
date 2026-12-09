/**
 * Fix one shift's times by hand in Firestore (forgotten clock-outs, breaks
 * left running). Times are PH-time "YYYY-MM-DD HH:mm"; the shift keeps its id,
 * tasks and note.
 *
 *   node --env-file=.env scripts/set-shift.mjs --id S-xxx [--in "2026-12-09 02:17"] [--out "2026-12-09 11:19"] [--break "2026-12-09 08:08,2026-12-09 09:08"] [--dry]
 *
 * --break replaces every break on the shift (repeat it for more than one).
 */
import { initializeApp } from 'firebase/app';
import { doc, getDocFromServer, getFirestore, setDoc, setLogLevel } from 'firebase/firestore';

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i === -1 ? null : args[i + 1]; };
const opts = (name) => args.flatMap((a, i) => (a === name ? [args[i + 1]] : []));
const dry = args.includes('--dry');
const id = opt('--id');
if (!id) { console.error('--id is required'); process.exit(1); }

const PH_OFFSET = '+08:00';
const ph = (s) => { const d = new Date(`${s.trim().replace(' ', 'T')}:00${PH_OFFSET}`); if (Number.isNaN(d.getTime())) throw new Error(`bad time: ${s}`); return d; };
const phStr = (iso) => new Date(iso).toLocaleString('en-PH', { timeZone: 'Asia/Manila', hour12: true, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const dayOf = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const fmt = (ms) => `${Math.floor(ms / 3600000)}h ${String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0')}m`;

if (!process.env.VITE_FIREBASE_PROJECT_ID) { console.error('VITE_FIREBASE_* missing: run with node --env-file=.env'); process.exit(1); }
setLogLevel('silent');
const db = getFirestore(initializeApp({ apiKey: process.env.VITE_FIREBASE_API_KEY, projectId: process.env.VITE_FIREBASE_PROJECT_ID, appId: process.env.VITE_FIREBASE_APP_ID }, 'set-shift'));
setTimeout(() => { console.error('Firestore did not answer in 30s.'); process.exit(1); }, 30000);

const ref = doc(db, 'shifts', id);
const snap = await getDocFromServer(ref);
if (!snap.exists()) { console.error(`no shift ${id}`); process.exit(1); }
const s = snap.data();
const next = { ...s, edited: true };
if (opt('--in')) { const d = ph(opt('--in')); next.inAt = d.toISOString(); next.day = dayOf(d); }
if (opt('--out')) next.outAt = ph(opt('--out')).toISOString();
const brk = opts('--break');
if (brk.length) next.breaks = brk.map((b, i) => { const [a, z] = b.split(','); return { id: s.breaks?.[i]?.id ?? `b-fix${i}`, startAt: ph(a).toISOString(), endAt: ph(z).toISOString() }; });

const breakMs = (next.breaks ?? []).reduce((sum, b) => sum + (new Date(b.endAt) - new Date(b.startAt)), 0);
const worked = next.outAt ? new Date(next.outAt) - new Date(next.inAt) - breakMs : null;
console.log(`${id} (${s.person})`);
console.log(`  in     ${phStr(s.inAt)}  ->  ${phStr(next.inAt)} PH`);
console.log(`  out    ${s.outAt ? phStr(s.outAt) : 'running'}  ->  ${next.outAt ? phStr(next.outAt) : 'running'} PH`);
console.log(`  breaks ${(next.breaks ?? []).map((b) => `${phStr(b.startAt)} to ${phStr(b.endAt)}`).join('; ') || 'none'} (${fmt(breakMs)})`);
console.log(`  worked ${worked === null ? 'still running' : fmt(worked)}`);
if (dry) { console.log('dry run, nothing written'); process.exit(0); }
await setDoc(ref, next);
console.log('saved');
process.exit(0);
