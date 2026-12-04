/**
 * Campaigns: the marketing pushes a post belongs to (Ski season, Christmas,
 * New Year…). Shared through Firestore (`campaigns`) with the local fallback
 * from store.js. A post links to a campaign by name through its `campaign`
 * field, so the names here double as the calendar's campaign suggestions and
 * the import's Goal column lands on the right campaign.
 *
 * A campaign carries its goal (one sentence), dates, a colour, KPIs
 * ({ id, label, target, actual, unit }) that Sean updates by hand, key dates,
 * a dated progress log (`updates`: "Dec 5 · sent the retargeting follow-up")
 * and notes. Phase (planning / live / done) follows the dates unless marked
 * done.
 */
import { createStore, newId } from './store';

export const CAMPAIGN_STATUSES = [
  { id: 'planning', label: 'Planning', tone: 'yellow' },
  { id: 'live', label: 'Live', tone: 'green' },
  { id: 'done', label: 'Done', tone: '' },
];
export const CAMPAIGN_STATUS = Object.fromEntries(CAMPAIGN_STATUSES.map((s) => [s.id, s]));
export const CAMPAIGN_TONES = ['yellow', 'pink', 'blue', 'green', 'coral', 'lilac'];

/** KPIs Sean usually tracks; one click adds a row. */
export const KPI_PRESETS = [
  { label: 'Direct bookings', unit: '' },
  { label: 'Enquiries (DMs)', unit: '' },
  { label: 'Link clicks', unit: '' },
  { label: 'Reach', unit: '' },
  { label: 'Saves', unit: '' },
  { label: 'Revenue', unit: '$' },
];

const toISO = (d) => (d instanceof Date ? d.toISOString() : d ?? null);
const serialize = (c) => ({ ...c, createdAt: toISO(c.createdAt), keyDates: c.keyDates ?? [], kpis: c.kpis ?? [], updates: c.updates ?? [] });
const newestFirst = (a, b) => b.date.localeCompare(a.date) || (b.at ?? '').localeCompare(a.at ?? '');
const hydrate = (c) => ({
  ...c,
  property: c.property ?? 'a22',
  tone: c.tone ?? 'yellow',
  status: c.status ?? 'planning',
  objective: c.objective ?? '',
  notes: c.notes ?? '',
  budget: c.budget ?? null,
  start: c.start ?? null,
  end: c.end ?? null,
  keyDates: c.keyDates ?? [],
  updates: (c.updates ?? []).map((u) => ({ ...u, by: u.by ?? null, at: u.at ?? null })).sort(newestFirst),
  kpis: (c.kpis ?? []).map((k) => ({ ...k, target: k.target ?? null, actual: k.actual ?? 0, unit: k.unit ?? '' })),
  createdAt: c.createdAt ? new Date(c.createdAt) : null,
});
/** Live first, then by start date, then name. */
const order = { live: 0, planning: 1, done: 2 };
const sort = (a, b) => (order[campaignPhase(a)] - order[campaignPhase(b)]) || String(a.start ?? '9').localeCompare(String(b.start ?? '9')) || a.name.localeCompare(b.name);

export const campaigns = createStore({ col: 'campaigns', key: 'nirvana:campaigns', version: 1, hydrate, serialize, sort });

export const useCampaigns = campaigns.use;
export const useCampaignSync = campaigns.useSync;

export function addCampaign({ name, property = 'a22', tone, objective = '', start = null, end = null, status = 'planning', notes = '', budget = null, kpis = [], keyDates = [], updates = [], createdBy = null }) {
  const n = (name ?? '').trim();
  if (!n) return null;
  const used = campaigns.get().map((c) => c.tone);
  const pick = tone ?? CAMPAIGN_TONES.find((t) => !used.includes(t)) ?? CAMPAIGN_TONES[campaigns.get().length % CAMPAIGN_TONES.length];
  return campaigns.set({
    id: newId('cmp'), name: n, property, tone: pick, objective, start, end, status, notes, budget,
    kpis: kpis.map((k) => ({ id: newId('kpi'), label: k.label, target: k.target ?? null, actual: k.actual ?? 0, unit: k.unit ?? '' })),
    keyDates, updates: [...updates].sort(newestFirst), createdBy, createdAt: new Date(),
  });
}

export const updateCampaign = campaigns.update;
export const removeCampaign = campaigns.remove;

export function addKpi(id, { label, target = null, actual = 0, unit = '' }) {
  const l = (label ?? '').trim();
  if (!l) return null;
  return campaigns.update(id, (c) => ({ kpis: [...(c.kpis ?? []), { id: newId('kpi'), label: l, target, actual, unit }] }));
}
export function updateKpi(id, kpiId, patch) {
  return campaigns.update(id, (c) => ({ kpis: (c.kpis ?? []).map((k) => (k.id === kpiId ? { ...k, ...patch } : k)) }));
}
export function removeKpi(id, kpiId) {
  return campaigns.update(id, (c) => ({ kpis: (c.kpis ?? []).filter((k) => k.id !== kpiId) }));
}

export function addKeyDate(id, label, date) {
  const l = (label ?? '').trim();
  if (!l || !date) return null;
  return campaigns.update(id, (c) => ({ keyDates: [...(c.keyDates ?? []), { id: newId('kd'), label: l, date }].sort((a, b) => a.date.localeCompare(b.date)) }));
}
export function removeKeyDate(id, keyDateId) {
  return campaigns.update(id, (c) => ({ keyDates: (c.keyDates ?? []).filter((k) => k.id !== keyDateId) }));
}

/** One line of progress on a given day: "Sent the retargeting follow-up to past guests". */
export function addUpdate(id, { text, date, by = null }) {
  const t = (text ?? '').trim();
  if (!t) return null;
  const entry = { id: newId('up'), date: date || todayStr(), text: t, by, at: new Date().toISOString() };
  return campaigns.update(id, (c) => ({ updates: [entry, ...(c.updates ?? [])].sort(newestFirst) }));
}
export function updateUpdate(id, updateId, patch) {
  return campaigns.update(id, (c) => ({ updates: (c.updates ?? []).map((u) => (u.id === updateId ? { ...u, ...patch } : u)).sort(newestFirst) }));
}
export function removeUpdate(id, updateId) {
  return campaigns.update(id, (c) => ({ updates: (c.updates ?? []).filter((u) => u.id !== updateId) }));
}

export const todayStr = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Where a campaign is today, from its dates: before start = planning, between = live, after end = done. An explicit "done" wins. */
export function campaignPhase(c, today = new Date()) {
  const t = todayStr(today);
  if (c.status === 'done') return 'done';
  if (c.end && c.end < t) return 'done';
  if (c.start && c.start <= t && (!c.end || c.end >= t)) return 'live';
  if (c.start && c.start > t) return 'planning';
  return c.status ?? 'planning';
}

/** Whole days from today to `iso` (negative when past). */
export function daysUntil(iso, today = new Date()) {
  if (!iso) return null;
  const a = new Date(`${todayStr(today)}T00:00:00`);
  const b = new Date(`${iso}T00:00:00`);
  return Math.round((b - a) / 864e5);
}

/** 0..1 of the way through the campaign's dates, or null without both dates. */
export function campaignProgress(c, today = new Date()) {
  if (!c.start || !c.end) return null;
  const total = daysUntil(c.end, new Date(`${c.start}T00:00:00`));
  if (total <= 0) return 1;
  const gone = -daysUntil(c.start, today);
  return Math.max(0, Math.min(1, gone / total));
}
