/**
 * What each home is doing right now, derived from the ops sample data.
 * Used by the status strip, the dashboard home tiles and the Globe page.
 */
import { RESERVATIONS, TURNOVERS, TODAY_BOARD, TURNOVER_STAGES } from './ops';
import { isToday } from '../utils/dates';
import { fmtShort } from '../utils/format';

export function stateFor(id) {
  const turnover = TURNOVERS.find((t) => t.property === id && isToday(t.date) && t.stage !== 'passed');
  const arrival = TODAY_BOARD.arrivals.find((a) => a.property === id);
  const departure = TODAY_BOARD.departures.find((a) => a.property === id);
  const stay = RESERVATIONS.find((r) => r.property === id && r.status === 'in-stay');
  if (turnover) {
    const stage = TURNOVER_STAGES.find((s) => s.id === turnover.stage)?.label.toLowerCase() ?? turnover.stage;
    return { tone: 'yellow', label: `Turnover · ${stage}`, detail: arrival ? `arrival ${arrival.time}` : turnover.window };
  }
  if (departure) return { tone: 'yellow', label: `Departing ${departure.time}`, detail: `${departure.guests} guests` };
  if (arrival) return { tone: 'blue', label: `Arriving ${arrival.time}`, detail: `${arrival.guests} guests` };
  if (stay) return { tone: 'green', label: 'Occupied', detail: `${stay.guests} guests` };
  const next = nextArrival(id);
  return { tone: 'muted', label: 'Vacant', detail: next ? `next ${fmtShort(next.checkIn)}` : 'no bookings' };
}

/** The next upcoming reservation for a home, or undefined. */
export function nextArrival(id) {
  return RESERVATIONS.filter((r) => r.property === id && r.status === 'upcoming').sort((a, b) => a.checkIn - b.checkIn)[0];
}
