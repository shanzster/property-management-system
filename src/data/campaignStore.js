/**
 * Campaigns: the marketing pushes a post belongs to (Ski season, Christmas,
 * New Year, Brand…). Shared through Firestore (`campaigns`) with the local
 * fallback from store.js. A post links to a campaign by name through its
 * `campaign` field, so the names here double as the calendar's campaign
 * suggestions and the import's Goal column lands on the right campaign.
 */
import { createStore, newId } from './store';

export const CAMPAIGN_STATUSES = [
  { id: 'planning', label: 'Planning', tone: 'yellow' },
  { id: 'live', label: 'Live', tone: 'green' },
  { id: 'done', label: 'Done', tone: '' },
];
export const CAMPAIGN_STATUS = Object.fromEntries(CAMPAIGN_STATUSES.map((s) => [s.id, s]));
export const CAMPAIGN_TONES = ['yellow', 'pink', 'blue', 'green', 'coral', 'lilac'];

const toISO = (d) => (d instanceof Date ? d.toISOString() : d ?? null);
const serialize = (c) => ({ ...c, createdAt: toISO(c.createdAt), keyDates: c.keyDates ?? [] });
const hydrate = (c) => ({
  ...c,
  property: c.property ?? 'a22',
  tone: c.tone ?? 'yellow',
  status: c.status ?? 'planning',
  objective: c.objective ?? '',
  notes: c.notes ?? '',
  start: c.start ?? null,
  end: c.end ?? null,
  keyDates: c.keyDates ?? [],
  createdAt: c.createdAt ? new Date(c.createdAt) : null,
});
/** Live first, then by start date, then name. */
const order = { live: 0, planning: 1, done: 2 };
const sort = (a, b) => (order[a.status] - order[b.status]) || String(a.start ?? '9').localeCompare(String(b.start ?? '9')) || a.name.localeCompare(b.name);

export const campaigns = createStore({ col: 'campaigns', key: 'nirvana:campaigns', version: 1, hydrate, serialize, sort });

export const useCampaigns = campaigns.use;
export const useCampaignSync = campaigns.useSync;

export function addCampaign({ name, property = 'a22', tone, objective = '', start = null, end = null, status = 'planning', notes = '', createdBy = null }) {
  const n = (name ?? '').trim();
  if (!n) return null;
  const used = campaigns.get().map((c) => c.tone);
  const pick = tone ?? CAMPAIGN_TONES.find((t) => !used.includes(t)) ?? CAMPAIGN_TONES[campaigns.get().length % CAMPAIGN_TONES.length];
  return campaigns.set({ id: newId('cmp'), name: n, property, tone: pick, objective, start, end, status, notes, keyDates: [], createdBy, createdAt: new Date() });
}

export const updateCampaign = campaigns.update;
export const removeCampaign = campaigns.remove;

export function addKeyDate(id, label, date) {
  const l = (label ?? '').trim();
  if (!l || !date) return null;
  return campaigns.update(id, (c) => ({ keyDates: [...(c.keyDates ?? []), { id: newId('kd'), label: l, date }].sort((a, b) => a.date.localeCompare(b.date)) }));
}

export function removeKeyDate(id, keyDateId) {
  return campaigns.update(id, (c) => ({ keyDates: (c.keyDates ?? []).filter((k) => k.id !== keyDateId) }));
}

/** Where a campaign is today, from its dates: before start = planning, between = live, after end = done. Explicit status wins when set to done. */
export function campaignPhase(c, today = new Date()) {
  const t = today.toISOString().slice(0, 10);
  if (c.status === 'done') return 'done';
  if (c.end && c.end < t) return 'done';
  if (c.start && c.start <= t && (!c.end || c.end >= t)) return 'live';
  if (c.start && c.start > t) return 'planning';
  return c.status;
}
