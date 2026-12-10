/**
 * The Nirvana API router. `handle(req, res)` serves every route below; it is
 * started locally by server/summarize.mjs (npm run api) and on Vercel by
 * api/[...path].mjs as one serverless function.
 *
 *   POST /api/summarize  { url?: string, text?: string, source?: string }
 *   POST /api/rewrite    { caption, title?, platform?, format?, voice }   caption in a home's brand voice
 *   /api/media/*         Cloudinary media library, see server/media.mjs
 *   /api/publish/*       auto-posting (Threads, Instagram, Facebook), see server/scheduler.mjs
 *   /api/push/*          push notifications for due posts, see server/push.mjs
 *   /api/hospitable/*    live properties and reservations, see server/hospitable.mjs
 *   /api/klaviyo/*       email marketing numbers, read only, see server/klaviyo.mjs
 *   /api/meta/*          Instagram + Facebook Page stats, social inbox and replies, Meta Ads, see server/meta.mjs
 *   /api/chat/*          Claude daily digest of each chat channel, see server/chatdigest.mjs
 *   /api/sop/*           "Ask the SOPs": answers from the SOP library with citations, see server/sop.mjs
 *   GET  /api/health
 *
 * Takes one STR marketing article (a URL Claude fetches itself, or pasted
 * text) and returns a 30-second digest for Sean's Newsletter page.
 *
 * Run with:  ANTHROPIC_API_KEY=... npm run api   (or `ant auth login` first)
 * Vite proxies /api to this server in development (vite.config.js).
 */
import Anthropic from '@anthropic-ai/sdk';
import { handleMedia, mediaEnabled } from './media.mjs';
import { handlePublish, runOnce as publishDue, publishStatus } from './scheduler.mjs';
import { handlePush, notifyDue, pushStatus } from './push.mjs';
import { publisherStatus, autoPostOff } from './publishers.mjs';
import { handleHospitable, hospitableEnabled, hospitableStatus } from './hospitable.mjs';
import { handleKlaviyo, klaviyoEnabled, klaviyoStatus } from './klaviyo.mjs';
import { handleMeta, metaEnabled, metaStatus } from './meta.mjs';
import { handleGoogle, googleEnabled, searchConsoleEnabled, ga4Enabled, googleStatus } from './google.mjs';
import { handleChat, digestIfDue, digestStatus } from './chatdigest.mjs';
import { handleSop, sopEnabled } from './sop.mjs';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';

export const MODEL = 'claude-opus-5-5';
/** True on Vercel: no background loops, so due work runs when a page asks for status. */
export const SERVERLESS = Boolean(process.env.VERCEL);

const TOPICS = ['instagram', 'tiktok', 'pinterest', 'threads', 'facebook', 'seo', 'direct', 'email', 'ads', 'pricing', 'brand', 'ugc', 'other'];

const Digest = z.object({
  title: z.string().describe('The article title, cleaned up'),
  source: z.string().describe('Publication or site name, e.g. "Rental Scale-Up"'),
  topics: z.array(z.enum(TOPICS)).min(1).max(3),
  gist: z.string().describe('One sentence, max 25 words: the main idea'),
  points: z.array(z.string()).length(3).describe('Three bullets, max 18 words each, the only things worth remembering'),
  forNirvana: z.string().describe('One concrete action for Nirvana Stays, max 25 words'),
  readSeconds: z.number().int().min(15).max(45),
});

const SYSTEM = `You write 30-second digests of short-term-rental (STR) marketing articles for Sean, the marketing lead at Nirvana Stays.

Nirvana Stays runs two homes: Altitude 22 (A22), a 19-guest lodge in Bethel, Maine, and Samaya, a 12-guest home in Sedona, Arizona. Channels: Instagram, Facebook, TikTok, Pinterest, Threads, Google Ads, Meta Ads, Klaviyo email, and direct booking sites. Brand voice: warm, knowledgeable, concise, owner-operated; never "luxury", "party house" or "home away from home".

Rules:
- Sean reads the digest in 30 seconds. Keep every field short. Plain words, no hype, no filler.
- Only the main idea and the three things worth remembering. If the article has fewer than three real points, say so in the third bullet.
- "forNirvana" is one action Sean could take this week, specific to the homes or channels above. If nothing applies, say what to ignore and why.
- Do not invent numbers that are not in the article.`;

const Rewrite = z.object({
  caption: z.string().describe('The rewritten caption, ready to paste. Keep hashtags on their own last line if the original had any.'),
  changes: z.array(z.string()).max(4).describe('What changed and why, max 12 words each. Empty if nothing needed changing.'),
});

const REWRITE_SYSTEM = `You rewrite social captions for Nirvana Stays, an owner-operated short-term-rental company, in the voice of one of its homes.

Rules:
- Keep the facts and the point of the original. Do not invent amenities, numbers, dates or guest names.
- Follow the voice brief you are given: its rules, its "say" words where they fit, and never its banned words or close synonyms.
- Match the platform: Threads and Instagram captions are short; Pinterest is descriptive and searchable; TikTok is a one-line hook; Facebook can run two short paragraphs.
- Plain words, no hype, at most one exclamation mark, no emojis unless the original had them.
- Return only the caption and up to four short notes on what you changed.`;

const client = new Anthropic();

async function rewrite({ caption, title, platform, format, voice }) {
  const brief = [
    `Home: ${voice.name}. ${voice.descriptor}`,
    `Voice rules: ${voice.rules.join(' ')}`,
    `Say: ${voice.do.join(', ')}.`,
    `Never: ${voice.dont.join(', ')}.`,
    voice.hashtags?.length ? `House hashtags: ${voice.hashtags.join(' ')}` : '',
  ].filter(Boolean).join('\n');

  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    output_config: { effort: 'medium', format: zodOutputFormat(Rewrite) },
    system: [{ type: 'text', text: REWRITE_SYSTEM, cache_control: { type: 'ephemeral' } }],
    messages: [{
      role: 'user',
      content: `${brief}

Post: "${title ?? ''}" on ${platform ?? 'Instagram'}${format ? ` (${format})` : ''}.

Caption to rewrite:
${caption}`,
    }],
  });

  if (response.stop_reason === 'refusal') {
    throw Object.assign(new Error('The model declined to rewrite this caption.'), { status: 422 });
  }
  if (!response.parsed_output) {
    throw Object.assign(new Error('Could not parse the rewrite.'), { status: 502 });
  }
  return { ...response.parsed_output, model: response.model };
}

async function summarize({ url, text, source }) {
  const userContent = url
    ? `Fetch and digest this article: ${url}`
    : `Digest this article${source ? ` from ${source}` : ''}:\n\n${text}`;

  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    output_config: { effort: 'medium', format: zodOutputFormat(Digest) },
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    tools: url ? [{ type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 2 }] : [],
    messages: [{ role: 'user', content: userContent }],
  });

  if (response.stop_reason === 'refusal') {
    throw Object.assign(new Error('The model declined to summarize this article.'), { status: 422 });
  }
  if (!response.parsed_output) {
    throw Object.assign(new Error('Could not parse the digest.'), { status: 502 });
  }
  return { ...response.parsed_output, url: url ?? null, model: response.model };
}

function json(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, GET, DELETE, OPTIONS',
  });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  // Vercel's Node runtime may have parsed the body already; hand it back as text.
  if (req.body !== undefined && req.body !== null) return Promise.resolve(typeof req.body === 'string' ? req.body : JSON.stringify(req.body));
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 1_000_000) reject(new Error('Body too large')); });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

/** The whole API as one Node request handler: used by the local server and by the Vercel function. */
export async function handle(req, res) {
  if (req.method === 'OPTIONS') return json(res, 204, {});
  if (SERVERLESS && req.method === 'GET') {
    // No scheduler on Vercel: a status poll from an open PMS tab does the due work first.
    if (req.url.startsWith('/api/publish/status')) { await publishDue().catch(() => {}); await notifyDue().catch(() => {}); }
    if (req.url.startsWith('/api/chat/digest/status')) await digestIfDue().catch(() => {});
  }
  if (req.method === 'GET' && req.url === '/api/health') return json(res, 200, { ok: true, commit: (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7) || null, model: MODEL, media: mediaEnabled, publishers: publisherStatus(), hospitable: hospitableEnabled, klaviyo: klaviyoEnabled, meta: metaEnabled, google: { enabled: googleEnabled, searchConsole: searchConsoleEnabled, ga4: ga4Enabled }, sop: sopEnabled });
  if (req.method === 'GET' && req.url === '/api/agents') {
    // Every background worker's state in one call, for the office view.
    const safe = (fn) => { try { return fn(); } catch (err) { return { error: err.message }; } };
    return json(res, 200, {
      now: new Date().toISOString(),
      anthropic: Boolean((process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || '').trim()),
      model: MODEL,
      serverless: SERVERLESS,
      publisher: { ...safe(publishStatus), autoPostOff: autoPostOff() },
      push: safe(pushStatus),
      meta: safe(metaStatus),
      klaviyo: safe(klaviyoStatus),
      hospitable: safe(hospitableStatus),
      google: safe(googleStatus),
      digest: safe(digestStatus),
      sop: { enabled: sopEnabled },
      media: { enabled: mediaEnabled },
    });
  }
  if (await handleSop(req, res, { json, readBody })) return undefined;
  if (await handleMedia(req, res, { json, readBody })) return undefined;
  if (await handlePublish(req, res, { json, readBody })) return undefined;
  if (await handlePush(req, res, { json, readBody })) return undefined;
  if (await handleHospitable(req, res, { json, readBody })) return undefined;
  if (await handleKlaviyo(req, res, { json })) return undefined;
  if (await handleMeta(req, res, { json, readBody })) return undefined;
  if (await handleGoogle(req, res, { json, readBody })) return undefined;
  if (await handleChat(req, res, { json, readBody })) return undefined;
  if (req.method === 'POST' && req.url === '/api/summarize') {
    try {
      const body = JSON.parse((await readBody(req)) || '{}');
      if (!body.url && !body.text) return json(res, 400, { error: 'Send a url or text.' });
      if (body.url && !/^https?:\/\//i.test(body.url)) return json(res, 400, { error: 'URL must start with http:// or https://.' });
      const digest = await summarize(body);
      return json(res, 200, digest);
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError || /authentication method/i.test(err.message ?? '')) {
        return json(res, 401, { error: 'Anthropic credentials missing or invalid. Set ANTHROPIC_API_KEY (see .env.example) or run `ant auth login`, then restart `npm run api`.' });
      }
      if (err instanceof Anthropic.RateLimitError) return json(res, 429, { error: 'Rate limited, try again in a minute.' });
      if (err instanceof Anthropic.APIError) return json(res, err.status ?? 502, { error: err.message });
      return json(res, err.status ?? 500, { error: err.message ?? 'Summarize failed.' });
    }
  }
  if (req.method === 'POST' && req.url === '/api/rewrite') {
    try {
      const body = JSON.parse((await readBody(req)) || '{}');
      if (!body.caption || typeof body.caption !== 'string') return json(res, 400, { error: 'Send a caption.' });
      if (body.caption.length > 4000) return json(res, 400, { error: 'Caption is too long (4000 characters max).' });
      const voice = body.voice ?? {};
      const result = await rewrite({
        caption: body.caption,
        title: body.title,
        platform: body.platform,
        format: body.format,
        voice: {
          name: voice.name ?? 'Nirvana Stays',
          descriptor: voice.descriptor ?? '',
          rules: Array.isArray(voice.rules) ? voice.rules : [],
          do: Array.isArray(voice.do) ? voice.do : [],
          dont: Array.isArray(voice.dont) ? voice.dont : ['luxury', 'party house', 'home away from home'],
          hashtags: Array.isArray(voice.hashtags) ? voice.hashtags : [],
        },
      });
      return json(res, 200, result);
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError || /authentication method/i.test(err.message ?? '')) {
        return json(res, 401, { error: 'Anthropic credentials missing or invalid. Set ANTHROPIC_API_KEY (see .env.example) or run `ant auth login`, then restart `npm run api`.' });
      }
      if (err instanceof Anthropic.RateLimitError) return json(res, 429, { error: 'Rate limited, try again in a minute.' });
      if (err instanceof Anthropic.APIError) return json(res, err.status ?? 502, { error: err.message });
      return json(res, err.status ?? 500, { error: err.message ?? 'Rewrite failed.' });
    }
  }
  return json(res, 404, { error: 'Not found' });
}
