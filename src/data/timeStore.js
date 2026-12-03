/**
 * Timesheet: who is on shift, how long they worked, what they did, what it earned.
 *
 * One record per shift, shared through Firestore (`shifts`) with the local
 * fallback from store.js. A shift is open while `outAt` is null. Breaks are
 * `breaks: [{ id, startAt, endAt }]` on the shift; a break with no `endAt` is
 * the one running now, and no break time is paid or counted. Times are
 * instants; the team works from the Philippines, so a shift belongs to the
 * PH calendar day it started on (`day`, "YYYY-MM-DD").
 *
 * Hourly rates live in a one-document `payRates` collection so a CEO can change
 * them from the page. Sean's rate is $5 an hour (2026-12-02).
 */
import { createStore, newId } from './store';
import { PH_ZONE, dateStrIn, partsIn, zonedDate } from '../utils/zones';

const toISO = (d) => (d instanceof Date ? d.toISOString() : d ?? null);
const toDate = (v) => (v ? new Date(v) : null);

const serialize = (s) => ({
  ...s,
  inAt: toISO(s.inAt),
  outAt: toISO(s.outAt),
  tasks: (s.tasks ?? []).map((t) => ({ ...t, at: toISO(t.at) })),
  breaks: (s.breaks ?? []).map((b) => ({ ...b, startAt: toISO(b.startAt), endAt: toISO(b.endAt) })),
});
const hydrate = (s) => ({
  ...s,
  inAt: toDate(s.inAt),
  outAt: toDate(s.outAt),
  tasks: (s.tasks ?? []).map((t) => ({ ...t, at: toDate(t.at) })),
  breaks: (s.breaks ?? []).map((b) => ({ ...b, startAt: toDate(b.startAt), endAt: toDate(b.endAt) })),
  note: s.note ?? '',
});
const newestFirst = (a, b) => (b.inAt?.getTime() ?? 0) - (a.inAt?.getTime() ?? 0);

export const shifts = createStore({ col: 'shifts', key: 'nirvana:shifts', version: 1, hydrate, serialize, sort: newestFirst });

export const useShifts = shifts.use;
export const useShiftSync = shifts.useSync;
export const shiftSnapshot = shifts.get;
export const restoreShifts = shifts.replaceAll;
export const removeShift = shifts.remove;

/* ---------- rates ---------- */

export const DEFAULT_RATES = { sean: 5 };

export const rates = createStore({ col: 'payRates', key: 'nirvana:pay-rates', version: 1 });

/** { personId: usdPerHour }. Defaults are used until a CEO saves a rate. */
export function useRates() {
  const list = rates.use();
  const saved = list.find((r) => r.id === 'rates');
  return { ...DEFAULT_RATES, ...(saved?.byPerson ?? {}) };
}
export function rateFor(ratesMap, personId) {
  const v = ratesMap?.[personId];
  return typeof v === 'number' && v >= 0 ? v : null;
}
export function setRate(personId, usdPerHour, by) {
  const current = rates.get().find((r) => r.id === 'rates');
  const byPerson = { ...(current?.byPerson ?? {}) };
  if (usdPerHour === null || usdPerHour === '' || Number.isNaN(Number(usdPerHour))) delete byPerson[personId];
  else byPerson[personId] = Number(usdPerHour);
  return rates.set({ id: 'rates', byPerson, updatedBy: by ?? null, updatedAt: new Date().toISOString() });
}

/* ---------- shifts ---------- */

export const phDay = (date) => dateStrIn(date, PH_ZONE);

/** The instant the Philippine day holding `now` started. */
export function phDayStart(now = new Date()) {
  const p = partsIn(now, PH_ZONE);
  return zonedDate(p.y, p.m, p.d, 0, 0, PH_ZONE);
}

/** The person's open shift, if any. */
export function openShiftFor(list, personId) {
  return list.find((s) => s.person === personId && !s.outAt) ?? null;
}

export function clockIn(personId) {
  const now = new Date();
  if (openShiftFor(shifts.get(), personId)) return null;
  return shifts.set({ id: newId('S'), person: personId, inAt: now, outAt: null, day: phDay(now), tasks: [], note: '' });
}

export function clockOut(shiftId) {
  const now = new Date();
  // timing out while on a break ends the break at the same instant
  return shifts.update(shiftId, (s) => (s.outAt ? {} : { outAt: now, breaks: (s.breaks ?? []).map((b) => (b.endAt ? b : { ...b, endAt: now })) }));
}

/* ---------- breaks ---------- */

/** The running break on a shift, if any. */
export const openBreak = (s) => (s?.breaks ?? []).find((b) => !b.endAt) ?? null;
export const isPaused = (s) => Boolean(s && !s.outAt && openBreak(s));

export function pauseShift(shiftId) {
  return shifts.update(shiftId, (s) => (s.outAt || openBreak(s) ? {} : { breaks: [...(s.breaks ?? []), { id: newId('b'), startAt: new Date(), endAt: null }] }));
}

export function resumeShift(shiftId) {
  const now = new Date();
  return shifts.update(shiftId, (s) => (openBreak(s) ? { breaks: s.breaks.map((b) => (b.endAt ? b : { ...b, endAt: now })) } : {}));
}

/** Milliseconds of break time inside [from, to). The running break runs to `now`. */
export function breakMsBetween(s, from, to, now = new Date()) {
  return (s.breaks ?? []).reduce((sum, b) => {
    const a = Math.max(b.startAt?.getTime() ?? 0, from);
    const z = Math.min((b.endAt ?? now).getTime(), to);
    return sum + Math.max(0, z - a);
  }, 0);
}
export const breakMs = (s, now = new Date()) => breakMsBetween(s, 0, Infinity, now);

/** Log a line on a shift: a work category (src/data/workCategories.js) and an optional note. `text` stays the readable form for tables and CSV. */
export function addShiftTask(shiftId, text, category = null) {
  const body = text.trim();
  if (!body) return null;
  return shifts.update(shiftId, (s) => ({ tasks: [...(s.tasks ?? []), { id: newId('t'), text: body.slice(0, 300), at: new Date(), category }] }));
}

export function removeShiftTask(shiftId, taskId) {
  return shifts.update(shiftId, (s) => ({ tasks: (s.tasks ?? []).filter((t) => t.id !== taskId) }));
}

export function setShiftNote(shiftId, note) {
  return shifts.update(shiftId, { note: note.slice(0, 1000) });
}

/** Fix the in / out instants of a shift (forgotten clock-outs). Keeps the day on the in time. */
export function setShiftTimes(shiftId, inAt, outAt) {
  return shifts.update(shiftId, { inAt, outAt: outAt ?? null, day: phDay(inAt), edited: true });
}

/** A past shift entered by hand (someone forgot to clock in). */
export function addManualShift(personId, inAt, outAt, note = '') {
  return shifts.set({ id: newId('S'), person: personId, inAt, outAt, day: phDay(inAt), tasks: [], note, edited: true });
}

export function clearShifts() {
  shifts.replaceAll([]);
}

/* ---------- maths ---------- */

export const MS_HOUR = 3600000;

/** A shift longer than this is probably a forgotten clock-out. */
export const LONG_SHIFT_HOURS = 14;

/** Milliseconds of `s` that fall inside [from, to). Open shifts run to `now`. */
export function shiftMsBetween(s, from, to, now = new Date()) {
  const start = s.inAt?.getTime() ?? 0;
  const end = (s.outAt ?? now).getTime();
  const a = Math.max(start, from.getTime());
  const b = Math.min(end, to.getTime());
  if (b <= a) return 0;
  return Math.max(0, b - a - breakMsBetween(s, a, b, now));
}

/** Hours worked on a shift, breaks taken out. */
export const shiftHours = (s, now = new Date()) => Math.max(0, ((s.outAt ?? now).getTime() - s.inAt.getTime() - breakMs(s, now)) / MS_HOUR);

export const hoursBetween = (list, from, to, now = new Date()) => list.reduce((sum, s) => sum + shiftMsBetween(s, from, to, now), 0) / MS_HOUR;

export const isLongShift = (s, now = new Date()) => !s.outAt && shiftHours(s, now) > LONG_SHIFT_HOURS;

/** "7h 32m" / "0h 04m". Rounds down to the minute. */
export function fmtHours(h) {
  const mins = Math.floor(h * 60 + 1e-6);
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
}

/** "7:32:08" for the running clock. */
export function fmtElapsed(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

/** Earnings for a span of hours at a rate; null when there is no rate. */
export const earned = (hours, rate) => (rate === null || rate === undefined ? null : Math.round(hours * rate * 100) / 100);
