/**
 * Google Search Console + Google Analytics 4, read only: the real numbers
 * behind the Website page.
 *
 *   GET /api/site/status     { enabled, searchConsole, ga4, fetchedAt, error }
 *   GET /api/site/snapshot   { fetchedAt, searchConsole: {...}|null, ga4: {...}|null, stale }
 *
 * Auth is a service account (GOOGLE_SERVICE_ACCOUNT_JSON, the key file on one
 * line; see docs/setup-webflow-search-console.md Part B). The JWT is signed
 * here with Node's crypto, so no Google SDK is needed. GSC_SITE_URL names the
 * Search Console property (sc-domain:nirvanastays.com or https://www…/),
 * GA4_PROPERTY_ID the Analytics property. Either source can be missing; the
 * snapshot carries null for it and the page keeps its sample panel for that
 * part only. Cached for an hour: Search Console data lags two to three days.
 */
import { createSign } from 'node:crypto';

const TTL_MS = 60 * 60 * 1000;
const DAY = 86400000;
const GSC_LAG_DAYS = 3;

const env = (k) => (process.env[k] || '').trim();

function credentials() {
  const raw = env('GOOGLE_SERVICE_ACCOUNT_JSON');
  if (!raw) return null;
  try {
    const j = JSON.parse(raw);
    if (!j.client_email || !j.private_key) return null;
    return { email: j.client_email, key: j.private_key.replace(/\\n/g, '\n'), tokenUri: j.token_uri || 'https://oauth2.googleapis.com/token' };
  } catch {
    return null;
  }
}

export const searchConsoleEnabled = Boolean(credentials() && env('GSC_SITE_URL'));
export const ga4Enabled = Boolean(credentials() && env('GA4_PROPERTY_ID'));
export const googleEnabled = searchConsoleEnabled || ga4Enabled;

/* ---------- auth: service-account JWT → access token ---------- */

const SCOPES = ['https://www.googleapis.com/auth/webmasters.readonly', 'https://www.googleapis.com/auth/analytics.readonly'];
let tokenCache = { token: null, exp: 0 };

const b64url = (s) => Buffer.from(s).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

/** Build and sign the JWT assertion. Exported for the self-test; the token exchange stays private. */
export function signAssertion(cred, now = Math.floor(Date.now() / 1000)) {
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({ iss: cred.email, scope: SCOPES.join(' '), aud: cred.tokenUri, iat: now, exp: now + 3600 }));
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${claims}`);
  const sig = signer.sign(cred.key, 'base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${header}.${claims}.${sig}`;
}

async function accessToken() {
  if (tokenCache.token && Date.now() < tokenCache.exp - 60000) return tokenCache.token;
  const cred = credentials();
  if (!cred) throw Object.assign(new Error('GOOGLE_SERVICE_ACCOUNT_JSON is missing or not valid JSON.'), { status: 503 });
  const body = new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: signAssertion(cred) });
  const r = await fetch(cred.tokenUri, { method: 'POST', body, signal: AbortSignal.timeout(20000) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.access_token) {
    const msg = data.error === 'invalid_grant' ? 'Google rejected the service account key (invalid_grant). The key was deleted in Cloud, or this machine\'s clock is off by more than five minutes.' : `Google token request failed (${r.status}): ${data.error_description ?? data.error ?? 'unknown'}`;
    throw Object.assign(new Error(msg), { status: 502 });
  }
  tokenCache = { token: data.access_token, exp: Date.now() + (data.expires_in ?? 3600) * 1000 };
  return data.access_token;
}

async function gfetch(url, body) {
  const token = await accessToken();
  const r = await fetch(url, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30000) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const m = data.error?.message ?? `Google ${url} failed (${r.status}).`;
    const msg = /sufficient permission/i.test(m) ? `Search Console: the service account is not a user on the property, or GSC_SITE_URL names the wrong property type (${env('GSC_SITE_URL')}). Setup doc Part B4.`
      : /has not been used|is disabled/i.test(m) ? `${m.split('.')[0]}. Enable the API in Cloud (setup doc Part B2).`
        : m;
    throw Object.assign(new Error(msg), { status: r.status });
  }
  return data;
}

/* ---------- Search Console ---------- */

const iso = (d) => d.toISOString().slice(0, 10);

async function gscQuery(site, body) {
  return gfetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`, body);
}

async function buildSearchConsole(now) {
  const site = env('GSC_SITE_URL');
  const end = new Date(now.getTime() - GSC_LAG_DAYS * DAY);
  const start = new Date(end.getTime() - 27 * DAY);
  const prevEnd = new Date(start.getTime() - DAY);
  const prevStart = new Date(prevEnd.getTime() - 27 * DAY);
  const range = { startDate: iso(start), endDate: iso(end) };
  const prevRange = { startDate: iso(prevStart), endDate: iso(prevEnd) };

  const [totals, prevTotals, byDate, queries, prevQueries, pages, devices, countries] = await Promise.all([
    gscQuery(site, { ...range, dataState: 'final' }),
    gscQuery(site, { ...prevRange, dataState: 'final' }),
    gscQuery(site, { ...range, dimensions: ['date'], rowLimit: 60 }),
    gscQuery(site, { ...range, dimensions: ['query'], rowLimit: 50 }),
    gscQuery(site, { ...prevRange, dimensions: ['query'], rowLimit: 200 }),
    gscQuery(site, { ...range, dimensions: ['page'], rowLimit: 25 }),
    gscQuery(site, { ...range, dimensions: ['device'] }),
    gscQuery(site, { ...range, dimensions: ['country'], rowLimit: 10 }),
  ]);

  const row = (r) => ({ clicks: r?.clicks ?? 0, impressions: r?.impressions ?? 0, ctr: r?.ctr ?? 0, position: r?.position ?? null });
  const t = row(totals.rows?.[0]);
  const p = row(prevTotals.rows?.[0]);
  const prevPos = Object.fromEntries((prevQueries.rows ?? []).map((r) => [r.keys[0], r.position]));
  return {
    site,
    range: { ...range, label: `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`, lagDays: GSC_LAG_DAYS },
    totals: t,
    previous: p,
    byDate: (byDate.rows ?? []).map((r) => ({ date: r.keys[0], clicks: r.clicks, impressions: r.impressions })).sort((a, b) => a.date.localeCompare(b.date)),
    queries: (queries.rows ?? []).map((r) => ({ q: r.keys[0], clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, pos: Math.round(r.position * 10) / 10, prevPos: prevPos[r.keys[0]] != null ? Math.round(prevPos[r.keys[0]] * 10) / 10 : null })),
    pages: (pages.rows ?? []).map((r) => ({ url: r.keys[0], path: r.keys[0].replace(/^https?:\/\/[^/]+/, '') || '/', clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, pos: Math.round(r.position * 10) / 10 })),
    devices: (devices.rows ?? []).map((r) => ({ key: r.keys[0].toLowerCase(), clicks: r.clicks, impressions: r.impressions })),
    countries: (countries.rows ?? []).map((r) => ({ key: r.keys[0].toUpperCase(), clicks: r.clicks, impressions: r.impressions })),
  };
}

/* ---------- GA4 ---------- */

async function ga4Report(property, body) {
  return gfetch(`https://analyticsdata.googleapis.com/v1beta/properties/${property}/runReport`, body);
}

async function buildGa4(now) {
  const property = env('GA4_PROPERTY_ID').replace(/^properties\//, '');
  const end = new Date(now.getTime() - DAY);
  const start = new Date(end.getTime() - 29 * DAY);
  const prevEnd = new Date(start.getTime() - DAY);
  const prevStart = new Date(prevEnd.getTime() - 29 * DAY);
  const ranges = [{ startDate: iso(start), endDate: iso(end) }, { startDate: iso(prevStart), endDate: iso(prevEnd) }];
  const metrics = ['activeUsers', 'sessions', 'screenPageViews', 'keyEvents', 'engagementRate'].map((name) => ({ name }));

  const [totals, byDate, channels, pagesRes, sources] = await Promise.all([
    ga4Report(property, { dateRanges: ranges, metrics }),
    ga4Report(property, { dateRanges: [ranges[0]], dimensions: [{ name: 'date' }], metrics: [{ name: 'activeUsers' }, { name: 'sessions' }], orderBys: [{ dimension: { dimensionName: 'date' } }] }),
    ga4Report(property, { dateRanges: [ranges[0]], dimensions: [{ name: 'sessionDefaultChannelGroup' }], metrics: [{ name: 'sessions' }], orderBys: [{ metric: { metricName: 'sessions' }, desc: true }], limit: 8 }),
    ga4Report(property, { dateRanges: [ranges[0]], dimensions: [{ name: 'pagePath' }], metrics: [{ name: 'screenPageViews' }, { name: 'activeUsers' }], orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }], limit: 25 }),
    ga4Report(property, { dateRanges: [ranges[0]], dimensions: [{ name: 'sessionSource' }], metrics: [{ name: 'sessions' }], orderBys: [{ metric: { metricName: 'sessions' }, desc: true }], limit: 10 }),
  ]);

  const val = (r, i) => Number(r?.metricValues?.[i]?.value ?? 0);
  const rowsFor = (res, rangeIdx) => (res.rows ?? []).filter((r) => !r.dimensionValues?.length || rangeIdx == null || r.dimensionValues.some((d) => d.value === `date_range_${rangeIdx}`));
  const cur = (totals.rows ?? []).find((r) => r.dimensionValues?.[0]?.value === 'date_range_0') ?? totals.rows?.[0];
  const prev = (totals.rows ?? []).find((r) => r.dimensionValues?.[0]?.value === 'date_range_1');
  const pick = (r) => ({ users: val(r, 0), sessions: val(r, 1), pageViews: val(r, 2), keyEvents: val(r, 3), engagementRate: Number(r?.metricValues?.[4]?.value ?? 0) });
  const sessionsTotal = rowsFor(channels).reduce((s, r) => s + val(r, 0), 0);
  return {
    property,
    range: { startDate: iso(start), endDate: iso(end) },
    totals: pick(cur),
    previous: prev ? pick(prev) : null,
    byDate: rowsFor(byDate).map((r) => { const d = r.dimensionValues[0].value; return { date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, users: val(r, 0), sessions: val(r, 1) }; }),
    channels: rowsFor(channels).map((r) => ({ name: r.dimensionValues[0].value, sessions: val(r, 0), share: sessionsTotal ? val(r, 0) / sessionsTotal : 0 })),
    sources: rowsFor(sources).map((r) => ({ name: r.dimensionValues[0].value, sessions: val(r, 0) })),
    pages: rowsFor(pagesRes).map((r) => ({ path: r.dimensionValues[0].value, views: val(r, 0), users: val(r, 1) })),
  };
}

/* ---------- cache + routes ---------- */

let cache = { at: 0, data: null, error: null, inflight: null };
let partErrors = {};

async function build() {
  const now = new Date();
  partErrors = {};
  const [searchConsole, ga4] = await Promise.all([
    searchConsoleEnabled ? buildSearchConsole(now).catch((err) => { partErrors.searchConsole = err.message; return null; }) : null,
    ga4Enabled ? buildGa4(now).catch((err) => { partErrors.ga4 = err.message; return null; }) : null,
  ]);
  if (!searchConsole && !ga4) throw Object.assign(new Error(Object.values(partErrors).join(' · ') || 'Nothing configured.'), { status: 502 });
  return { fetchedAt: now.toISOString(), searchConsole, ga4, errors: partErrors, enabled: { searchConsole: searchConsoleEnabled, ga4: ga4Enabled } };
}

export async function snapshot({ force = false } = {}) {
  if (!googleEnabled) throw Object.assign(new Error('Google is not configured.'), { status: 503 });
  const fresh = cache.data && Date.now() - cache.at < TTL_MS;
  if (fresh && !force) return cache.data;
  if (!cache.inflight) {
    cache.inflight = build()
      .then((data) => { cache = { at: Date.now(), data, error: null, inflight: null }; return data; })
      .catch((err) => { cache.inflight = null; cache.error = err.message; if (cache.data) return cache.data; throw err; });
  }
  return cache.inflight;
}

export function googleStatus() {
  return { enabled: googleEnabled, searchConsole: searchConsoleEnabled, ga4: ga4Enabled, fetchedAt: cache.data?.fetchedAt ?? null, error: cache.error, partErrors };
}

const SETUP_HINT = 'Google is not connected. Put GOOGLE_SERVICE_ACCOUNT_JSON plus GSC_SITE_URL (Search Console) and/or GA4_PROPERTY_ID (Analytics) in .env, then restart npm run dev. Steps: docs/setup-webflow-search-console.md, Parts B and C.';

export async function handleGoogle(req, res, { json }) {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith('/api/site')) return false;
  if (req.method !== 'GET') { json(res, 405, { error: 'GET only' }); return true; }
  if (url.pathname === '/api/site/status') { json(res, 200, googleStatus()); return true; }
  if (url.pathname === '/api/site/snapshot') {
    if (!googleEnabled) { json(res, 503, { error: SETUP_HINT, enabled: false }); return true; }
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
