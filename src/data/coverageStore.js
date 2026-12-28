/**
 * Shift coverage: who is on right now, shared on one link (/shift) with no
 * sign-in. Two tiers, read on the Eastern clock because that is the guests'
 * clock at Altitude 22:
 *
 *   ops          Kim and Sean, the first call. Either or both clock in; the
 *                record is a plain switch (on / off, since when). Nothing about
 *                hours is kept here: pay lives in timeStore, this is presence.
 *   escalation   Divya and Yash, the second call. They mark a window ("1pm to
 *                4pm") on the clock they typed it in; the window is stored as
 *                wall-clock fields and turned into instants when read, so it
 *                reads right on every clock and clears itself when it ends.
 *
 * One Firestore document per person in `coverage`, keyed by the person's id.
 */
import { createStore } from './store';
import { PH_ZONE, ZONE_OF, dateStrIn, hhmmIn, zonedDate } from '../utils/zones';

export const ET_ZONE = ZONE_OF.a22;

export const TIERS = {
  ops: { id: 'ops', label: 'Operations', sub: 'First call', hint: 'Guest messages, turnovers, the day-to-day. Clock in when you are at the desk.' },
  escalation: { id: 'escalation', label: 'Escalations', sub: 'Second call', hint: 'Backup when operations needs a decision. Mark the hours you can be reached.' },
};

/** Everyone who can take a shift. Divya has no PMS account, so the roster lives here, not in team.js. */
export const ROSTER = [
  { id: 'kim', name: 'Kim', initials: 'KI', tone: 'yellow', tier: 'ops' },
  { id: 'sean', name: 'Sean', initials: 'SE', tone: 'pink', tier: 'ops' },
  { id: 'divya', name: 'Divya', initials: 'DI', tone: 'lilac', tier: 'escalation' },
  { id: 'yash', name: 'Yash', initials: 'YA', tone: 'blue', tier: 'escalation' },
];
export const PERSON = Object.fromEntries(ROSTER.map((p) => [p.id, p]));
export const byTier = (tier) => ROSTER.filter((p) => p.tier === tier);

const toISO = (d) => (d instanceof Date ? d.toISOString() : d ?? null);
const toDate = (v) => (v ? new Date(v) : null);

const hydrate = (r) => ({
  id: r.id,
  on: Boolean(r.on),
  since: toDate(r.since),
  // escalation window, wall clock in `zone`
  date: r.date ?? null,
  from: r.from ?? null,
  until: r.until ?? null,
  zone: r.zone ?? ET_ZONE,
  note: r.note ?? '',
  by: r.by ?? null,
  updatedAt: toDate(r.updatedAt),
});
const serialize = (r) => ({ ...r, since: toISO(r.since), updatedAt: toISO(r.updatedAt) });

export const coverage = createStore({ col: 'coverage', key: 'nirvana:coverage', version: 1, hydrate, serialize });
export const useCoverage = coverage.use;
export const useCoverageSync = coverage.useSync;

const blank = (id) => hydrate({ id });
export const recordFor = (list, id) => list.find((r) => r.id === id) ?? blank(id);

/** Operations: a switch. `by` is who pressed it, so Kim can clock Sean out when he forgets. */
export function clockIn(id, by = id) {
  const now = new Date();
  return coverage.set({ ...recordFor(coverage.get(), id), on: true, since: now, by, updatedAt: now });
}
export function clockOut(id, by = id) {
  return coverage.set({ ...recordFor(coverage.get(), id), on: false, since: null, by, updatedAt: new Date() });
}

/**
 * Escalations: a window on a wall clock. `date` is the day the window starts
 * in `zone`; an `until` earlier than `from` rolls past midnight.
 */
export function setWindow(id, { from, until, zone = ET_ZONE, note = '' }, by = id) {
  if (!from || !until) return null;
  const now = new Date();
  return coverage.set({ ...recordFor(coverage.get(), id), on: false, since: null, date: dateStrIn(now, zone), from, until, zone, note: (note ?? '').trim(), by, updatedAt: now });
}
export function clearWindow(id, by = id) {
  return coverage.set({ ...recordFor(coverage.get(), id), date: null, from: null, until: null, note: '', by, updatedAt: new Date() });
}

/** The window as instants: { start, end } or null when none is set. */
export function windowOf(rec) {
  if (!rec?.date || !rec.from || !rec.until) return null;
  const [y, m, d] = rec.date.split('-').map(Number);
  const [fh, fm] = rec.from.split(':').map(Number);
  const [uh, um] = rec.until.split(':').map(Number);
  if ([y, m, d, fh, fm, uh, um].some(Number.isNaN)) return null;
  const start = zonedDate(y, m, d, fh, fm, rec.zone);
  let end = zonedDate(y, m, d, uh, um, rec.zone);
  if (end <= start) end = new Date(end.getTime() + 864e5);
  return { start, end };
}

/**
 * What a person's record means right now.
 *   ops:         { state: 'on' | 'off', since }
 *   escalation:  { state: 'on' | 'soon' | 'off', start, end }  ('soon' = window set, not started yet)
 */
export function stateOf(person, rec, now = new Date()) {
  if (person.tier === 'ops') return rec.on ? { state: 'on', since: rec.since } : { state: 'off' };
  const w = windowOf(rec);
  if (!w || now >= w.end) return { state: 'off' };
  return { state: now >= w.start ? 'on' : 'soon', ...w };
}

/** A sensible default window: from the next quarter hour for three hours, on `zone`. */
export function defaultWindow(zone = ET_ZONE, now = new Date()) {
  const start = new Date(Math.ceil(now.getTime() / 9e5) * 9e5);
  const end = new Date(start.getTime() + 3 * 36e5);
  return { from: hhmmIn(start, zone), until: hhmmIn(end, zone), zone };
}

export { PH_ZONE };
