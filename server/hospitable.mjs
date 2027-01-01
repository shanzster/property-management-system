/**
 * Hospitable: the live source for properties and reservations.
 *
 *   GET /api/hospitable/status     { enabled, fetchedAt, error }
 *   GET /api/hospitable/snapshot   { fetchedAt, properties: [...], reservations: [...] }
 *   GET /api/hospitable/inbox      { fetchedAt, conversations: [...] }   guest threads for stays around today
 *   GET /api/hospitable/thread/:id { reservation, messages, scheduled }  one stay, fresh (reservation carries otherStays)
 *   POST /api/hospitable/thread/:id/send { body }                        reply to the guest through Hospitable
 *
 * Reads the Public API v2 with the personal access token in HOSPITABLE_TOKEN
 * (server side only). The snapshot is cached for two minutes so a busy
 * dashboard never hammers the API. Guest emails and phone numbers never reach
 * the browser; names do.
 */

const BASE = 'https://public.api.hospitable.com/v2';
const TTL_MS = 120000;
const PAST_DAYS = 45;
const FUTURE_DAYS = 120;

const token = () => (process.env.HOSPITABLE_TOKEN || '').trim();
export const hospitableEnabled = Boolean(token());

/* ---------- HTTP ---------- */

async function api(path, params = {}) {
  const url = new URL(`${BASE}${path}`);
  Object.entries(params).forEach(([k, v]) => {
    if (Array.isArray(v)) v.forEach((x) => url.searchParams.append(`${k}[]`, x));
    else if (v !== undefined && v !== null) url.searchParams.set(k, v);
  });
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token()}`, Accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = r.status === 401 ? 'Hospitable rejected the token (HOSPITABLE_TOKEN). Create a new personal access token under Apps > API access.'
      : r.status === 429 ? 'Hospitable rate limit hit, showing the last snapshot.'
        : data.message ?? `Hospitable ${path} failed (${r.status}).`;
    throw Object.assign(new Error(msg), { status: r.status });
  }
  return data;
}

async function post(path, body) {
  const r = await fetch(`${BASE}${path}`, { method: 'POST', headers: { Authorization: `Bearer ${token()}`, Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = r.status === 403 ? 'The Hospitable token cannot send messages. Create a token with the message:write scope.'
      : r.status === 429 ? 'Hospitable allows two messages a minute per guest; wait a moment and send again.'
        : data.reason_phrase ?? data.message ?? `Hospitable ${path} failed (${r.status}).`;
    throw Object.assign(new Error(msg), { status: r.status });
  }
  return data;
}

async function all(path, params) {
  const out = [];
  for (let page = 1; page <= 20; page += 1) {
    const res = await api(path, { ...params, per_page: 100, page });
    out.push(...(res.data ?? []));
    if (!res.meta || res.meta.current_page >= res.meta.last_page) break;
  }
  return out;
}

/* ---------- Normalising ---------- */

/** Map a Hospitable property to the PMS home id (a22 / samaya). */
export function localIdFor(name = '') {
  const n = name.toLowerCase();
  if (/altitude/.test(n)) return 'a22';
  if (/samaya/.test(n)) return 'samaya';
  return null;
}

/** "-0500" -> minutes east of UTC. */
const offsetMinutes = (tz) => {
  const m = /^([+-])(\d{2})(\d{2})$/.exec(tz ?? '');
  if (!m) return 0;
  return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
};
/** The property's local calendar date (YYYY-MM-DD) and minutes since its midnight. */
function localNow(tz, now = new Date()) {
  const shifted = new Date(now.getTime() + offsetMinutes(tz) * 60000);
  return { date: shifted.toISOString().slice(0, 10), minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes() };
}
const dateOnly = (s) => (s ? String(s).slice(0, 10) : null);
const cents = (x) => (typeof x?.amount === 'number' ? Math.round(x.amount) / 100 : null);
const hhmm = (s) => { const m = /^(\d{2}):(\d{2})/.exec(s ?? ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const fmtClock = (s) => { const m = hhmm(s); if (m == null) return s; const h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };

function normalizeProperty(p) {
  return {
    id: p.id,
    localId: localIdFor(p.name ?? p.public_name),
    name: p.public_name || p.name,
    city: p.address?.city ?? '',
    state: p.address?.state ?? '',
    country: p.address?.country ?? '',
    lat: p.address?.coordinates?.latitude ? Number(p.address.coordinates.latitude) : null,
    lon: p.address?.coordinates?.longitude ? Number(p.address.coordinates.longitude) : null,
    tz: p.timezone ?? null,
    listed: Boolean(p.listed),
    currency: p.currency ?? 'USD',
    picture: p.picture ?? null,
    checkin: p.checkin ?? null,
    checkout: p.checkout ?? null,
    capacity: p.capacity?.max ?? null,
    bedrooms: p.capacity?.bedrooms ?? null,
    bathrooms: p.capacity?.bathrooms ?? null,
    tags: p.tags ?? [],
  };
}

function normalizeReservation(r, propsById) {
  const prop = r.properties?.[0] ? propsById[r.properties[0].id] : null;
  const category = r.reservation_status?.current?.category ?? r.status ?? 'unknown';
  return {
    id: r.id,
    code: r.code ?? r.platform_id ?? r.id.slice(0, 8),
    platform: r.platform ?? 'direct',
    status: category, // accepted | cancelled | not accepted | request | ...
    subStatus: r.reservation_status?.current?.sub_category ?? r.status ?? null,
    accepted: category === 'accepted',
    arrival: dateOnly(r.arrival_date),
    departure: dateOnly(r.departure_date),
    checkIn: r.check_in ?? null,
    checkOut: r.check_out ?? null,
    nights: r.nights ?? null,
    guests: r.guests?.total ?? (typeof r.guests === 'number' ? r.guests : null),
    adults: r.guests?.adult_count ?? null,
    children: r.guests?.child_count ?? null,
    pets: r.guests?.pet_count ?? null,
    guest: [r.guest?.first_name, r.guest?.last_name].filter(Boolean).join(' ') || 'Guest',
    guestId: r.guest?.id ?? null,
    revenue: cents(r.financials?.host?.revenue),
    guestTotal: cents(r.financials?.guest?.total_price),
    nightly: cents(r.financials?.guest?.average_nightly_rate),
    currency: r.financials?.currency ?? 'USD',
    propertyId: r.properties?.[0]?.id ?? null,
    propertyName: prop?.name ?? r.properties?.[0]?.name ?? null,
    localId: prop?.localId ?? localIdFor(r.properties?.[0]?.name) ?? null,
    bookedAt: r.booking_date ?? null,
    lastMessageAt: r.last_message_at ?? null,
    conversationId: r.conversation_id ?? null,
    ownerStay: Boolean(r.owner_stay) || r.stay_type === 'owner_stay',
  };
}

/** What a home is doing right now, plus the headline numbers, from its reservations. */
function describe(prop, reservations, now = new Date()) {
  const { date: today, minutes } = localNow(prop.tz, now);
  const live = reservations.filter((r) => r.accepted && r.propertyId === prop.id);
  const inStay = live.find((r) => r.arrival <= today && r.departure > today);
  const arrivingToday = live.find((r) => r.arrival === today);
  const departingToday = live.find((r) => r.departure === today);
  const upcoming = live.filter((r) => r.arrival > today).sort((a, b) => a.arrival.localeCompare(b.arrival));
  const next = upcoming[0] ?? null;
  const checkinMin = hhmm(prop.checkin) ?? 16 * 60;
  const checkoutMin = hhmm(prop.checkout) ?? 10 * 60;

  let state;
  if (departingToday && arrivingToday) {
    state = minutes < checkoutMin
      ? { tone: 'yellow', label: `Departing ${fmtClock(prop.checkout)}`, detail: `${departingToday.guests} guests · arrival ${fmtClock(prop.checkin)}` }
      : minutes < checkinMin
        ? { tone: 'yellow', label: 'Turnover · same-day', detail: `arrival ${fmtClock(prop.checkin)} · ${arrivingToday.guests} guests` }
        : { tone: 'green', label: 'Occupied', detail: `${arrivingToday.guests} guests · ${arrivingToday.guest}` };
  } else if (departingToday) {
    state = minutes < checkoutMin
      ? { tone: 'yellow', label: `Departing ${fmtClock(prop.checkout)}`, detail: `${departingToday.guests} guests` }
      : { tone: 'yellow', label: 'Turnover', detail: next ? `next arrival ${next.arrival.slice(5).replace('-', '/')}` : 'no arrival booked' };
  } else if (arrivingToday) {
    state = minutes < checkinMin
      ? { tone: 'blue', label: `Arriving ${fmtClock(prop.checkin)}`, detail: `${arrivingToday.guests} guests · ${arrivingToday.guest}` }
      : { tone: 'green', label: 'Occupied', detail: `${arrivingToday.guests} guests` };
  } else if (inStay) {
    state = { tone: 'green', label: 'Occupied', detail: `${inStay.guests} guests · out ${inStay.departure.slice(5).replace('-', '/')}` };
  } else {
    state = { tone: 'muted', label: 'Vacant', detail: next ? `next ${next.arrival.slice(5).replace('-', '/')}` : 'no bookings' };
  }

  // Occupancy: booked nights in the next 30 days / 30.
  const horizon = new Date(`${today}T00:00:00Z`);
  const end = new Date(horizon.getTime() + 30 * 86400000);
  let booked = 0;
  live.forEach((r) => {
    const a = new Date(`${r.arrival}T00:00:00Z`);
    const d = new Date(`${r.departure}T00:00:00Z`);
    const from = Math.max(a.getTime(), horizon.getTime());
    const to = Math.min(d.getTime(), end.getTime());
    if (to > from) booked += (to - from) / 86400000;
  });
  const month = today.slice(0, 7);
  const revenueMtd = live.filter((r) => r.arrival?.startsWith(month)).reduce((s, r) => s + (r.revenue ?? 0), 0);
  const revenueNext30 = live.filter((r) => r.arrival >= today && r.arrival < end.toISOString().slice(0, 10)).reduce((s, r) => s + (r.revenue ?? 0), 0);

  return {
    ...prop,
    today,
    live: state,
    inStay: inStay ? { id: inStay.id, guest: inStay.guest, guests: inStay.guests, departure: inStay.departure } : null,
    arrivingToday: arrivingToday ? { id: arrivingToday.id, guest: arrivingToday.guest, guests: arrivingToday.guests } : null,
    departingToday: departingToday ? { id: departingToday.id, guest: departingToday.guest, guests: departingToday.guests } : null,
    nextArrival: next ? { id: next.id, arrival: next.arrival, checkIn: next.checkIn, guests: next.guests, guest: next.guest, nights: next.nights, platform: next.platform } : null,
    occupancy30: Math.min(1, booked / 30),
    bookedNights30: Math.round(booked),
    revenueMtd,
    revenueNext30,
    upcomingCount: upcoming.length,
  };
}

/* ---------- Snapshot with cache ---------- */

let cache = { at: 0, data: null, error: null, inflight: null };

async function build() {
  const now = new Date();
  const rawProps = await all('/properties');
  const properties = rawProps.map(normalizeProperty);
  const propsById = Object.fromEntries(properties.map((p) => [p.id, p]));
  const start = new Date(now.getTime() - PAST_DAYS * 86400000).toISOString().slice(0, 10);
  const end = new Date(now.getTime() + FUTURE_DAYS * 86400000).toISOString().slice(0, 10);
  const rawRes = properties.length
    ? await all('/reservations', { properties: properties.map((p) => p.id), start_date: start, end_date: end, include: 'guest,financials,properties' })
    : [];
  const reservations = rawRes.map((r) => normalizeReservation(r, propsById)).sort((a, b) => (a.arrival ?? '').localeCompare(b.arrival ?? ''));
  return {
    fetchedAt: now.toISOString(),
    window: { start, end },
    properties: properties.map((p) => describe(p, reservations, now)),
    reservations,
  };
}

export async function snapshot({ force = false } = {}) {
  if (!hospitableEnabled) throw Object.assign(new Error('HOSPITABLE_TOKEN is empty.'), { status: 503 });
  const fresh = cache.data && Date.now() - cache.at < TTL_MS;
  if (fresh && !force) return cache.data;
  if (!cache.inflight) {
    cache.inflight = build()
      .then((data) => { cache = { at: Date.now(), data, error: null, inflight: null }; return data; })
      .catch((err) => {
        cache.inflight = null;
        cache.error = err.message;
        if (cache.data) return cache.data; // stale beats nothing
        throw err;
      });
  }
  return cache.inflight;
}

export function hospitableStatus() {
  return { enabled: hospitableEnabled, fetchedAt: cache.data?.fetchedAt ?? null, error: cache.error, properties: cache.data?.properties.length ?? null };
}

/* ---------- Guest inbox ---------- */

const THREAD_TTL_MS = 60000;
const INBOX_PAST_DAYS = 21; // stays that ended up to three weeks ago still get follow-ups and reviews
const INBOX_FUTURE_DAYS = 60;
const threads = new Map(); // reservation id -> { at, messages }

/** A Hospitable message as the browser sees it: names and text, no contact details. */
function normalizeMessage(m) {
  const host = m.sender_type !== 'guest';
  return {
    id: m.id,
    from: host ? 'host' : 'guest',
    name: m.sender?.first_name || m.sender?.full_name || (host ? 'Host' : 'Guest'),
    avatar: m.sender?.thumbnail_url ?? null,
    body: m.body ?? '',
    attachments: (m.attachments ?? []).map((a) => (typeof a === 'string' ? a : a?.url ?? null)).filter(Boolean),
    at: m.created_at ?? null,
    source: m.source ?? null, // platform | hospitable | automated | AI | api
    automated: m.source === 'automated' || m.source === 'AI' || Boolean(m.integration),
  };
}

async function thread(resId, force = false) {
  const hit = threads.get(resId);
  if (hit && !force && Date.now() - hit.at < THREAD_TTL_MS) return hit.messages;
  const data = await all(`/reservations/${resId}/messages`);
  const messages = data.map(normalizeMessage).sort((a, b) => new Date(a.at) - new Date(b.at));
  threads.set(resId, { at: Date.now(), messages });
  return messages;
}

async function scheduledFor(resId) {
  try {
    const res = await api(`/reservations/${resId}/scheduled-messages`);
    return (res.data ?? []).filter((m) => !m.sent_at && !m.cancelled_at && !m.failed).map((m) => ({ id: m.id, title: m.title, body: m.message ?? '', at: m.scheduled_for ?? null }));
  } catch {
    return [];
  }
}

/** The stays whose guests may still write: around today, accepted or still a request. */
function inboxStays(snap) {
  const today = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - INBOX_PAST_DAYS * 86400000).toISOString().slice(0, 10);
  const to = new Date(Date.now() + INBOX_FUTURE_DAYS * 86400000).toISOString().slice(0, 10);
  return snap.reservations.filter((r) => r.arrival && r.departure && r.departure >= from && r.arrival <= to && (r.accepted || r.status === 'request' || r.status === 'pending'))
    .map((r) => ({ ...r, phase: r.departure < today ? 'past' : r.arrival > today ? 'upcoming' : 'in-stay' }));
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const k = i; i += 1; out[k] = await fn(items[k], k); }
  }));
  return out;
}

export async function inbox({ force = false } = {}) {
  const snap = await snapshot();
  const stays = inboxStays(snap);
  const results = await mapLimit(stays, 4, async (r) => {
    try {
      const messages = await thread(r.id, force);
      const last = messages[messages.length - 1] ?? null;
      const lastGuest = [...messages].reverse().find((m) => m.from === 'guest') ?? null;
      const lastHost = [...messages].reverse().find((m) => m.from === 'host') ?? null;
      // A guest's last word counts as waiting while the stay is live or just ended; a thank-you three weeks after checkout does not.
      const recentEnough = r.phase !== 'past' || (Date.now() - new Date(`${r.departure}T12:00:00Z`)) < 3 * 86400000;
      const unanswered = recentEnough && Boolean(lastGuest) && (!lastHost || new Date(lastHost.at) < new Date(lastGuest.at));
      return {
        id: r.id, code: r.code, guest: r.guest, guests: r.guests, platform: r.platform, status: r.status, accepted: r.accepted,
        localId: r.localId, propertyId: r.propertyId, arrival: r.arrival, departure: r.departure, checkIn: r.checkIn ?? null, checkOut: r.checkOut ?? null, nights: r.nights, phase: r.phase,
        avatar: lastGuest?.avatar ?? messages.find((m) => m.from === 'guest')?.avatar ?? null,
        count: messages.length, last, unanswered, waitingSince: unanswered ? lastGuest.at : null, messages, error: null,
      };
    } catch (err) {
      return { id: r.id, code: r.code, guest: r.guest, platform: r.platform, localId: r.localId, arrival: r.arrival, departure: r.departure, phase: r.phase, count: 0, last: null, unanswered: false, messages: [], error: err.message };
    }
  });
  const order = { 'in-stay': 0, upcoming: 1, past: 2 };
  results.sort((a, b) => (b.unanswered - a.unanswered) || (new Date(b.last?.at ?? 0) - new Date(a.last?.at ?? 0)) || (order[a.phase] - order[b.phase]));
  return { fetchedAt: new Date().toISOString(), conversations: results, unanswered: results.filter((c) => c.unanswered).length };
}

export async function sendGuestMessage(resId, body) {
  const text = String(body ?? '').trim();
  if (!text) throw Object.assign(new Error('Write something first.'), { status: 400 });
  if (text.length > 5000) throw Object.assign(new Error('Keep it under 5,000 characters.'), { status: 400 });
  const res = await post(`/reservations/${resId}/messages`, { body: text });
  threads.delete(resId);
  return res;
}

/* ---------- Routes ---------- */

export async function handleHospitable(req, res, { json, readBody }) {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith('/api/hospitable')) return false;
  const off = () => json(res, 503, { error: 'Hospitable is not connected. Put a personal access token in .env as HOSPITABLE_TOKEN and restart npm run api.', enabled: false });

  const send = /^\/api\/hospitable\/thread\/([^/]+)\/send$/.exec(url.pathname);
  if (send) {
    if (req.method !== 'POST') { json(res, 405, { error: 'POST only' }); return true; }
    if (!hospitableEnabled) { off(); return true; }
    try {
      const body = JSON.parse((await readBody(req)) || '{}');
      const out = await sendGuestMessage(send[1], body.body);
      json(res, 200, { ok: true, id: out?.data?.id ?? out?.id ?? null, messages: await thread(send[1], true) });
    } catch (err) {
      json(res, err.status === 400 ? 400 : err.status === 403 ? 403 : err.status === 429 ? 429 : 502, { error: err.message });
    }
    return true;
  }
  if (req.method !== 'GET') { json(res, 405, { error: 'GET only' }); return true; }

  const one = /^\/api\/hospitable\/thread\/([^/]+)$/.exec(url.pathname);
  if (one) {
    if (!hospitableEnabled) { off(); return true; }
    try {
      const [messages, scheduled, snap] = await Promise.all([thread(one[1], url.searchParams.get('force') === '1'), scheduledFor(one[1]), snapshot().catch(() => null)]);
      const r = snap?.reservations.find((x) => x.id === one[1]) ?? null;
      const prop = r ? snap.properties.find((p) => p.id === r.propertyId) : null;
      // Other accepted stays by the same guest inside the snapshot window (45 days back, 120 ahead).
      const otherStays = r?.guestId ? snap.reservations.filter((x) => x.guestId === r.guestId && x.id !== r.id && x.accepted).length : 0;
      const reservation = r ? { ...r, checkIn: r.checkIn ?? prop?.checkin ?? null, checkOut: r.checkOut ?? prop?.checkout ?? null, otherStays } : null;
      json(res, 200, { id: one[1], messages, scheduled, reservation, fetchedAt: new Date().toISOString() });
    } catch (err) {
      json(res, err.status === 401 ? 401 : 502, { error: err.message });
    }
    return true;
  }
  if (url.pathname === '/api/hospitable/inbox') {
    if (!hospitableEnabled) { off(); return true; }
    try {
      json(res, 200, await inbox({ force: url.searchParams.get('force') === '1' }));
    } catch (err) {
      json(res, err.status === 401 ? 401 : 502, { error: err.message });
    }
    return true;
  }

  if (url.pathname === '/api/hospitable/status') {
    json(res, 200, hospitableStatus());
    return true;
  }
  if (url.pathname === '/api/hospitable/snapshot') {
    if (!hospitableEnabled) { json(res, 503, { error: 'Hospitable is not connected. Put a personal access token in .env as HOSPITABLE_TOKEN and restart npm run api.', enabled: false }); return true; }
    try {
      const data = await snapshot({ force: url.searchParams.get('force') === '1' });
      json(res, 200, { ...data, stale: cache.error ? cache.error : null });
    } catch (err) {
      json(res, err.status === 401 ? 401 : 502, { error: err.message, enabled: true });
    }
    return true;
  }
  json(res, 404, { error: 'Not found' });
  return true;
}
