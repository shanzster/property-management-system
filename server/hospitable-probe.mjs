/**
 * One-off: what does the Hospitable account look like? Prints property names
 * and the shape of a few reservations so the sync can be written against real
 * data. Never prints the token.
 *
 *   node --env-file-if-exists=.env server/hospitable-probe.mjs
 */
const BASE = 'https://public.api.hospitable.com/v2';
const token = (process.env.HOSPITABLE_TOKEN || '').trim();
if (!token) { console.error('HOSPITABLE_TOKEN is empty'); process.exit(1); }

async function get(path, params = {}) {
  const url = new URL(`${BASE}${path}`);
  Object.entries(params).forEach(([k, v]) => { if (Array.isArray(v)) v.forEach((x) => url.searchParams.append(`${k}[]`, x)); else if (v !== undefined) url.searchParams.set(k, v); });
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
  const text = await r.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 300) }; }
  if (!r.ok) throw new Error(`${r.status} ${path}: ${JSON.stringify(data).slice(0, 400)}`);
  return data;
}

const strip = (o, depth = 0) => {
  if (Array.isArray(o)) return o.length ? [strip(o[0], depth + 1), `…${o.length} items`] : [];
  if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, depth > 3 ? typeof v : strip(v, depth + 1)]));
  if (typeof o === 'string') return o.length > 60 ? `${o.slice(0, 57)}…` : o;
  return o;
};

const props = await get('/properties', { per_page: 50 });
console.log('PROPERTIES', props.data?.length, props.meta ?? '');
for (const p of props.data ?? []) {
  console.log(` - ${p.id} | ${p.name} | ${p.public_name ?? ''} | ${p.address?.city ?? ''}, ${p.address?.state ?? ''} | listed=${p.listed} | cap=${p.capacity?.max ?? '?'} | tz=${p.timezone ?? ''}`);
}
console.log('PROPERTY SHAPE', JSON.stringify(strip(props.data?.[0]), null, 1).slice(0, 2500));

const ids = (props.data ?? []).map((p) => p.id);
const today = new Date();
const start = new Date(today.getTime() - 60 * 86400000).toISOString().slice(0, 10);
const end = new Date(today.getTime() + 60 * 86400000).toISOString().slice(0, 10);
const res = await get('/reservations', { properties: ids, start_date: start, end_date: end, per_page: 100, include: 'guest,financials' });
console.log('RESERVATIONS', res.data?.length, JSON.stringify(res.meta ?? {}));
for (const r of (res.data ?? []).slice(0, 12)) {
  console.log(` - ${r.id} | ${r.platform} | ${r.status}/${r.reservation_status?.current?.category ?? ''} | ${r.arrival_date} -> ${r.departure_date} | ${r.guests?.total ?? r.guests ?? ''} guests | ${r.guest?.first_name ?? ''} | ${r.financials?.host?.revenue?.formatted ?? ''} | prop ${r.properties?.[0]?.id ?? r.property_id ?? ''}`);
}
console.log('RESERVATION SHAPE', JSON.stringify(strip(res.data?.[0]), null, 1).slice(0, 4000));
