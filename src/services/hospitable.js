/**
 * Hospitable snapshot for the browser: properties with their live state and
 * headline numbers, plus the reservations around today. Fetched once per
 * five minutes through the Node API (which holds the token) and shared by
 * every component through useHospitable(). Falls back to the sample data in
 * src/data when the API is down or a home is not in Hospitable yet.
 */
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { stateFor as sampleStateFor, nextArrival as sampleNextArrival } from '../data/live';
import { PROPERTIES } from '../data/pms';
import { apiUrl, apiOfflineHint } from './apiBase';

const REFRESH_MS = 300000;

let state = { status: 'idle', note: '', data: null, fetchedAt: null, enabled: null };
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());
let timer = null;
let loading = null;

function set(patch) {
  state = { ...state, ...patch };
  emit();
}

export async function loadHospitable(force = false) {
  if (loading) return loading;
  if (state.status === 'idle') set({ status: 'loading' });
  loading = (async () => {
    try {
      const r = await fetch(apiUrl(`/api/hospitable/snapshot${force ? '?force=1' : ''}`), { signal: AbortSignal.timeout(45000) });
      const body = await r.json().catch(() => ({}));
      if (r.status === 503 && body.enabled === false) {
        set({ status: 'off', note: body.error, enabled: false });
        return;
      }
      if (!r.ok) {
        set({ status: state.data ? 'live' : 'error', note: body.error ?? `Hospitable request failed (${r.status}).`, enabled: true });
        return;
      }
      set({ status: 'live', note: body.stale ? `Showing the last good snapshot: ${body.stale}` : '', data: body, fetchedAt: new Date(body.fetchedAt), enabled: true });
    } catch (err) {
      set({ status: state.data ? 'live' : 'error', note: err.name === 'TimeoutError' ? 'Hospitable is slow to answer.' : apiOfflineHint, enabled: state.enabled });
    } finally {
      loading = null;
    }
  })();
  return loading;
}

function subscribe(l) {
  listeners.add(l);
  if (listeners.size === 1) {
    loadHospitable();
    timer = setInterval(() => loadHospitable(), REFRESH_MS);
  }
  return () => {
    listeners.delete(l);
    if (listeners.size === 0 && timer) { clearInterval(timer); timer = null; }
  };
}
const get = () => state;

/** { status: 'idle'|'loading'|'live'|'error'|'off', note, data, fetchedAt, enabled, reload } */
export function useHospitable() {
  const s = useSyncExternalStore(subscribe, get, get);
  return useMemo(() => ({ ...s, reload: () => loadHospitable(true) }), [s]);
}

/** Every PMS home with live numbers where Hospitable has them, sample otherwise. */
export function useHomesLive() {
  const h = useHospitable();
  return useMemo(() => {
    const byLocal = Object.fromEntries((h.data?.properties ?? []).filter((p) => p.localId).map((p) => [p.localId, p]));
    const homes = Object.fromEntries(PROPERTIES.map((p) => {
      const hp = byLocal[p.id];
      if (hp) {
        return [p.id, {
          source: 'hospitable',
          live: hp.live,
          occupancy30: hp.occupancy30,
          revenueMtd: hp.revenueMtd,
          bookedNights30: hp.bookedNights30,
          next: hp.nextArrival ? { checkIn: new Date(hp.nextArrival.checkIn ?? `${hp.nextArrival.arrival}T16:00:00`), guests: hp.nextArrival.guests, guest: hp.nextArrival.guest, nights: hp.nextArrival.nights } : null,
          hospitable: hp,
        }];
      }
      const sampleNext = sampleNextArrival(p.id);
      if (h.status === 'loading' || h.status === 'idle') {
        return [p.id, { source: 'loading', live: { tone: 'muted', label: 'Loading…', detail: 'asking Hospitable' }, occupancy30: null, revenueMtd: null, next: null, hospitable: null }];
      }
      return [p.id, {
        source: h.status === 'live' ? 'missing' : 'sample',
        live: h.status === 'live' ? { tone: 'muted', label: 'No listing', detail: 'not in Hospitable yet' } : sampleStateFor(p.id),
        occupancy30: h.status === 'live' ? null : p.occupancy30,
        revenueMtd: h.status === 'live' ? null : p.revenueMtd,
        next: h.status === 'live' ? null : sampleNext ? { checkIn: sampleNext.checkIn, guests: sampleNext.guests } : null,
        hospitable: null,
      }];
    }));
    return { homes, status: h.status, note: h.note, fetchedAt: h.fetchedAt, reload: h.reload, reservations: h.data?.reservations ?? [] };
  }, [h]);
}

/** One home. */
export function useHomeLive(id) {
  const all = useHomesLive();
  return { ...all.homes[id], status: all.status, note: all.note, fetchedAt: all.fetchedAt };
}

const DAY = 86400000;
const iso = (d) => d.toISOString().slice(0, 10);
const addD = (s, n) => iso(new Date(new Date(`${s}T00:00:00Z`).getTime() + n * DAY));
const weekday = (s) => new Date(`${s}T00:00:00Z`).getUTCDay(); // 0 Sun .. 6 Sat

/**
 * Nights with nobody in the house for one property over the next `days`,
 * from accepted reservations. A gap is { start, end (last open night),
 * nights, weekend (covers a Fri or Sat night), soon (starts within 14 days) }.
 */
export function openGaps(reservations, propertyId, { from = iso(new Date()), days = 90, minNights = 1 } = {}) {
  const booked = new Set();
  reservations.filter((r) => r.accepted && r.propertyId === propertyId && r.arrival && r.departure).forEach((r) => {
    for (let d = r.arrival; d < r.departure; d = addD(d, 1)) booked.add(d);
  });
  const gaps = [];
  let run = null;
  for (let i = 0; i < days; i += 1) {
    const d = addD(from, i);
    if (booked.has(d)) {
      if (run) { gaps.push(run); run = null; }
    } else if (run) {
      run.end = d;
      run.nights += 1;
      run.weekend = run.weekend || weekday(d) === 5 || weekday(d) === 6;
    } else {
      run = { start: d, end: d, nights: 1, weekend: weekday(d) === 5 || weekday(d) === 6 };
    }
  }
  if (run) gaps.push(run);
  const horizon = addD(from, days);
  return {
    booked,
    gaps: gaps.filter((g) => g.nights >= minNights).map((g) => ({ ...g, soon: g.start < addD(from, 14) })),
    openNights: gaps.reduce((s, g) => s + g.nights, 0),
    horizon,
  };
}

/** Open dates per home that Hospitable knows about: { a22: { gaps, booked, openNights, horizon, name } }. */
export function useOpenDates(days = 90) {
  const h = useHospitable();
  return useMemo(() => {
    const out = {};
    (h.data?.properties ?? []).filter((p) => p.localId).forEach((p) => {
      out[p.localId] = { name: p.name, ...openGaps(h.data.reservations, p.id, { from: p.today, days }) };
    });
    return { byHome: out, status: h.status, fetchedAt: h.fetchedAt };
  }, [h, days]);
}

/** Keeps the snapshot warm on pages that only read it on demand. */
export function useHospitableWarm() {
  useEffect(() => { loadHospitable(); }, []);
}
