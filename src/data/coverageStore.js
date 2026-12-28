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
import { PH_ZONE, ZONE_OF, dateStrIn, hhmmIn, partsIn, zonedDate } from '../utils/zones';

export const ET_ZONE = ZONE_OF.a22;

export const TIERS = {
  ops: { id: 'ops', label: 'Operations', sub: 'First call', hint: 'Guest messages, turnovers, the day-to-day. Clock in when you are at the desk.' },
  escalation: { id: 'escalation', label: 'Escalations', sub: 'Second call', hint: 'Backup when operations needs a decision. Mark the hours you can be reached.' },
};

/** Everyone who can take a shift. Divya has no PMS account, so the roster lives here, not in team.js. */
export const ROSTER = [
  { id: 'kim', name: 'Kim', initials: 'KI', tone: 'yellow', tier: 'ops', zone: PH_ZONE, place: 'Philippines' },
  { id: 'sean', name: 'Sean', initials: 'SE', tone: 'pink', tier: 'ops', zone: PH_ZONE, place: 'Philippines' },
  { id: 'divya', name: 'Divya', initials: 'DI', tone: 'lilac', tier: 'escalation', zone: 'America/Los_Angeles', place: 'Los Angeles' },
  // Yash is in India for the handover window (see HANDOVER below); whereFor() swaps his clock for those dates.
  { id: 'yash', name: 'Yash', initials: 'YA', tone: 'blue', tier: 'escalation', zone: 'America/Los_Angeles', place: 'Los Angeles' },
];
export const INDIA = { zone: 'Asia/Kolkata', place: 'India' };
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
 * The India trip handover SOP (Dec 27, 2026 to Jan 24, 2027) fixes the rota
 * on the Eastern clock, so the widget knows it without anyone pressing a button:
 *   Yash   8:30 PM to 12:30 PM ET, his awake hours in India (7 AM to 11 PM IST)
 *   Divya  12:30 PM to 8:30 PM ET, while Yash sleeps; all day on flight days
 *   Kim    8 AM to 5 PM ET, Sunday to Friday
 *   Sean   4 PM to midnight ET, Wednesday to Monday
 * Source: "SOP - A22 - India Trip Handover Plan & SOP Update Guide", sections 1, 2 and 8.
 */
export const HANDOVER = {
  title: 'India trip handover SOP',
  from: '2026-12-27',
  to: '2027-01-24',
  blackouts: new Set(['2026-12-27', '2026-12-28', '2026-12-29', '2027-01-23', '2027-01-24']),
  yash: { from: '20:30', until: '12:30' },
  divya: { from: '12:30', until: '20:30' },
  kim: { from: '08:00', until: '17:00', days: new Set(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']) },
  sean: { from: '16:00', until: '24:00', days: new Set(['Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon']) },
};

const DAY_MS = 864e5;
const inHandover = (ymd) => ymd >= HANDOVER.from && ymd <= HANDOVER.to;

/** Where a person is right now: { zone, place }. Yash is in India for the trip. */
export function whereFor(person, now = new Date()) {
  if (person.id === 'yash' && inHandover(dateStrIn(now, ET_ZONE))) return { ...INDIA, place: 'India (trip)' };
  return { zone: person.zone, place: person.place };
}
const atET = (ymd, hhmm) => {
  const [y, m, d] = ymd.split('-').map(Number);
  const [h, min] = hhmm.split(':').map(Number);
  return zonedDate(y, m, d, h, min, ET_ZONE);
};
const dayAfter = (ymd) => dateStrIn(new Date(atET(ymd, '12:00').getTime() + DAY_MS), ET_ZONE);
const dayBefore = (ymd) => dateStrIn(new Date(atET(ymd, '12:00').getTime() - DAY_MS), ET_ZONE);

/** The SOP blocks for `person` that start on the ET day `ymd`: [{ start, end, reason }]. */
function sopBlocks(person, ymd) {
  if (!inHandover(ymd)) return [];
  const flying = HANDOVER.blackouts.has(ymd);
  const next = dayAfter(ymd);
  switch (person.id) {
    case 'divya':
      return flying
        ? [{ start: atET(ymd, '00:00'), end: atET(next, '00:00'), reason: 'All day: flight blackout' }]
        : [{ start: atET(ymd, HANDOVER.divya.from), end: atET(ymd, HANDOVER.divya.until), reason: 'While Yash sleeps' }];
    case 'yash': {
      if (flying) return [];
      // Awake from 8:30 PM to 12:30 PM the next day, unless that day is a flight day.
      const end = HANDOVER.blackouts.has(next) || !inHandover(next) ? atET(next, '00:00') : atET(next, HANDOVER.yash.until);
      return [{ start: atET(ymd, HANDOVER.yash.from), end, reason: 'Awake hours in India' }];
    }
    case 'kim':
    case 'sean': {
      const plan = HANDOVER[person.id];
      if (!plan.days.has(partsIn(atET(ymd, '12:00'), ET_ZONE).weekday)) return [];
      const end = plan.until === '24:00' ? atET(next, '00:00') : atET(ymd, plan.until);
      return [{ start: atET(ymd, plan.from), end, reason: 'Shift' }];
    }
    default:
      return [];
  }
}

/**
 * The SOP block running or next up for `person` at `now`:
 * { state: 'on' | 'soon' | 'off', start, end, reason, source: 'sop' }.
 * 'off' with a start means the next block is known (a few days out at most).
 */
export function scheduleFor(person, now = new Date()) {
  const today = dateStrIn(now, ET_ZONE);
  let ymd = dayBefore(today);
  for (let i = 0; i < 5; i++) {
    for (const b of sopBlocks(person, ymd)) {
      if (now >= b.end) continue;
      if (now >= b.start) return { state: 'on', ...b, source: 'sop' };
      // Tomorrow's block is "soon"; anything further out is just "off, next at".
      return { state: dateStrIn(b.start, ET_ZONE) <= dayAfter(today) ? 'soon' : 'off', ...b, source: 'sop' };
    }
    ymd = dayAfter(ymd);
  }
  return { state: 'off', source: 'sop' };
}

/** The ops person's planned shift today (or the one running now), from the SOP; null outside the handover. */
export const shiftFor = (person, now = new Date()) => (person.tier === 'ops' ? scheduleFor(person, now) : null);

/**
 * What a person's record means right now.
 *   ops:         { state: 'on' | 'off', since }               (the clock-in switch)
 *   escalation:  { state: 'on' | 'soon' | 'off', start, end, reason, source }
 *                A window someone typed wins while it lasts; otherwise the SOP rota.
 */
export function stateOf(person, rec, now = new Date()) {
  if (person.tier === 'ops') return rec.on ? { state: 'on', since: rec.since } : { state: 'off' };
  const w = windowOf(rec);
  if (w && now < w.end) return { state: now >= w.start ? 'on' : 'soon', ...w, source: 'manual' };
  return scheduleFor(person, now);
}

/** A sensible default window: from the next quarter hour for three hours, on `zone`. */
export function defaultWindow(zone = ET_ZONE, now = new Date()) {
  const start = new Date(Math.ceil(now.getTime() / 9e5) * 9e5);
  const end = new Date(start.getTime() + 3 * 36e5);
  return { from: hhmmIn(start, zone), until: hhmmIn(end, zone), zone };
}

export { PH_ZONE };
