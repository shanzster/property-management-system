/**
 * Klaviyo, read only: the numbers behind the Email marketing page.
 *
 *   GET /api/klaviyo/status     { enabled, fetchedAt, error, account }
 *   GET /api/klaviyo/snapshot   { fetchedAt, account, totals30, campaigns, flows, lists, segments, listSize }
 *   GET /api/klaviyo/preview?message=<campaign-message id>   { subject, preview, from, html, text, templateName }
 *
 * Uses the private key in KLAVIYO_API_KEY (server side only, read scopes).
 * One refresh = 4 list calls, 2 reporting calls, 2 metric aggregates and one
 * profile-count call per list and segment (that endpoint allows 15 a minute,
 * so they run one second apart). Cached for 15 minutes; a failed refresh keeps
 * serving the last good snapshot. Nothing here writes to Klaviyo.
 */

const BASE = 'https://a.klaviyo.com/api';
const REVISION = '2025-07-15';
const TTL_MS = 15 * 60 * 1000;
const DAY = 86400000;

const key = () => (process.env.KLAVIYO_API_KEY || '').trim();
export const klaviyoEnabled = Boolean(key());

/* ---------- HTTP ---------- */

const headers = () => ({ Authorization: `Klaviyo-API-Key ${key()}`, revision: REVISION, accept: 'application/json', 'content-type': 'application/json' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(method, path, body) {
  const r = await fetch(`${BASE}${path}`, { method, headers: headers(), body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30000) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const detail = data.errors?.[0]?.detail;
    const msg = r.status === 401 ? 'Klaviyo rejected the key (KLAVIYO_API_KEY). Create a new private key under Settings > API keys.'
      : r.status === 403 ? `Klaviyo key is missing a read scope: ${detail ?? path}`
        : r.status === 429 ? 'Klaviyo rate limit hit, showing the last snapshot.'
          : detail ?? `Klaviyo ${path} failed (${r.status}).`;
    throw Object.assign(new Error(msg), { status: r.status });
  }
  return data;
}
const get = (path) => call('GET', path);
const post = (path, body) => call('POST', path, body);

/* ---------- Normalising ---------- */

const CAMPAIGN_STATUS = {
  sent: 'sent', sending: 'sending', scheduled: 'scheduled', queued: 'scheduled', 'queued without recipients': 'scheduled',
  draft: 'draft', cancelled: 'cancelled', canceled: 'cancelled',
};
const campaignStatus = (s = '') => CAMPAIGN_STATUS[s.toLowerCase()] ?? s.toLowerCase();

const sum = (xs, f) => xs.reduce((s, x) => s + (f(x) ?? 0), 0);
const rate = (num, den) => (den ? num / den : null);
/** Delivered-weighted mean of a per-message rate. */
const weighted = (rows, field) => {
  const den = sum(rows, (r) => (r[field] == null ? 0 : r.delivered));
  return den ? sum(rows, (r) => (r[field] == null ? 0 : r[field] * r.delivered)) / den : null;
};

function stats(s = {}) {
  return {
    recipients: s.recipients ?? 0,
    delivered: s.delivered ?? 0,
    opens: s.opens_unique ?? 0,
    clicks: s.clicks_unique ?? 0,
    openRate: s.open_rate ?? null,
    clickRate: s.click_rate ?? null,
    unsubRate: s.unsubscribe_rate ?? null,
    bounceRate: s.bounce_rate ?? null,
    spamRate: s.spam_complaint_rate ?? null,
  };
}

/** Sum a set of message rows into one row with recomputed rates. */
function rollup(rows) {
  const recipients = sum(rows, (r) => r.recipients);
  const delivered = sum(rows, (r) => r.delivered);
  const opens = sum(rows, (r) => r.opens);
  const clicks = sum(rows, (r) => r.clicks);
  return {
    recipients, delivered, opens, clicks,
    openRate: rate(opens, delivered),
    clickRate: rate(clicks, delivered),
    unsubRate: weighted(rows, 'unsubRate'),
    bounceRate: weighted(rows, 'bounceRate'),
    spamRate: weighted(rows, 'spamRate'),
  };
}

const REPORT_STATS = ['recipients', 'delivered', 'opens_unique', 'clicks_unique', 'open_rate', 'click_rate', 'unsubscribe_rate', 'bounce_rate', 'spam_complaint_rate'];

/* ---------- Build ---------- */

async function metricAggregate(metricId, since, until) {
  const res = await post('/metric-aggregates', {
    data: { type: 'metric-aggregate', attributes: { metric_id: metricId, measurements: ['count'], interval: 'day', filter: [`greater-or-equal(datetime,${since})`, `less-than(datetime,${until})`], timezone: 'UTC' } },
  });
  const counts = res.data?.attributes?.data?.[0]?.measurements?.count ?? [];
  return { total: counts.reduce((s, n) => s + (n ?? 0), 0), days: counts };
}

async function build() {
  const now = new Date();
  const since30 = new Date(now.getTime() - 30 * DAY);
  const isoSec = (d) => d.toISOString().slice(0, 19);

  // Account, lists, segments, metrics, flows, campaigns.
  const [account, listsRes, segsRes, metricsRes, flowsRes, campsRes] = await Promise.all([
    get('/accounts'),
    get('/lists?fields[list]=name,created'),
    get('/segments?fields[segment]=name,is_active,is_starred'),
    get('/metrics?fields[metric]=name,integration'),
    get('/flows?fields[flow]=name,status,trigger_type,created,updated'),
    get("/campaigns?filter=equals(messages.channel,'email')&fields[campaign]=name,status,send_time,created_at,audiences&include=campaign-messages&fields[campaign-message]=definition.label,definition.content.subject,definition.content.preview_text,definition.content.from_label,definition.content.from_email&sort=-created_at"),
  ]);

  const acc = account.data?.[0]?.attributes ?? {};
  const metrics = Object.fromEntries((metricsRes.data ?? []).map((m) => [m.attributes.name, m.id]));
  // Reports need a conversion metric id even when we do not read conversions.
  const conversionMetric = metrics['Placed Order'] ?? metrics['Subscribed to List'] ?? metricsRes.data?.[0]?.id;

  // Reports: campaigns over 90 days (so older rows still have numbers), flows over 30.
  const campaignReport = await post('/campaign-values-reports', {
    data: { type: 'campaign-values-report', attributes: { timeframe: { key: 'last_90_days' }, statistics: REPORT_STATS, conversion_metric_id: conversionMetric } },
  });
  await sleep(1100);
  const flowReport = await post('/flow-values-reports', {
    data: { type: 'flow-values-report', attributes: { timeframe: { key: 'last_30_days' }, statistics: REPORT_STATS, conversion_metric_id: conversionMetric } },
  });

  const campaignStats = Object.fromEntries((campaignReport.data?.attributes?.results ?? []).map((r) => [r.groupings.campaign_id, stats(r.statistics)]));
  const flowRows = {};
  (flowReport.data?.attributes?.results ?? []).forEach((r) => {
    (flowRows[r.groupings.flow_id] ??= []).push(stats(r.statistics));
  });

  // Subscribers in and out over 30 days.
  const [subscribed, unsubscribed] = await Promise.all([
    metrics['Subscribed to List'] ? metricAggregate(metrics['Subscribed to List'], isoSec(since30), isoSec(now)) : { total: null, days: [] },
    metrics['Unsubscribed from Email Marketing'] ? metricAggregate(metrics['Unsubscribed from Email Marketing'], isoSec(since30), isoSec(now)) : { total: null, days: [] },
  ]);

  // Profile counts: 15 a minute, so one at a time.
  const lists = [];
  for (const l of listsRes.data ?? []) {
    const r = await get(`/lists/${l.id}?additional-fields[list]=profile_count&fields[list]=name,profile_count`).catch(() => null);
    lists.push({ id: l.id, name: l.attributes.name, count: r?.data?.attributes?.profile_count ?? null, sms: /text|sms/i.test(l.attributes.name) });
    await sleep(1100);
  }
  const segments = [];
  for (const s of segsRes.data ?? []) {
    const r = await get(`/segments/${s.id}?additional-fields[segment]=profile_count&fields[segment]=name,profile_count`).catch(() => null);
    segments.push({ id: s.id, name: s.attributes.name, count: r?.data?.attributes?.profile_count ?? null, active: Boolean(s.attributes.is_active), starred: Boolean(s.attributes.is_starred) });
    await sleep(1100);
  }
  const audienceName = Object.fromEntries([...lists, ...segments].map((a) => [a.id, a.name]));

  const messages = Object.fromEntries((campsRes.included ?? []).filter((i) => i.type === 'campaign-message').map((m) => [m.id, m.attributes?.definition ?? {}]));
  const campaigns = (campsRes.data ?? []).map((c) => {
    const msgId = c.relationships?.['campaign-messages']?.data?.[0]?.id;
    const def = msgId ? messages[msgId] : {};
    const st = campaignStats[c.id];
    return {
      id: c.id,
      messageId: msgId ?? null,
      name: c.attributes.name,
      subject: def.content?.subject ?? c.attributes.name,
      preview: def.content?.preview_text ?? '',
      from: def.content?.from_label ? `${def.content.from_label}${def.content.from_email ? ` <${def.content.from_email}>` : ''}` : def.content?.from_email ?? null,
      status: campaignStatus(c.attributes.status),
      sendTime: c.attributes.send_time ?? null,
      createdAt: c.attributes.created_at ?? null,
      audience: (c.attributes.audiences?.included ?? []).map((id) => audienceName[id] ?? id).join(', ') || null,
      ...(st ?? { recipients: null, delivered: null, opens: null, clicks: null, openRate: null, clickRate: null, unsubRate: null, bounceRate: null, spamRate: null }),
    };
  });

  const flows = (flowsRes.data ?? []).map((f) => ({
    id: f.id,
    name: f.attributes.name,
    status: f.attributes.status, // live | manual | draft
    trigger: f.attributes.trigger_type ?? null,
    created: f.attributes.created ?? null,
    updated: f.attributes.updated ?? null,
    messages: (flowRows[f.id] ?? []).length,
    ...rollup(flowRows[f.id] ?? []),
  }));

  // 30-day totals across campaigns sent in the window plus every flow send.
  const since30Iso = since30.toISOString();
  const recent = campaigns.filter((c) => c.status === 'sent' && c.sendTime && c.sendTime >= since30Iso && c.delivered != null);
  const allRows = [...recent, ...Object.values(flowRows).flat()];
  const totals30 = {
    ...rollup(allRows),
    campaignsSent: recent.length,
    newSubscribers: subscribed.total,
    unsubscribes: unsubscribed.total,
    subscribersByDay: subscribed.days,
  };

  const emailLists = lists.filter((l) => !l.sms && l.count != null);
  const listSize = emailLists.length ? Math.max(...emailLists.map((l) => l.count)) : null;

  return {
    fetchedAt: now.toISOString(),
    account: { name: acc.contact_information?.organization_name ?? null, sender: acc.contact_information?.default_sender_name ?? null, timezone: acc.timezone ?? null },
    listSize,
    totals30,
    campaigns,
    flows,
    lists,
    segments,
  };
}

/* ---------- Cache + routes ---------- */

let cache = { at: 0, data: null, error: null, inflight: null };

export async function snapshot({ force = false } = {}) {
  if (!klaviyoEnabled) throw Object.assign(new Error('KLAVIYO_API_KEY is empty.'), { status: 503 });
  const fresh = cache.data && Date.now() - cache.at < TTL_MS;
  if (fresh && !force) return cache.data;
  if (!cache.inflight) {
    cache.inflight = build()
      .then((data) => { cache = { at: Date.now(), data, error: null, inflight: null }; return data; })
      .catch((err) => {
        cache.inflight = null;
        cache.error = err.message;
        if (cache.data) return cache.data;
        throw err;
      });
  }
  return cache.inflight;
}

/* ---------- one campaign's rendered email, for the preview drawer ---------- */

const previews = new Map(); // messageId -> { at, data }
const PREVIEW_TTL_MS = 30 * 60 * 1000;

/** The template HTML behind a campaign message: { subject, preview, from, html, text, templateName }. */
export async function campaignPreview(messageId) {
  if (!/^[A-Za-z0-9]+$/.test(messageId)) throw Object.assign(new Error('Bad message id.'), { status: 400 });
  const hit = previews.get(messageId);
  if (hit && Date.now() - hit.at < PREVIEW_TTL_MS) return hit.data;
  const r = await get(`/campaign-messages/${messageId}?include=template&fields[campaign-message]=definition.content&fields[template]=name,html,text`);
  const content = r.data?.attributes?.definition?.content ?? {};
  const tpl = (r.included ?? []).find((i) => i.type === 'template')?.attributes ?? {};
  const data = {
    subject: content.subject ?? '',
    preview: content.preview_text ?? '',
    from: content.from_label ? `${content.from_label}${content.from_email ? ` <${content.from_email}>` : ''}` : content.from_email ?? null,
    html: tpl.html ?? null,
    text: tpl.text ?? null,
    templateName: tpl.name ?? null,
  };
  previews.set(messageId, { at: Date.now(), data });
  return data;
}

export function klaviyoStatus() {
  return { enabled: klaviyoEnabled, fetchedAt: cache.data?.fetchedAt ?? null, error: cache.error, account: cache.data?.account?.name ?? null };
}

export async function handleKlaviyo(req, res, { json }) {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith('/api/klaviyo')) return false;
  if (req.method !== 'GET') { json(res, 405, { error: 'GET only' }); return true; }

  if (url.pathname === '/api/klaviyo/status') {
    json(res, 200, klaviyoStatus());
    return true;
  }
  if (url.pathname === '/api/klaviyo/preview') {
    if (!klaviyoEnabled) { json(res, 503, { error: 'Klaviyo is not connected.', enabled: false }); return true; }
    try {
      json(res, 200, await campaignPreview(url.searchParams.get('message') ?? ''));
    } catch (err) {
      json(res, err.status && err.status < 500 ? err.status : 502, { error: err.message });
    }
    return true;
  }
  if (url.pathname === '/api/klaviyo/snapshot') {
    if (!klaviyoEnabled) { json(res, 503, { error: 'Klaviyo is not connected. Put a private API key in .env as KLAVIYO_API_KEY and restart npm run api.', enabled: false }); return true; }
    try {
      const data = await snapshot({ force: url.searchParams.get('force') === '1' });
      json(res, 200, { ...data, stale: cache.error ? cache.error : null });
    } catch (err) {
      json(res, err.status === 401 || err.status === 403 ? err.status : 502, { error: err.message, enabled: true });
    }
    return true;
  }
  json(res, 404, { error: 'Not found' });
  return true;
}
