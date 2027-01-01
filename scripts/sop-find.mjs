/**
 * Find the SOP sections that best match a question, for answering "sop" bridge tasks by hand.
 *
 *   node scripts/sop-find.mjs "early check-in rules at Altitude 22"      top 6 sections
 *   node scripts/sop-find.mjs --doc <docId> [--section <sectionId>]       one document or section in full
 *
 * Same library as the API (server/data/sop-index.json), scored by term overlap with a BM25-style
 * weighting so rare words count more. Prints docId / sectionId / heading, then the text.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const raw = JSON.parse(readFileSync(join(here, '..', 'server', 'data', 'sop-index.json'), 'utf8'));
const STOP = new Set('the a an and or of to in for on at is are be do does with what how when where who which this that it its we our your you can i if as by from not'.split(' '));
const tok = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w)).map((w) => (w.length > 5 ? w.replace(/(ies|es|s|ing|ed)$/, '') : w));

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); return i === -1 ? null : args[i + 1]; };

if (flag('--doc')) {
  const doc = raw.docs.find((d) => d.id === flag('--doc'));
  if (!doc) { console.log('No such document.'); process.exit(1); }
  const secs = flag('--section') ? doc.sections.filter((s) => s.id === flag('--section')) : doc.sections;
  console.log(`# ${doc.title} (${doc.kind} · ${doc.tag}) · docId ${doc.id}`);
  secs.forEach((s) => console.log(`\n## ${s.heading} · sectionId ${s.id}\n${s.text}`));
  process.exit(0);
}

const q = tok(args.join(' '));
if (!q.length) { console.log('Give a question.'); process.exit(1); }
const chunks = raw.docs.flatMap((doc) => doc.sections.map((s) => ({ doc, s, t: tok(`${doc.title} ${s.heading} ${s.text}`) })));
const N = chunks.length;
const avg = chunks.reduce((a, c) => a + c.t.length, 0) / N;
const df = new Map();
chunks.forEach((c) => new Set(c.t).forEach((w) => df.set(w, (df.get(w) ?? 0) + 1)));
const scored = chunks.map((c) => {
  let score = 0;
  q.forEach((w) => {
    const f = c.t.filter((x) => x === w).length;
    if (!f) return;
    const idf = Math.log(1 + (N - df.get(w) + 0.5) / (df.get(w) + 0.5));
    score += idf * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * c.t.length / avg));
  });
  return { ...c, score };
}).filter((c) => c.score > 0).sort((a, b) => b.score - a.score).slice(0, 6);
if (!scored.length) console.log('Nothing in the SOPs matches those words.');
scored.forEach((c) => console.log(`\n=== ${c.doc.title} (${c.doc.kind} · ${c.doc.tag}) · docId ${c.doc.id} · sectionId ${c.s.id} · ${c.s.heading} · score ${c.score.toFixed(1)}\n${c.s.text.slice(0, 1200)}${c.s.text.length > 1200 ? '…' : ''}`));
