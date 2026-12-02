import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import { useAuth } from '../../context/AuthContext';
import {
  addDays, fmtDayMonth, fmtTime, isToday, isoWeek, minutesOf, weekDays, monthGrid,
  WEEKDAYS_LONG, fmtDate, isSameDay,
} from '../../utils/dates';
import { KINDS, HOURS } from '../../data/schedule';
import { useHospitable } from '../../services/hospitable';
import { useTurnoverState } from '../../data/turnoverStore';
import { PROPS } from '../../data/ops';
import { zoneOf, wallClock, placeOf } from '../../utils/zones';
import './Schedule.css';

const PX_PER_MIN = 1.5; // 90px per hour
const DAY_START = HOURS[0] * 60;

const EventsCtx = createContext([]);
const useEvents = () => useContext(EventsCtx);

const KIM = { id: 'kim', initials: 'KI', tone: 'pink' };
const addMin = (d, n) => new Date(d.getTime() + n * 60000);

/**
 * The week as Hospitable sees it: every accepted arrival and departure, and a
 * turnover clean between a checkout and the next check-in. Times are on the
 * home's own clock (Bethel for A22, Sedona for Samaya), like the content
 * calendar, because that is when the cleaner and the guest are there.
 */
function eventsFrom(reservations, turnovers) {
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

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function EventCard({ e, compact = false }) {
  const kind = KINDS[e.kind];
  const now = useNow();
  const active = isToday(e.start) && now >= e.start && now < e.end;
  const tone = e.mine ? 'yellow' : e.tone;
  return (
    <article className={`sch-card sch-card--${tone} ${compact ? 'sch-card--compact' : ''}`}>
      <div className="sch-card__top">
        <span className="sch-card__icon"><Icon name={kind.icon} size={13} /></span>
      </div>
      <div className="sch-card__title">{e.title}</div>
      <div className="sch-card__meta">{e.property.short} · {e.place}</div>
      {!compact && e.note && <div className="sch-card__meta">{e.note}</div>}
      <div className="sch-card__time">{fmtTime(e.start)} - {fmtTime(e.end)}</div>
      {!compact && e.people.length > 0 && (
        <div className="sch-card__people">
          <span className="sch-card__label">Participants</span>
          <div className="avatars">
            {e.people.map((p) => <span key={p.id} className={`avatar avatar--sm avatar--${p.tone}`}>{p.initials}</span>)}
          </div>
        </div>
      )}
      {e.status && <span className={`chip ${e.status === 'In progress' ? 'chip--pink' : e.status === 'Passed' ? 'chip--green' : 'chip--white'}`} style={{ marginTop: '0.3rem', alignSelf: 'flex-start' }}>{e.status}</span>}
      {active && !compact && <button type="button" className="btn btn--sm" style={{ marginTop: '0.4rem' }}>Open</button>}
    </article>
  );
}

/* ---------- Week view (reference image 2) ---------- */

function WeekView({ anchor, filter }) {
  const WEEK_EVENTS = useEvents();
  const now = useNow();
  const days = weekDays(anchor);
  const nowTop = (minutesOf(now) - DAY_START) * PX_PER_MIN;
  const showNow = days.some(isToday) && nowTop >= 0 && nowTop <= HOURS.length * 60 * PX_PER_MIN;

  const byDay = useMemo(
    () => days.map((d) => WEEK_EVENTS.filter((e) => isSameDay(e.start, d) && (filter === 'all' || (filter === 'mine' ? e.mine : e.property.id === filter)))),
    [days, filter, WEEK_EVENTS]
  );

  return (
    <div className="sch-week">
      <div className="sch-week__head">
        <div className="sch-week__corner">
          <span className="muted">W</span>
          <strong>{isoWeek(days[0])}</strong>
        </div>
        {days.map((d, i) => {
          const weekend = i >= 5;
          const empty = byDay[i].length === 0;
          return (
            <div key={d.toISOString()} className={`sch-day ${isToday(d) ? 'is-today' : ''} ${weekend && empty ? 'is-weekend-empty' : ''}`}>
              <span className="sch-day__name">{WEEKDAYS_LONG[i].slice(0, isToday(d) ? 3 : 7)}</span>
              <span className="sch-day__date">{fmtDayMonth(d)}</span>
            </div>
          );
        })}
      </div>

      <div className="sch-week__body" style={{ height: HOURS.length * 60 * PX_PER_MIN }}>
        <div className="sch-week__rail">
          {HOURS.map((h) => (
            <span key={h} className="sch-week__hour" style={{ top: (h * 60 - DAY_START) * PX_PER_MIN }}>{String(h).padStart(2, '0')}:00</span>
          ))}
          {showNow && <span className="sch-week__now-chip" style={{ top: nowTop }}>{fmtTime(now)}</span>}
        </div>

        {days.map((d, i) => (
          <div key={d.toISOString()} className={`sch-col ${i >= 5 ? 'sch-col--weekend' : ''}`}>
            {HOURS.map((h) => <span key={h} className="sch-col__line" style={{ top: (h * 60 - DAY_START) * PX_PER_MIN }} />)}
            {byDay[i].map((e) => {
              const top = (minutesOf(e.start) - DAY_START) * PX_PER_MIN;
              const height = Math.max(54, (minutesOf(e.end) - minutesOf(e.start)) * PX_PER_MIN - 4);
              return (
                <div key={e.id} className="sch-col__slot" style={{ top, height }}>
                  <EventCard e={e} compact={height < 90} />
                </div>
              );
            })}
          </div>
        ))}

        {showNow && <span className="sch-week__now" style={{ top: nowTop }} />}
      </div>
    </div>
  );
}

/* ---------- Day view ---------- */

function DayView({ anchor, filter }) {
  const WEEK_EVENTS = useEvents();
  const events = WEEK_EVENTS.filter((e) => isSameDay(e.start, anchor) && (filter === 'all' || (filter === 'mine' ? e.mine : e.property.id === filter))).sort((a, b) => a.start - b.start);
  return (
    <Panel tone="white" className="sch-dayview">
      <div className="sch-dayview__head">
        <strong>{anchor.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</strong>
        <span className="muted">{events.length} events</span>
      </div>
      {events.length === 0 && <div className="empty">Nothing scheduled for this day.</div>}
      <div className="sch-dayview__list">
        {events.map((e) => (
          <div key={e.id} className="sch-dayview__row">
            <span className="sch-dayview__time">{fmtTime(e.start)}<br /><span className="muted">{fmtTime(e.end)}</span></span>
            <EventCard e={e} />
          </div>
        ))}
      </div>
    </Panel>
  );
}

/* ---------- Month view ---------- */

function MonthView({ anchor, filter, onPick }) {
  const WEEK_EVENTS = useEvents();
  const rows = monthGrid(anchor);
  return (
    <Panel tone="white" flush className="sch-month">
      <div className="sch-month__head">
        {WEEKDAYS_LONG.map((w) => <span key={w}>{w.slice(0, 3)}</span>)}
      </div>
      {rows.map((row) => (
        <div key={row[0].toISOString()} className="sch-month__row">
          {row.map((d) => {
            const evs = WEEK_EVENTS.filter((e) => isSameDay(e.start, d) && (filter === 'all' || (filter === 'mine' ? e.mine : e.property.id === filter)));
            const outside = d.getMonth() !== anchor.getMonth();
            return (
              <button type="button" key={d.toISOString()} className={`sch-month__cell ${outside ? 'is-outside' : ''} ${isToday(d) ? 'is-today' : ''}`} onClick={() => onPick(d)}>
                <span className="sch-month__num">{d.getDate()}</span>
                <span className="sch-month__pills">
                  {evs.slice(0, 3).map((e) => (
                    <span key={e.id} className={`sch-month__pill sch-month__pill--${e.mine ? 'yellow' : e.tone}`}>{fmtTime(e.start)} {e.title}</span>
                  ))}
                  {evs.length > 3 && <span className="muted" style={{ fontSize: '0.62rem' }}>+{evs.length - 3} more</span>}
                </span>
              </button>
            );
          })}
        </div>
      ))}
    </Panel>
  );
}

/* ---------- Page ---------- */

function Schedule() {
  const { user } = useAuth();
  const h = useHospitable();
  const turnovers = useTurnoverState();
  const events = useMemo(() => eventsFrom(h.data?.reservations ?? [], turnovers), [h.data, turnovers]);
  const [view, setView] = useState('week');
  const [anchor, setAnchor] = useState(() => new Date());
  const [filter, setFilter] = useState('all');

  const move = (dir) => {
    if (view === 'day') setAnchor((a) => addDays(a, dir));
    else if (view === 'week') setAnchor((a) => addDays(a, 7 * dir));
    else setAnchor((a) => new Date(a.getFullYear(), a.getMonth() + dir, 1));
  };

  const days = weekDays(anchor);
  const rangeLabel =
    view === 'month'
      ? anchor.toLocaleDateString([], { month: 'long', year: 'numeric' })
      : view === 'day'
        ? anchor.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })
        : `${fmtDate(days[0])} – ${fmtDate(days[6])}`;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Stay up to date, {user?.name}</h1>
          <p className="page-head__lede">Every arrival, checkout and turnover clean from Hospitable, on each home&apos;s own clock. Yellow cards are the cleans; their stage comes from the Turnovers page.</p>
        </div>
        <div className="page-head__tools">
          <span className={`chip ${h.status === 'live' ? 'chip--green' : h.status === 'off' ? 'chip--white' : 'chip--yellow'}`}><span className={`dot ${h.status === 'live' ? 'dot--green dot--live' : ''}`} style={{ marginRight: 4 }} />{h.status === 'live' ? 'Hospitable live' : h.status === 'off' ? 'Hospitable not connected' : h.status === 'loading' ? 'Fetching…' : 'Hospitable not answering'}</span>
          <button type="button" className="btn btn--icon btn--light" aria-label="Refresh" onClick={() => h.reload()}><Icon name="refresh" size={15} /></button>
        </div>
      </div>

      <div className="sch-toolbar">
        <div className="hstack">
          <button type="button" className="btn btn--icon btn--light btn--sm" aria-label="Previous" onClick={() => move(-1)}><Icon name="chevronLeft" size={14} strokeWidth={2.4} /></button>
          <button type="button" className="btn btn--light btn--sm" onClick={() => setAnchor(new Date())}>Today</button>
          <button type="button" className="btn btn--icon btn--light btn--sm" aria-label="Next" onClick={() => move(1)}><Icon name="chevronRight" size={14} strokeWidth={2.4} /></button>
          <span className="chip chip--ink chip--lg" style={{ marginLeft: '0.25rem' }}>{rangeLabel} <Icon name="chevronDown" size={12} strokeWidth={2.5} /></span>
        </div>
        <div className="hstack">
          <select className="input select" style={{ width: 'auto', padding: '0.35rem 2rem 0.35rem 0.8rem', fontSize: '0.74rem' }} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter events">
            <option value="all">All homes</option>
            <option value="a22">Altitude 22</option>
            <option value="samaya">Samaya</option>
          </select>
          <div className="seg">
            {['day', 'week', 'month'].map((v) => (
              <button type="button" key={v} className={`seg__btn ${view === v ? 'is-active' : ''}`} onClick={() => setView(v)}>{v[0].toUpperCase() + v.slice(1)}</button>
            ))}
          </div>
        </div>
      </div>

      {h.status === 'off' && <div className="empty">Put HOSPITABLE_TOKEN in .env and restart the API; the week fills itself from the bookings.</div>}
      <EventsCtx.Provider value={events}>
        {view === 'week' && <WeekView anchor={anchor} filter={filter} />}
        {view === 'day' && <DayView anchor={anchor} filter={filter} />}
        {view === 'month' && <MonthView anchor={anchor} filter={filter} onPick={(d) => { setAnchor(d); setView('day'); }} />}
      </EventsCtx.Provider>

      <div className="sch-legend">
        {Object.entries(KINDS).filter(([k]) => ['arrival', 'departure', 'clean'].includes(k)).map(([k, v]) => (
          <span key={k} className="sch-legend__item"><span className={`sch-legend__swatch sch-legend__swatch--${v.tone}`} /><Icon name={v.icon} size={12} /> {v.label}</span>
        ))}
        <span className="sch-legend__item muted">Times on the home&apos;s clock: Bethel for A22, Sedona for Samaya</span>
      </div>
    </div>
  );
}

export default Schedule;
