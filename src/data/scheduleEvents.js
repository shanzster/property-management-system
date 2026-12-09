/**
 * The schedule as Hospitable sees it: every accepted arrival and departure,
 * and a turnover clean between a checkout and the next check-in. Times are on
 * the home's own clock (Bethel for A22, Sedona for Samaya), like the content
 * calendar, because that is when the cleaner and the guest are there.
 * Shared by the Operations schedule and the CEO home's rail. Nothing here is
 * invented: with no Hospitable token there are no events.
 */
import { useMemo } from 'react';
import { PROPS } from './ops';
import { useTurnoverState } from './turnoverStore';
import { useHospitable } from '../services/hospitable';
import { zoneOf, wallClock, placeOf } from '../utils/zones';

const KIM = { id: 'kim', initials: 'KI', tone: 'pink' };
const addMin = (d, n) => new Date(d.getTime() + n * 60000);

export function eventsFrom(reservations, turnovers) {
  const out = [];
  const accepted = reservations.filter((r) => r.accepted && r.arrival && r.departure);
  accepted.forEach((r) => {
    const p = PROPS[r.localId] ?? { id: r.localId ?? 'home', short: 'Home' };
    const tz = zoneOf(r.localId ?? 'a22');
    const checkIn = wallClock(r.checkIn ? new Date(r.checkIn) : new Date(`${r.arrival}T16:00:00`), tz);
    const checkOut = wallClock(r.checkOut ? new Date(r.checkOut) : new Date(`${r.departure}T10:00:00`), tz);
    out.push({ id: `arr-${r.id}`, kind: 'arrival', title: `${r.guest} arrives`, property: p, place: placeOf(r.localId ?? 'a22'), note: `${r.guests ?? '?'} guests · ${r.platform ?? 'direct'}`, start: checkIn, end: addMin(checkIn, 30), people: [KIM], mine: false, tone: 'beige' });
    out.push({ id: `dep-${r.id}`, kind: 'departure', title: `${r.guest} checks out`, property: p, place: placeOf(r.localId ?? 'a22'), note: `${r.guests ?? '?'} guests`, start: checkOut, end: addMin(checkOut, 30), people: [KIM], mine: false, tone: 'beige' });
    const next = accepted.filter((x) => x.propertyId === r.propertyId && x.id !== r.id && x.arrival >= r.departure).sort((a, b) => a.arrival.localeCompare(b.arrival))[0];
    const st = turnovers.find((t) => t.id === r.id);
    const sameDay = next && next.arrival === r.departure;
    const cleanEnd = sameDay ? addMin(wallClock(next.checkIn ? new Date(next.checkIn) : new Date(`${next.arrival}T16:00:00`), tz), -60) : addMin(checkOut, 210);
    out.push({ id: `cln-${r.id}`, kind: 'clean', title: `Turnover clean${sameDay ? ' · same-day' : ''}`, property: p, place: placeOf(r.localId ?? 'a22'), note: next ? `before ${next.guest}` : 'no arrival booked yet', start: addMin(checkOut, 30), end: cleanEnd > addMin(checkOut, 60) ? cleanEnd : addMin(checkOut, 180), people: [], mine: true, tone: 'yellow', status: st?.stage === 'passed' ? 'Passed' : st?.stage === 'cleaning' || st?.stage === 'inspection' ? 'In progress' : null });
  });
  return out.sort((a, b) => a.start - b.start);
}

/** Every event Hospitable and the turnover board know about, live. */
export function useScheduleEvents() {
  const h = useHospitable();
  const turnovers = useTurnoverState();
  return useMemo(() => eventsFrom(h.data?.reservations ?? [], turnovers), [h.data, turnovers]);
}
