/**
 * Ask the SOPs: answers a question from the SOP library and says which SOP
 * (and section) the answer came from.
 *
 *   POST /api/sop/ask   { question, history?: [{ role: 'user'|'assistant', text }] }
 *                       -> { answer, found, sources: [{ docId, title, kind, tag, section, quote }], related: [...], model }
 *   GET  /api/sop/docs  -> { builtAt, count, docs: [{ id, title, kind, category, tag, sections }] }
 *
 * The library is server/data/sop-index.json, built from the Drive export by
 * scripts/build-sop-index.mjs. Retrieval is BM25 over sections (no embeddings,
 * nothing to host); Claude then answers from the best sections only and cites
 * them, so the answer is only ever what the SOPs say.
 */
import Anthropic from '@anthropic-ai/sdk';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';

const MODEL = 'claude-opus-5-5';
const here = dirname(fileURLToPath(import.meta.url));

let index = null;
function load() {
  if (index) return index;
  let raw;
  try {
    raw = JSON.parse(readFileSync(join(here, 'data', 'sop-index.json'), 'utf8'));
  } catch {
    return null;
  }
  const chunks = [];
  for (const doc of raw.docs) {
    for (const s of doc.sections) {
      const text = `${doc.title}. ${s.heading}. ${s.text}`;
      chunks.push({ doc, section: s, tokens: tokenize(text), length: 0 });
    }
  }
  // BM25 statistics.
  const df = new Map();
  let total = 0;
  for (const c of chunks) {
    c.tf = new Map();
    for (const t of c.tokens) c.tf.set(t, (c.tf.get(t) ?? 0) + 1);
    for (const t of c.tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
    c.length = c.tokens.length;
    total += c.length;
  }
  index = { builtAt: raw.builtAt, docs: raw.docs, chunks, df, avgLen: total / Math.max(1, chunks.length) };
  return index;
}

const STOP = new Set('the a an and or of to in on at for is are be was were it its this that with as by from do does how what where when which who why can i we you your our their they them there here any all some not no yes if then than so'.split(' '));
const SYNONYMS = {
  wifi: ['wi', 'fi', 'internet', 'network', 'router', 'deco', 'password'],
  wi: ['wifi'],
  password: ['passcode', 'code', 'login'],
  code: ['codes', 'passcode', 'lock', 'schlage', 'keypad'],
  codes: ['code'],
  lock: ['lockout', 'locked', 'schlage', 'door', 'key', 'keys'],
  locked: ['lockout', 'lock', 'emergency', 'code', 'schlage'],
  lockout: ['locked', 'lock', 'emergency', 'code'],
  spend: ['spending', 'authority', 'approval', 'purchase', 'vendor', 'budget'],
  yash: ['owner', 'approval', 'approve', 'escalate', 'escalation'],
  approval: ['approve', 'owner', 'authority'],
  emergency: ['urgent', 'escalation', 'lockout', 'fire', 'medical'],
  checkin: ['check', 'arrival', 'early'],
  checkout: ['check', 'departure', 'late'],
  cleaner: ['cleaners', 'cleaning', 'turnover', 'maria'],
  cleaning: ['cleaner', 'turnover', 'checklist'],
  refund: ['cancellation', 'cancel', 'refunds'],
  cancel: ['cancellation', 'refund'],
  hottub: ['hot', 'tub', 'spa'],
  trash: ['garbage', 'waste', 'bins', 'dumpster'],
  pet: ['pets', 'dog', 'dogs', 'animal'],
  party: ['parties', 'events', 'noise', 'hoa'],
  review: ['reviews', 'rating', 'star'],
  damage: ['damages', 'breakage', 'claim', 'deposit', 'happy'],
  pool: ['swimming', 'pool'],
  heat: ['heating', 'thermostat', 'hvac', 'furnace', 'temperature'],
  leak: ['water', 'sensor', 'yolink'],
  bug: ['bugs', 'gnats', 'flies', 'pest', 'insects'],
};

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((t) => t && !STOP.has(t))
    .map((t) => (t.endsWith('s') && t.length > 4 && !t.endsWith('ss') ? t.slice(0, -1) : t));
}

function expand(tokens) {
  const out = new Map();
  for (const t of tokens) {
    out.set(t, Math.max(out.get(t) ?? 0, 1));
    const joined = t.replace(/-/g, '');
    for (const s of SYNONYMS[t] ?? SYNONYMS[joined] ?? []) out.set(s, Math.max(out.get(s) ?? 0, 0.5));
  }
  return out;
}

/** Top sections for a question, BM25 with a light synonym expansion. */
export function search(question, { limit = 8 } = {}) {
  const ix = load();
  if (!ix) return [];
  const terms = expand(tokenize(question));
  const k1 = 1.4;
  const b = 0.75;
  const N = ix.chunks.length;
  const scored = [];
  for (const c of ix.chunks) {
    let score = 0;
    for (const [t, w] of terms) {
      const f = c.tf.get(t);
      if (!f) continue;
      const n = ix.df.get(t) ?? 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      score += w * idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * c.length) / ix.avgLen)));
    }
    // A hit in the document title or the heading is worth more than one in the body.
    const head = tokenize(`${c.doc.title} ${c.section.heading}`);
    for (const [t, w] of terms) if (head.includes(t)) score += 1.2 * w;
    if (c.doc.category === 'Archived') score *= 0.4;
    if (score > 0) scored.push({ score, c });
  }
  scored.sort((a, b2) => b2.score - a.score);
  return scored.slice(0, limit).map(({ score, c }) => ({ score, doc: c.doc, section: c.section }));
}

const Answer = z.object({
  found: z.boolean().describe('true when the SOPs answer the question; false when they do not cover it'),
  answer: z.string().describe('The answer in plain words for Kim, 1 to 6 short sentences or a short numbered list. Only what the SOPs say. If found is false, say the SOPs do not cover it and what the closest SOP covers instead.'),
  sources: z.array(z.object({
    ref: z.number().int().describe('The [n] number of the passage you used'),
    quote: z.string().describe('The exact words from that passage that answer the question, max 30 words'),
  })).max(4).describe('The passages the answer came from, most important first. Empty when found is false.'),
  followUp: z.string().nullable().describe('One short follow-up Kim might ask next that the SOPs can answer, or null'),
});

const SYSTEM = `You are the SOP assistant for Nirvana Stays, an owner-operated short-term-rental company with two homes: Altitude 22 (A22) in Bethel, Maine, and Samaya (SAM) in Sedona, Arizona. You answer questions from Kim, the Operations Manager, and the rest of the team.

You will be given numbered passages from the company's SOP library (policies, SOPs and reference docs). Answer only from those passages.

Rules:
- Use only what the passages say. Never add steps, numbers, names, codes or contacts that are not in them. If the passages do not answer the question, set found to false and say so plainly; point to the closest SOP if one is near.
- Be short and practical. Kim is usually mid-task. Lead with the answer, then the steps if there are steps.
- When passages disagree, say so and prefer the SOP over a reference doc, and the newer-looking one over an archived one.
- When a passage is about one home (A22 or SAM) say which home it applies to.
- Cite every passage you used in sources with its [n] number and a short exact quote.
- Plain words, no filler, no preamble.`;

const client = new Anthropic();

function fmtHistory(history) {
  return (Array.isArray(history) ? history : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string')
    .slice(-6)
    .map((m) => ({ role: m.role, content: m.text.slice(0, 2000) }));
}

export async function ask({ question, history }) {
  const ix = load();
  if (!ix) throw Object.assign(new Error('The SOP index is missing. Run `node scripts/build-sop-index.mjs "<Drive export folder>"` and restart the API.'), { status: 503 });
  const hits = search(question, { limit: 8 });
  if (hits.length === 0) {
    return { found: false, answer: 'Nothing in the SOP library matches that question. Try other words, or ask about a home, a policy or a process by name.', sources: [], related: [], model: null };
  }
  const passages = hits.map((h, i) => `[${i + 1}] ${h.doc.kind} · ${h.doc.tag} · "${h.doc.title}" › ${h.section.heading}\n${h.section.text.slice(0, 3500)}`).join('\n\n');

  let response;
  try {
    response = await client.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    output_config: { effort: 'medium', format: zodOutputFormat(Answer) },
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    messages: [
      ...fmtHistory(history),
      { role: 'user', content: `Passages from the SOP library:\n\n${passages}\n\nQuestion: ${question}` },
      ],
    });
  } catch (err) {
    // No key, or Claude is down: still hand back the matching sections, labelled as search only.
    const noClaude = err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.APIConnectionError || /authentication method/i.test(err.message ?? '');
    if (!noClaude) throw err;
    return searchOnly(hits, err instanceof Anthropic.AuthenticationError || /authentication method/i.test(err.message ?? '') ? 'no-key' : 'offline');
  }

  if (response.stop_reason === 'refusal') throw Object.assign(new Error('The model declined to answer this question.'), { status: 422 });
  if (!response.parsed_output) throw Object.assign(new Error('Could not parse the answer.'), { status: 502 });

  const out = response.parsed_output;
  const sources = out.sources
    .map((s) => ({ ...s, hit: hits[s.ref - 1] }))
    .filter((s) => s.hit)
    .map(({ hit, quote }) => ({ docId: hit.doc.id, title: hit.doc.title, kind: hit.doc.kind, tag: hit.doc.tag, category: hit.doc.category, file: hit.doc.file, section: hit.section.heading, sectionId: hit.section.id, quote }));
  const cited = new Set(sources.map((s) => s.docId));
  const related = [];
  for (const h of hits) {
    if (cited.has(h.doc.id) || related.some((r) => r.docId === h.doc.id)) continue;
    related.push({ docId: h.doc.id, title: h.doc.title, kind: h.doc.kind, tag: h.doc.tag, section: h.section.heading });
    if (related.length >= 3) break;
  }
  return { found: out.found, answer: out.answer, followUp: out.followUp ?? null, sources, related, model: response.model };
}

/** The answer when Claude cannot be reached: the best-matching sections, quoted, nothing written. */
function searchOnly(hits, reason) {
  const seen = new Set();
  const sources = [];
  for (const h of hits) {
    const key = `${h.doc.id}/${h.section.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const words = h.section.text.replace(/\s+/g, ' ').trim().split(' ');
    sources.push({ docId: h.doc.id, title: h.doc.title, kind: h.doc.kind, tag: h.doc.tag, category: h.doc.category, file: h.doc.file, section: h.section.heading, sectionId: h.section.id, quote: words.slice(0, 40).join(' ') + (words.length > 40 ? '…' : '') });
    if (sources.length >= 4) break;
  }
  const why = reason === 'no-key'
    ? 'Claude is not set up on the API yet (add ANTHROPIC_API_KEY to .env and restart `npm run api`), so this is a search result rather than a written answer.'
    : 'Claude could not be reached just now, so this is a search result rather than a written answer.';
  return { found: sources.length > 0, mode: 'search', answer: `These SOP sections match your question. Open one to read it.\n\n${why}`, followUp: null, sources, related: [], model: null };
}

export function listDocs() {
  const ix = load();
  if (!ix) return null;
  return {
    builtAt: ix.builtAt,
    count: ix.docs.length,
    docs: ix.docs.map((d) => ({ id: d.id, title: d.title, kind: d.kind, category: d.category, tag: d.tag, file: d.file, sections: d.sections.length, words: d.words })),
  };
}

/** Full text of one section, for the "show me the SOP" link under an answer. */
export function getSection(docId, sectionId) {
  const ix = load();
  const doc = ix?.docs.find((d) => d.id === docId);
  if (!doc) return null;
  const section = sectionId ? doc.sections.find((s) => s.id === sectionId) : null;
  return { id: doc.id, title: doc.title, kind: doc.kind, tag: doc.tag, category: doc.category, file: doc.file, folder: doc.folder, section: section ?? null, sections: doc.sections.map((s) => ({ id: s.id, heading: s.heading })) };
}

export const sopEnabled = Boolean(load());

/** Router hook for server/app.mjs. */
export async function handleSop(req, res, { json, readBody }) {
  if (!req.url.startsWith('/api/sop')) return false;
  const url = new URL(req.url, 'http://x');
  try {
    if (req.method === 'GET' && url.pathname === '/api/sop/docs') {
      const docs = listDocs();
      return json(res, docs ? 200 : 503, docs ?? { error: 'The SOP index is missing.' }), true;
    }
    if (req.method === 'GET' && url.pathname === '/api/sop/section') {
      const doc = getSection(url.searchParams.get('doc'), url.searchParams.get('section'));
      return json(res, doc ? 200 : 404, doc ?? { error: 'No such document.' }), true;
    }
    if (req.method === 'POST' && url.pathname === '/api/sop/ask') {
      const body = JSON.parse((await readBody(req)) || '{}');
      const question = typeof body.question === 'string' ? body.question.trim() : '';
      if (!question) return json(res, 400, { error: 'Ask a question.' }), true;
      if (question.length > 1000) return json(res, 400, { error: 'Keep the question under 1000 characters.' }), true;
      return json(res, 200, await ask({ question, history: body.history })), true;
    }
    return json(res, 404, { error: 'Not found' }), true;
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError || /authentication method/i.test(err.message ?? '')) {
      return json(res, 401, { error: 'Anthropic credentials missing or invalid. Set ANTHROPIC_API_KEY (see .env.example) or run `ant auth login`, then restart `npm run api`.' }), true;
    }
    if (err instanceof Anthropic.RateLimitError) return json(res, 429, { error: 'Rate limited, try again in a minute.' }), true;
    if (err instanceof Anthropic.APIError) return json(res, err.status ?? 502, { error: err.message }), true;
    return json(res, err.status ?? 500, { error: err.message ?? 'Ask failed.' }), true;
  }
}
