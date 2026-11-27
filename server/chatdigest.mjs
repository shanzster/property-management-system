/**
 * Daily chat digest: Claude reads each channel's messages for the day and
 * writes a short summary back into the channel as a "summary" message.
 *
 *   POST /api/chat/summarize  { channel?: string, date?: 'YYYY-MM-DD', force?: boolean }
 *        -> { results: [{ channel, date, written, skipped?, summary? , error? }] }
 *   GET  /api/chat/digest/status
 *
 * Runs on its own once a day at CHAT_DIGEST_HOUR (default 17) in CHAT_DIGEST_TZ
 * (default America/New_York), for every channel that had messages that day.
 * A channel that already has a summary for the day is skipped unless forced.
 * Firestore is reached with the web SDK and the VITE_FIREBASE_* config, like
 * the scheduler. Without Firebase the route still returns the summary and the
 * browser stores it locally.
 */
import Anthropic from '@anthropic-ai/sdk';
import { getApps, initializeApp } from 'firebase/app';
import { collection, doc, getDocs, getFirestore, orderBy, query, setDoc, setLogLevel, where } from 'firebase/firestore';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';

const MODEL = 'claude-opus-5-5';
const COL = 'chatMessages';
const CHANNELS = ['marketing', 'operations', 'general', 'announcements'];
const HOUR = Number(process.env.CHAT_DIGEST_HOUR ?? 17);
const TZ = process.env.CHAT_DIGEST_TZ || 'America/New_York';
const CHECK_MS = 60000;

const fb = process.env.VITE_FIREBASE_PROJECT_ID
  ? { apiKey: process.env.VITE_FIREBASE_API_KEY, projectId: process.env.VITE_FIREBASE_PROJECT_ID, appId: process.env.VITE_FIREBASE_APP_ID }
  : null;
setLogLevel('silent');
const db = fb ? getFirestore(getApps().find((a) => a.name === 'chatdigest') ?? initializeApp(fb, 'chatdigest')) : null;

const client = new Anthropic();
const state = { lastRun: null, lastError: null, running: false, written: 0 };

/* ---------- Time ---------- */

/** Wall-clock parts of `now` in TZ. */
function wall(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(now).filter((p) => p.type !== 'literal').map((p) => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour), minute: Number(parts.minute) };
}

/** Milliseconds TZ is ahead of UTC at `instant` (negative for the Americas). Independent of the machine's own zone. */
function tzOffsetMs(instant) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(instant).filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - instant.getTime();
}

/** UTC instants for the start and end of a local calendar day in TZ. */
function dayBounds(date) {
  const [y, m, d] = date.split('-').map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, 12));
  const start = new Date(Date.UTC(y, m - 1, d) - tzOffsetMs(guess));
  return { start: start.toISOString(), end: new Date(start.getTime() + 86400000).toISOString() };
}

/* ---------- Claude ---------- */

const Digest = z.object({
  headline: z.string().describe('One sentence, max 20 words: what the day in this channel was about'),
  points: z.array(z.string()).min(1).max(5).describe('The things worth remembering, max 18 words each, newest context last'),
  decisions: z.array(z.string()).max(4).describe('Decisions made or approvals given, with who. Empty if none.'),
  open: z.array(z.string()).max(4).describe('Questions or tasks still waiting on someone, with who. Empty if none.'),
});

const SYSTEM = `You summarise one day of a team chat channel for Nirvana Stays, an owner-operated short-term-rental company with two homes: Altitude 22 (A22) in Bethel, Maine and Samaya in Sedona, Arizona. The team: Sean (marketing), Kimberly / Kim (operations), Yash and Khush (CEOs). Lines marked [system] are automatic notices from the PMS (approvals, publishes).

Rules:
- Plain words, no hype. Someone who was away reads this in 20 seconds.
- Name people. "Yash approved the Instagram post" beats "a post was approved".
- Keep only what matters tomorrow: decisions, approvals, problems, asks. Skip greetings and chit-chat.
- Never invent anything that is not in the messages.`;

async function summarise(channel, date, lines) {
  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 2000,
    output_config: { effort: 'low', format: zodOutputFormat(Digest) },
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: `Channel #${channel}, ${date}. ${lines.length} messages:\n\n${lines.join('\n')}` }],
  });
  if (response.stop_reason === 'refusal') throw Object.assign(new Error('The model declined to summarise this channel.'), { status: 422 });
  if (!response.parsed_output) throw Object.assign(new Error('Could not parse the summary.'), { status: 502 });
  return response.parsed_output;
}

function asText(s) {
  const out = [s.headline];
  s.points.forEach((p) => out.push(`• ${p}`));
  if (s.decisions.length) out.push('Decided: ' + s.decisions.join(' · '));
  if (s.open.length) out.push('Still open: ' + s.open.join(' · '));
  return out.join('\n');
}

/* ---------- Firestore ---------- */

async function messagesOn(date) {
  if (!db) return [];
  const { start, end } = dayBounds(date);
  const snap = await getDocs(query(collection(db, COL), where('at', '>=', start), where('at', '<', end), orderBy('at', 'asc')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

const fmtTime = (iso) => new Date(iso).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });

/** Summarise one channel for one day. Writes the summary message when Firestore is on. */
export async function digestChannel(channel, date, { force = false, messages = null } = {}) {
  const all = messages ?? await messagesOn(date);
  const mine = all.filter((m) => m.channel === channel);
  const existing = mine.find((m) => m.kind === 'summary');
  if (existing && !force) return { channel, date, written: false, skipped: 'already summarised' };
  const human = mine.filter((m) => m.kind !== 'summary');
  if (human.length === 0) return { channel, date, written: false, skipped: 'no messages' };

  const lines = human.map((m) => `${fmtTime(m.at)} ${m.kind === 'message' ? `${m.author} (${m.role})` : '[system]'}: ${String(m.text ?? '').replace(/\s+/g, ' ').slice(0, 600)}`);
  const summary = await summarise(channel, date, lines);
  const id = existing?.id ?? `sum-${channel}-${date}`;
  const record = {
    id,
    channel,
    text: asText(summary),
    authorId: 'claude',
    author: 'Claude',
    role: 'system',
    at: new Date().toISOString(),
    kind: 'summary',
    meta: { date, channel, messages: human.length, summary },
  };
  let written = false;
  if (db) {
    await setDoc(doc(db, COL, id), record);
    written = true;
    state.written += 1;
  }
  return { channel, date, written, summary, record };
}

export async function digestAll(date, { force = false, channels = CHANNELS } = {}) {
  const all = await messagesOn(date);
  const results = [];
  for (const ch of channels) {
    try {
      results.push(await digestChannel(ch, date, { force, messages: all }));
    } catch (err) {
      results.push({ channel: ch, date, written: false, error: err.message });
    }
  }
  return results;
}

/* ---------- Daily run ---------- */

let lastRunDate = null;

/** Run today's digest if it is past the hour and not done yet. Safe to call often. */
export async function digestIfDue() { return tick(); }

async function tick() {
  if (!db || state.running) return;
  const w = wall();
  if (w.hour < HOUR || lastRunDate === w.date) return;
  state.running = true;
  try {
    const results = await digestAll(w.date);
    lastRunDate = w.date;
    state.lastRun = new Date().toISOString();
    state.lastError = results.find((r) => r.error)?.error ?? null;
    const done = results.filter((r) => r.written).map((r) => r.channel);
    console.log(`[digest] ${w.date}: ${done.length ? `summarised #${done.join(', #')}` : 'nothing to summarise'}${state.lastError ? ` · error: ${state.lastError}` : ''}`);
  } catch (err) {
    state.lastError = err.message;
    console.warn(`[digest] ${err.message}`);
  } finally {
    state.running = false;
  }
}

export function startDigest() {
  if (!db) {
    console.log('[digest] Firebase not configured; only on-demand summaries from the chat page.');
    return;
  }
  console.log(`[digest] daily chat summaries at ${HOUR}:00 ${TZ}`);
  setInterval(tick, CHECK_MS).unref();
  tick();
}

export function digestStatus() {
  return { enabled: true, firestore: Boolean(db), hour: HOUR, tz: TZ, ...state };
}

/* ---------- Routes ---------- */

export async function handleChat(req, res, { json, readBody }) {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith('/api/chat')) return false;

  if (req.method === 'GET' && url.pathname === '/api/chat/digest/status') {
    json(res, 200, digestStatus());
    return true;
  }
  if (req.method === 'POST' && url.pathname === '/api/chat/summarize') {
    try {
      const body = JSON.parse((await readBody(req)) || '{}');
      const date = /^\d{4}-\d{2}-\d{2}$/.test(body.date ?? '') ? body.date : wall().date;
      const channels = body.channel ? [body.channel] : CHANNELS;
      if (channels.some((c) => !CHANNELS.includes(c))) return json(res, 400, { error: `Unknown channel. Use ${CHANNELS.join(', ')}.` }), true;
      // The browser may send the day's messages itself when Firestore is off.
      const provided = Array.isArray(body.messages) ? body.messages : null;
      const results = [];
      for (const ch of channels) {
        try {
          results.push(await digestChannel(ch, date, { force: Boolean(body.force), messages: provided ?? undefined }));
        } catch (err) {
          if (err instanceof Anthropic.AuthenticationError || /authentication method/i.test(err.message ?? '')) {
            return json(res, 401, { error: 'Anthropic credentials missing or invalid. Set ANTHROPIC_API_KEY (see .env.example) or run `ant auth login`, then restart `npm run api`.' }), true;
          }
          results.push({ channel: ch, date, written: false, error: err.message });
        }
      }
      json(res, 200, { date, results });
    } catch (err) {
      json(res, err.status ?? 500, { error: err.message ?? 'Summarise failed.' });
    }
    return true;
  }
  json(res, 404, { error: 'Not found' });
  return true;
}
