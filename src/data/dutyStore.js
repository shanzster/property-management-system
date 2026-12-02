/**
 * Ticks against Kim's duties, shared through Firestore (`dutyLog`). One record
 * per person, duty and period: a daily duty is ticked per Philippine day, a
 * weekly one per ISO week, a monthly one per month, a seasonal one per season
 * (the May 1 and October 1 checklists). Untick deletes the record.
 */
import { createStore } from './store';
import { PH_ZONE, dateStrIn, partsIn } from '../utils/zones';

export const dutyLog = createStore({ col: 'dutyLog', key: 'nirvana:duty-log', version: 1 });
export const useDutyLog = dutyLog.use;

function isoWeekKey(y, m, d) {
  const date = new Date(Date.UTC(y, m - 1, d));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const start = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((date - start) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** The period key a duty is ticked against right now, on Philippine time. */
export function periodFor(freq, now = new Date()) {
  const p = partsIn(now, PH_ZONE);
  switch (freq) {
    case 'daily': return dateStrIn(now, PH_ZONE);
    case 'weekly': return isoWeekKey(p.y, p.m, p.d);
    case 'monthly': return `${p.y}-${String(p.m).padStart(2, '0')}`;
    case 'seasonal': return p.m >= 10 ? `${p.y}-oct` : p.m >= 5 ? `${p.y}-may` : `${p.y - 1}-oct`;
    default: return null;
  }
}

/** A readable name for the current period of a rhythm. */
export function periodLabel(freq, now = new Date()) {
  const p = partsIn(now, PH_ZONE);
  const month = new Date(p.y, p.m - 1, 1).toLocaleDateString([], { month: 'long' });
  switch (freq) {
    case 'daily': return now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric', timeZone: PH_ZONE });
    case 'weekly': return `week ${periodFor('weekly', now).split('-W')[1]}`;
    case 'monthly': return month;
    case 'seasonal': return periodFor('seasonal', now).endsWith('oct') ? 'the October 1 checklist' : 'the May 1 checklist';
    default: return '';
  }
}

export const dutyKey = (person, dutyId, period) => `${person}:${dutyId}:${period}`;

export function isDone(log, person, dutyId, period) {
  return log.some((r) => r.id === dutyKey(person, dutyId, period));
}

export function toggleDuty(person, duty, period, by = null) {
  if (!period) return;
  const id = dutyKey(person, duty.id, period);
  if (dutyLog.get().some((r) => r.id === id)) dutyLog.remove(id);
  else dutyLog.set({ id, person, duty: duty.id, freq: duty.freq, period, doneAt: new Date().toISOString(), by });
}
