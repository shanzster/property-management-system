/**
 * Build the SOP search index the "Ask the SOPs" bot answers from.
 *
 *   node scripts/build-sop-index.mjs "<folder with the Drive export>"
 *
 * The folder is the unzipped Google Drive export of "03 SOPs & Policies"
 * (01_POLICY LIBRARY, 02_SOP LIBRARY, 03_References, 04_Archived). Every .docx
 * becomes one document split into sections at its headings, written to
 * server/data/sop-index.json. Re-run it whenever the SOPs change in Drive.
 *
 * The index holds the full SOP text (door codes, Wi-Fi details and the like
 * included), so the repo it sits in must stay private.
 */
import { readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, basename, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import mammoth from 'mammoth';

const here = dirname(fileURLToPath(import.meta.url));
const root = process.argv[2];
if (!root) {
  console.error('Usage: node scripts/build-sop-index.mjs "<folder with the Drive export>"');
  process.exit(1);
}

const CATEGORY = [
  [/01_POLICY/i, 'Policy'],
  [/02_SOP/i, 'SOP'],
  [/03_Ref/i, 'Reference'],
  [/04_Arch/i, 'Archived'],
];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.docx$/i.test(name) && !name.startsWith('~$')) out.push(p);
  }
  return out;
}

/** "SOP - A22 - Wi-Fi and Internet Troubleshooting SOP.docx" -> { title, tag } */
function describe(file) {
  const stem = basename(file).replace(/\.docx$/i, '').replace(/_+$/, '').trim();
  const m = stem.match(/^(POLICY|SOP|REFERENCE)\s*[-–:_]\s*(A22|ALL|SAM)\s*[-–:_]\s*(.+)$/i);
  if (m) return { title: m[3].trim(), tag: m[2].toUpperCase(), kind: m[1].toUpperCase() };
  const tag = /altitude\s*22|a22/i.test(stem) ? 'A22' : /samaya|\bSAM\b/i.test(stem) ? 'SAM' : 'ALL';
  return { title: stem.replace(/^(SOP|POLICY|REFERENCE)\s*[-–:_]\s*/i, '').trim(), tag, kind: null };
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const clean = (s) => s
  .replace(/<a[^>]*><\/a>/g, '') // Google Docs bookmark anchors
  .replace(/\\([#*_\-.[\]()])/g, '$1') // markdown escapes mammoth adds
  .replace(/__+/g, '')
  .replace(/\*\*/g, '')
  .replace(/[ \t]+\n/g, '\n')
  .replace(/\n{3,}/g, '\n\n')
  .trim();

/** Split markdown into sections at headings; a doc with no headings is one section. */
function sections(markdown) {
  const out = [];
  let cur = { heading: 'Overview', text: '' };
  for (const line of markdown.split('\n')) {
    const h = line.match(/^(#{1,4})\s+(.+)$/);
    if (h) {
      if (cur.text.trim()) out.push(cur);
      const heading = clean(h[2]).replace(/\s+/g, ' ').trim();
      cur = { heading: heading || cur.heading, text: '' }; // an anchor-only heading keeps the previous title
    } else {
      cur.text += `${line}\n`;
    }
  }
  if (cur.text.trim()) out.push(cur);
  // Merge tiny sections into the previous one so each chunk carries enough context.
  const merged = [];
  for (const s of out) {
    const text = clean(s.text);
    if (!text) continue;
    if (merged.length && text.length < 160) merged[merged.length - 1].text += `\n\n${s.heading}\n${text}`;
    else merged.push({ heading: s.heading, text });
  }
  return merged.map((s, i) => ({ ...s, id: `s${i + 1}` }));
}

const files = walk(root);
const docs = [];
const ids = new Map(); // two files can share a title (e.g. an older copy); keep both, with distinct ids
const uniqueId = (id) => { const n = (ids.get(id) ?? 0) + 1; ids.set(id, n); return n === 1 ? id : `${id}-${n}`; };
for (const file of files) {
  const rel = relative(root, file);
  const category = CATEGORY.find(([re]) => re.test(rel))?.[1] ?? 'Reference';
  const { title, tag, kind } = describe(file);
  const { value } = await mammoth.convertToMarkdown({ path: file });
  const secs = sections(value);
  const words = secs.reduce((n, s) => n + s.text.split(/\s+/).length, 0);
  docs.push({
    id: uniqueId(`${category.toLowerCase()}-${tag.toLowerCase()}-${slug(title)}`),
    title,
    kind: kind ?? category.toUpperCase(),
    category,
    tag,
    file: basename(file),
    folder: dirname(rel),
    words,
    sections: secs,
  });
  console.log(`${category.padEnd(9)} ${tag.padEnd(3)} ${title}  (${secs.length} sections, ${words} words)`);
}

docs.sort((a, b) => a.category.localeCompare(b.category) || a.title.localeCompare(b.title));
const outFile = join(here, '..', 'server', 'data', 'sop-index.json');
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, JSON.stringify({ builtAt: new Date().toISOString(), source: basename(root), docs }, null, 1));
console.log(`\n${docs.length} documents, ${docs.reduce((n, d) => n + d.sections.length, 0)} sections -> ${relative(process.cwd(), outFile)}`);
