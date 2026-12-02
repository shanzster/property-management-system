/**
 * Turnovers come from Hospitable: every accepted departure is a turnover, and
 * the next arrival at that home says who it is for. What the PMS adds is the
 * stage (scheduled → cleaning → inspection → passed) and a note, kept per
 * reservation in Firestore (`turnovers`). Nothing here is invented: with no
 * Hospitable token there are no turnovers.
 */
import { createStore } from './store';
import { TURNOVER_STAGES } from './ops';

export const turnoverState = createStore({ col: 'turnovers', key: 'nirvana:turnovers', version: 1 });
export const useTurnoverState = turnoverState.use;

export const STAGE_IDS = TURNOVER_STAGES.map((s) => s.id);

export function setTurnoverStage(resId, stage, by = null) {
  if (!STAGE_IDS.includes(stage)) return null;
  const cur = turnoverState.get().find((t) => t.id === resId);
  const stamps = { ...(cur?.stamps ?? {}), [stage]: new Date().toISOString() };
  return turnoverState.set({ ...(cur ?? { id: resId }), id: resId, stage, stamps, by, updatedAt: new Date().toISOString() });
}

export function setTurnoverNote(resId, note) {
  const cur = turnoverState.get().find((t) => t.id === resId) ?? { id: resId, stage: 'scheduled', stamps: {} };
  return turnoverState.set({ ...cur, note: note.slice(0, 400), updatedAt: new Date().toISOString() });
}

const addDays = (s, n) => { const d = new Date(`${s}T12:00:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

/**
 * Build the turnover list from live reservations: departures from `back` days
 * ago to `ahead` days out, with the next arrival at the same home.
 */
export function turnoversFrom(reservations, state, { today = new Date().toISOString().slice(0, 10), back = 2, ahead = 10 } = {}) {
  const from = addDays(today, -back); const to = addDays(today, ahead);
  const accepted = reservations.filter((r) => r.accepted && r.arrival && r.departure);
  return accepted
    .filter((r) => r.departure >= from && r.departure <= to)
    .map((r) => {
      const next = accepted.filter((x) => x.propertyId === r.propertyId && x.id !== r.id && x.arrival >= r.departure).sort((a, b) => a.arrival.localeCompare(b.arrival))[0] ?? null;
      const st = state.find((t) => t.id === r.id);
      const sameDay = next?.arrival === r.departure;
      return {
        id: r.id,
        code: r.code,
        localId: r.localId,
        date: r.departure,
        guest: r.guest,
        guests: r.guests,
        checkOut: r.checkOut ?? null,
        next: next ? { guest: next.guest, guests: next.guests, arrival: next.arrival, checkIn: next.checkIn ?? null, sameDay } : null,
        stage: st?.stage ?? (r.departure < today ? 'scheduled' : 'scheduled'),
        stamps: st?.stamps ?? {},
        note: st?.note ?? '',
        isToday: r.departure === today,
        isPast: r.departure < today,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}
