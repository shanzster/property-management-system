/**
 * Agenda: the shared month calendar between Sean and the CEOs. Sean writes,
 * Yash and Khush read. Lives in Firestore (`agenda`) with the local fallback
 * from store.js, so every signed-in browser sees the same entries.
 *
 * An entry is pinned to a wall clock, not to the browser: `date` (YYYY-MM-DD)
 * and `time` (HH:MM, or null for an all-day entry) are read in `zone`, which is
 * one of the three clocks the team lives on (Philippines, Bethel ET, Sedona
 * MST). hydrate() turns a timed entry into an instant (`start`), so the page can
 * show it on any of the three clocks and daylight-saving shifts take care of
 * themselves (Intl does the arithmetic through zonedDate).
 */
import { createStore, newId } from './store';
import { PH_ZONE, zonedDate } from '../utils/zones';

export const KINDS = {
  meeting: { id: 'meeting', label: 'Meeting', tone: 'blue', icon: 'users' },
  deadline: { id: 'deadline', label: 'Deadline', tone: 'coral', icon: 'flag' },
  reminder: { id: 'reminder', label: 'Reminder', tone: 'yellow', icon: 'bell' },
  travel: { id: 'travel', label: 'Travel', tone: 'lilac', icon: 'planet' },
  content: { id: 'content', label: 'Content', tone: 'pink', icon: 'camera' },
  other: { id: 'other', label: 'Note', tone: 'green', icon: 'pen' },
};
export const KIND_LIST = Object.values(KINDS);

const toISO = (d) => (d instanceof Date ? d.toISOString() : d ?? null);
const toDate = (v) => (v ? new Date(v) : null);

/** The instant a wall-clock date + time reads in `zone`; null for an all-day entry. */
export function instantOf({ date, time, zone }) {
  if (!date || !time) return null;
  const [y, m, d] = date.split('-').map(Number);
  const [h, min] = time.split(':').map(Number);
  if ([y, m, d, h, min].some((n) => Number.isNaN(n))) return null;
  return zonedDate(y, m, d, h, min, zone || PH_ZONE);
}

const serialize = (e) => {
  const out = { ...e, createdAt: toISO(e.createdAt), updatedAt: toISO(e.updatedAt) };
  delete out.start; // derived on load, never stored
  delete out.end;
  return out;
};
const hydrate = (e) => {
  const entry = {
    ...e,
    title: e.title ?? '',
    note: e.note ?? '',
    date: e.date,
    time: e.time ?? null,
    endTime: e.endTime ?? null,
    zone: e.zone ?? PH_ZONE,
    property: e.property ?? null,
    kind: KINDS[e.kind] ? e.kind : 'other',
    createdBy: e.createdBy ?? null,
    createdAt: toDate(e.createdAt),
    updatedAt: toDate(e.updatedAt),
  };
  entry.start = instantOf(entry);
  entry.end = entry.endTime ? instantOf({ ...entry, time: entry.endTime }) : null;
  // An end before the start means it rolls past midnight (a 10 PM to 1 AM call).
  if (entry.start && entry.end && entry.end <= entry.start) entry.end = new Date(entry.end.getTime() + 864e5);
  return entry;
};
const byWhen = (a, b) => (a.date ?? '').localeCompare(b.date ?? '') || (a.time ?? '').localeCompare(b.time ?? '') || (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0);

export const agenda = createStore({ col: 'agenda', key: 'nirvana:agenda', version: 1, hydrate, serialize, sort: byWhen });

export const useAgenda = agenda.use;
export const useAgendaSync = agenda.useSync;

export function addEntry({ title, date, time = null, endTime = null, zone = PH_ZONE, property = null, kind = 'other', note = '', createdBy = null }) {
  const t = (title ?? '').trim();
  if (!t || !date) return null;
  const now = new Date();
  return agenda.set(hydrate({
    id: newId('AG'), title: t, note: (note ?? '').trim(), date, time: time || null, endTime: time ? endTime || null : null, zone, property: property || null, kind, createdBy, createdAt: now, updatedAt: now,
  }));
}

export function updateEntry(id, patch) {
  return agenda.update(id, (e) => hydrate({ ...e, ...patch, updatedAt: new Date() }));
}

export const removeEntry = agenda.remove;
