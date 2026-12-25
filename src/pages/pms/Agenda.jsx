import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import { useAuth } from '../../context/AuthContext';
import { useNow } from '../../hooks/useNow';
import { addMonths, monthGrid, WEEKDAYS_MED } from '../../utils/dates';
import { PH_ZONE, ZONE_OF, dateStrIn, fmtDateIn, fmtTimeIn, zoneLabel, zoneOf, zonedDate, partsIn } from '../../utils/zones';
import { useHospitable } from '../../services/hospitable';
import { PROPS } from '../../data/social';
import { KINDS, KIND_LIST, useAgenda, useAgendaSync, addEntry, updateEntry, removeEntry } from '../../data/agendaStore';
import './Agenda.css';

/**
 * Agenda: one month calendar shared by Sean and the CEOs. Sean writes the
 * entries, Yash and Khush read them, and the Hospitable stays sit on the same
 * grid so a call never lands on a check-in. Three clocks matter here: the
 * team's (Philippines) and the two homes' (Bethel ET, Sedona MST). Every time is
 * stored on the clock it was entered in and shown with its PH equivalent; the
 * grid itself can be read on any of the three, and the day boundary moves with
 * it (a 10 PM Bethel call is an 11 AM call the next morning in Manila).
 */

const CLOCKS = [
  { tz: PH_ZONE, label: 'PH', place: 'Manila' },
  { tz: ZONE_OF.a22, label: 'ET', place: 'Bethel' },
  { tz: ZONE_OF.samaya, label: 'MST', place: 'Sedona' },
];
const HOME_TONE = { a22: 'yellow', samaya: 'pink' };
const HOMES = ['a22', 'samaya'];
const DAY = 86400000;

/** How a home's day reads on the grid: a check-in, a check-out, both (turnover), a night in the middle, or nothing. */
const roleOf = (s) => (!s ? null : s.in && s.out ? 'turn' : s.in ? 'in' : s.stay ? 'stay' : s.out ? 'out' : null);

const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const noon = (key) => new Date(`${key}T12:00:00`);
const addKey = (key, n) => keyOf(new Date(noon(key).getTime() + n * DAY));
const fmtKey = (key, opts = { weekday: 'long', month: 'long', day: 'numeric' }) => noon(key).toLocaleDateString([], opts);
const shortTime = (date, tz) => fmtTimeIn(date, tz).replace(':00', '').replace(' AM', 'a').replace(' PM', 'p').toLowerCase();

/** "10:00 PM PH" or, when the Philippines is on another day, "Fri 11:00 AM PH". */
function clockIn(date, tz, relativeTo) {
  const t = `${fmtTimeIn(date, tz)} ${zoneLabel(tz)}`;
  if (relativeTo && dateStrIn(date, tz) !== dateStrIn(date, relativeTo)) return `${fmtDateIn(date, tz, { weekday: 'short' })} ${t}`;
  return t;
}

/** The entry's time on its own clock, then PH, then the clock the grid is on when that is a third one. */
function whenOf(e, viewZone) {
  if (!e.start) return 'All day';
  const span = (tz) => (e.end ? `${fmtTimeIn(e.start, tz)} – ${fmtTimeIn(e.end, tz)} ${zoneLabel(tz)}` : clockIn(e.start, tz, e.zone));
  const parts = [span(e.zone)];
  if (e.zone !== PH_ZONE) parts.push(e.end ? span(PH_ZONE) : clockIn(e.start, PH_ZONE, e.zone));
  if (viewZone !== e.zone && viewZone !== PH_ZONE) parts.push(e.end ? span(viewZone) : clockIn(e.start, viewZone, e.zone));
  return parts.join(' · ');
}

/** The instant a guest checks in or out: Hospitable's timestamp when it has one, else the home's house rule on the home's clock. */
function stayInstant(r, prop, which) {
  const raw = which === 'in' ? r.checkIn : r.checkOut;
  if (raw) { const d = new Date(raw); if (!Number.isNaN(d.getTime())) return d; }
  const rule = which === 'in' ? prop?.checkin : prop?.checkout;
  const m = /^(\d{2}):(\d{2})/.exec(rule ?? '');
  const [y, mo, d] = (which === 'in' ? r.arrival : r.departure).split('-').map(Number);
  return zonedDate(y, mo, d, m ? Number(m[1]) : which === 'in' ? 16 : 11, m ? Number(m[2]) : 0, zoneOf(r.localId) ?? prop?.tz ?? ZONE_OF.a22);
}

/* ---------- Live clocks ---------- */

function Clocks({ now }) {
  return (
    <div className="ag-clocks" title="The three clocks the team lives on. Daylight saving in Bethel moves on its own; Sedona never shifts.">
      {CLOCKS.map((c) => {
        const p = partsIn(now, c.tz);
        return (
          <span key={c.tz} className="ag-clock">
            <span className="ag-clock__place">{c.place}</span>
            <strong>{fmtTimeIn(now, c.tz)}</strong>
            <span className="ag-clock__day">{p.weekday} · {c.label}</span>
          </span>
        );
      })}
    </div>
  );
}

/* ---------- Month grid ---------- */

function Cell({ day, dayKey, outside, isToday, picked, stays, entries, viewZone, onPick }) {
  return (
    <button type="button" className={`ag-cell ${outside ? 'is-outside' : ''} ${isToday ? 'is-today' : ''} ${picked ? 'is-picked' : ''}`} onClick={() => onPick(dayKey)}>
      <span className="ag-cell__num">{day}</span>
      <span className="ag-cell__stays">
        {HOMES.map((home) => {
          const s = stays[home];
          const role = roleOf(s);
          if (!role) return <span key={home} className="ag-stay ag-stay--none" />;
          const r = s.in ?? s.stay ?? s.out;
          const label = role === 'in' || role === 'turn' ? `${PROPS[home].short} · ${s.in.guest}` : role === 'out' ? `${PROPS[home].short} out` : '';
          return (
            <span key={home} className={`ag-stay ag-stay--${HOME_TONE[home]} ag-stay--${role}`} title={`${PROPS[home].name}: ${r.guest}, ${r.guests ?? '?'} guests, ${r.arrival} → ${r.departure}`}>
              {label && <span className="ag-stay__label">{label}</span>}
            </span>
          );
        })}
      </span>
      <span className="ag-cell__items">
        {entries.slice(0, 3).map((e) => (
          <span key={e.id} className={`ag-pill ag-pill--${KINDS[e.kind].tone}`} title={`${e.title} · ${whenOf(e, viewZone)}`}>
            {e.start && <span className="ag-pill__time">{shortTime(e.start, viewZone)}</span>}
            <span className="ag-pill__title">{e.title}</span>
          </span>
        ))}
        {entries.length > 3 && <span className="ag-cell__more">+{entries.length - 3} more</span>}
      </span>
    </button>
  );
}

/* ---------- Entry form (Sean only) ---------- */

function EntryForm({ initial, onSave, onCancel, onDelete }) {
  const [f, setF] = useState(initial);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const ok = f.title.trim() && f.date;
  return (
    <form
      className="ag-form"
      onSubmit={(e) => { e.preventDefault(); if (ok) onSave({ ...f, time: f.allDay ? null : f.time || null, endTime: f.allDay || !f.endTime ? null : f.endTime }); }}
    >
      <div className="field">
        <label className="field__label" htmlFor="ag-title">What</label>
        <input id="ag-title" className="input" value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="Call with Yash, Klaviyo send, shoot day at A22…" autoFocus />
      </div>
      <div className="ag-form__row">
        <div className="field">
          <label className="field__label" htmlFor="ag-date">Date</label>
          <input id="ag-date" type="date" className="input" value={f.date} onChange={(e) => set('date', e.target.value)} />
        </div>
        <div className="field">
          <span className="field__label">Clock</span>
          <select className="input" value={f.zone} onChange={(e) => set('zone', e.target.value)} disabled={f.allDay} title="The clock the time below is read on. Everyone else sees it converted.">
            {CLOCKS.map((c) => <option key={c.tz} value={c.tz}>{c.place} ({c.label})</option>)}
          </select>
        </div>
      </div>
      <button type="button" className={`check ${f.allDay ? 'is-on' : ''}`} onClick={() => set('allDay', !f.allDay)}>
        <span className="check__box">{f.allDay && <Icon name="check" size={11} strokeWidth={3} />}</span>
        <span className="check__label">All day</span>
      </button>
      {!f.allDay && (
        <div className="ag-form__row">
          <div className="field">
            <label className="field__label" htmlFor="ag-time">Starts</label>
            <input id="ag-time" type="time" className="input" value={f.time} onChange={(e) => set('time', e.target.value)} />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="ag-end">Ends <span className="muted">(optional)</span></label>
            <input id="ag-end" type="time" className="input" value={f.endTime} onChange={(e) => set('endTime', e.target.value)} />
          </div>
        </div>
      )}
      <div className="ag-form__row">
        <div className="field">
          <span className="field__label">Type</span>
          <select className="input" value={f.kind} onChange={(e) => set('kind', e.target.value)}>
            {KIND_LIST.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
        </div>
        <div className="field">
          <span className="field__label">Home</span>
          <select className="input" value={f.property ?? ''} onChange={(e) => set('property', e.target.value || null)}>
            <option value="">Neither</option>
            {HOMES.map((h) => <option key={h} value={h}>{PROPS[h].name}</option>)}
          </select>
        </div>
      </div>
      <div className="field">
        <label className="field__label" htmlFor="ag-note">Note <span className="muted">(optional)</span></label>
        <textarea id="ag-note" className="input ag-textarea" rows={3} value={f.note} onChange={(e) => set('note', e.target.value)} placeholder="Link, agenda points, who else is on." />
      </div>
      <div className="ag-form__actions">
        {onDelete && <button type="button" className="btn btn--ghost btn--sm ag-danger" onClick={onDelete}>Delete</button>}
        <span style={{ flex: 1 }} />
        <button type="button" className="btn btn--light btn--sm" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn btn--sm" disabled={!ok}>{initial.id ? 'Save' : 'Add'}</button>
      </div>
    </form>
  );
}

const blankForm = (date) => ({ title: '', date, allDay: false, time: '09:00', endTime: '', zone: PH_ZONE, property: null, kind: 'meeting', note: '' });
const formOf = (e) => ({ id: e.id, title: e.title, date: e.date, allDay: !e.time, time: e.time ?? '09:00', endTime: e.endTime ?? '', zone: e.zone, property: e.property, kind: e.kind, note: e.note ?? '' });

/* ---------- Day drawer ---------- */

function DayDrawer({ dayKey, stays, entries, props, viewZone, canEdit, me, onClose, openForm, setOpenForm }) {
  const [editing, setEditing] = useState(null);
  useEffect(() => { setEditing(null); }, [dayKey]);

  const save = (f) => {
    const data = { title: f.title, date: f.date, time: f.time, endTime: f.endTime, zone: f.zone, property: f.property, kind: f.kind, note: f.note };
    if (f.id) updateEntry(f.id, data); else addEntry({ ...data, createdBy: me?.name ?? null });
    setEditing(null); setOpenForm(false);
  };

  return (
    <>
      <button type="button" className="drawer-scrim" aria-label="Close" onClick={onClose} />
      <aside className="drawer ag-drawer">
        <div className="drawer__head">
          <div>
            <div className="eyebrow">{dayKey === dateStrIn(new Date(), viewZone) ? 'Today' : fmtKey(dayKey, { weekday: 'long' })} · on {CLOCKS.find((c) => c.tz === viewZone)?.place} time</div>
            <div className="drawer__title">{fmtKey(dayKey, { month: 'long', day: 'numeric', year: 'numeric' })}</div>
          </div>
          <button type="button" className="btn btn--icon btn--light btn--sm" onClick={onClose} aria-label="Close"><Icon name="x" size={14} /></button>
        </div>
        <div className="drawer__body">
          <section>
            <div className="ag-sect"><span className="eyebrow">Stays</span><Link to="/pms/bookings" className="ag-sect__link">Bookings <Icon name="chevronRight" size={11} /></Link></div>
            {stays.length === 0 && <div className="muted ag-empty">{props.status === 'live' ? 'Nobody arriving, leaving or in the house.' : props.status === 'off' || props.status === 'error' ? 'Hospitable is not connected: no stays shown.' : 'Asking Hospitable…'}</div>}
            <div className="ag-list">
              {stays.map(({ r, role, nightNo, total }) => {
                const home = r.localId;
                const hz = zoneOf(home) ?? props.byLocal[home]?.tz ?? ZONE_OF.a22;
                const inAt = stayInstant(r, props.byLocal[home], 'in');
                const outAt = stayInstant(r, props.byLocal[home], 'out');
                return (
                  <div key={`${r.id}-${role}`} className={`ag-row ag-row--${HOME_TONE[home] ?? 'blue'}`}>
                    <div className="ag-row__side"><span className={`chip chip--${HOME_TONE[home] ?? 'white'}`}>{PROPS[home]?.short ?? r.propertyName}</span></div>
                    <div className="ag-row__main">
                      <div className="ag-row__title">{r.guest} <span className="muted">· {r.guests ?? '?'} guests · {r.nights ?? total} night{(r.nights ?? total) === 1 ? '' : 's'}</span></div>
                      {(role === 'in' || role === 'turn') && <div className="ag-row__when"><Icon name="logIn" size={12} /> Check-in {clockIn(inAt, hz)} · {clockIn(inAt, PH_ZONE, hz)}</div>}
                      {(role === 'out' || role === 'turn') && <div className="ag-row__when"><Icon name="logOutDoor" size={12} /> Check-out {clockIn(outAt, hz)} · {clockIn(outAt, PH_ZONE, hz)}</div>}
                      {role === 'stay' && <div className="ag-row__when"><Icon name="bed" size={12} /> Night {nightNo} of {total} · out {fmtKey(r.departure, { weekday: 'short', month: 'short', day: 'numeric' })}</div>}
                      {r.platform && <div className="muted ag-row__meta">{r.platform}</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section>
            <div className="ag-sect"><span className="eyebrow">Agenda</span>{canEdit && !openForm && !editing && <button type="button" className="btn btn--sm" onClick={() => setOpenForm(true)}><Icon name="plus" size={12} /> Add</button>}</div>
            {openForm && canEdit && <EntryForm initial={blankForm(dayKey)} onSave={save} onCancel={() => setOpenForm(false)} />}
            {entries.length === 0 && !openForm && <div className="muted ag-empty">{canEdit ? 'Nothing planned. Add something.' : 'Nothing from Sean on this day.'}</div>}
            <div className="ag-list">
              {entries.map((e) => (
                editing === e.id
                  ? <EntryForm key={e.id} initial={formOf(e)} onSave={save} onCancel={() => setEditing(null)} onDelete={() => { if (window.confirm(`Delete "${e.title}"?`)) { removeEntry(e.id); setEditing(null); } }} />
                  : (
                    <div key={e.id} className={`ag-row ag-row--${KINDS[e.kind].tone}`}>
                      <div className="ag-row__side"><span className={`ag-kind ag-kind--${KINDS[e.kind].tone}`}><Icon name={KINDS[e.kind].icon} size={13} /></span></div>
                      <div className="ag-row__main">
                        <div className="ag-row__title">{e.title}</div>
                        <div className="ag-row__when"><Icon name="clock" size={12} /> {whenOf(e, viewZone)}</div>
                        <div className="ag-row__chips">
                          <span className="chip chip--ghost">{KINDS[e.kind].label}</span>
                          {e.property && <span className={`chip chip--${HOME_TONE[e.property]}`}>{PROPS[e.property]?.short}</span>}
                          {e.createdBy && <span className="muted ag-row__meta">by {e.createdBy}</span>}
                        </div>
                        {e.note && <div className="ag-row__note">{e.note}</div>}
                      </div>
                      {canEdit && <button type="button" className="btn btn--icon btn--light btn--sm" onClick={() => { setOpenForm(false); setEditing(e.id); }} aria-label="Edit"><Icon name="edit" size={13} /></button>}
                    </div>
                  )
              ))}
            </div>
          </section>
        </div>
      </aside>
    </>
  );
}

/* ---------- Page ---------- */

function Agenda() {
  const { user } = useAuth();
  const canEdit = user?.role === 'marketing';
  const now = useNow(30000);
  const h = useHospitable();
  const entries = useAgenda();
  const sync = useAgendaSync();
  const [viewZone, setViewZone] = useState(PH_ZONE);
  const [anchor, setAnchor] = useState(() => noon(dateStrIn(new Date(), PH_ZONE)));
  const [picked, setPicked] = useState(null);
  const [openForm, setOpenForm] = useState(false);

  const todayKey = dateStrIn(now, viewZone);
  const rows = useMemo(() => monthGrid(anchor), [anchor]);
  const gridStart = keyOf(rows[0][0]);
  const gridEnd = addKey(keyOf(rows[5][6]), 1);

  useEffect(() => {
    if (!picked) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') { setPicked(null); setOpenForm(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picked]);

  // Hospitable: which home has whom on which night, keyed by the home's own calendar date.
  const props = useMemo(() => ({ status: h.status, byLocal: Object.fromEntries((h.data?.properties ?? []).filter((p) => p.localId).map((p) => [p.localId, p])) }), [h]);
  const stayDays = useMemo(() => {
    const map = {}; // key -> { a22: { in, out, stay, nightNo }, samaya: ... }
    const slot = (key, home) => ((map[key] ??= {})[home] ??= { in: null, out: null, stay: null, nightNo: 0 });
    (h.data?.reservations ?? []).filter((r) => r.accepted && r.localId && r.arrival && r.departure).forEach((r) => {
      let n = 0;
      for (let d = r.arrival; d < r.departure; d = addKey(d, 1)) {
        n += 1;
        const cell = slot(d, r.localId);
        if (d === r.arrival) cell.in = r; else cell.stay = r;
        cell.nightNo = n;
      }
      slot(r.departure, r.localId).out = r;
    });
    return map;
  }, [h]);

  // Agenda entries placed on the clock the grid is read on.
  const entryDays = useMemo(() => {
    const map = {};
    entries.forEach((e) => { const k = e.start ? dateStrIn(e.start, viewZone) : e.date; (map[k] ??= []).push(e); });
    Object.values(map).forEach((list) => list.sort((a, b) => (a.start?.getTime() ?? 0) - (b.start?.getTime() ?? 0)));
    return map;
  }, [entries, viewZone]);

  const nights = (r) => Math.max(1, Math.round((noon(r.departure) - noon(r.arrival)) / DAY));
  /** The stays touching one day, check-outs first: [{ r, role: 'out'|'in'|'stay', nightNo, total }]. */
  const staysOn = (key) => {
    const cell = stayDays[key] ?? {};
    return HOMES.filter((home) => cell[home]).flatMap((home) => {
      const s = cell[home];
      const out = [];
      if (s.out) out.push({ r: s.out, role: 'out', total: nights(s.out) });
      if (s.in) out.push({ r: s.in, role: 'in', total: nights(s.in) });
      else if (s.stay) out.push({ r: s.stay, role: 'stay', nightNo: s.nightNo, total: nights(s.stay) });
      return out;
    });
  };

  // The side list: the next fourteen days, arrivals and departures and Sean's entries together.
  const upcoming = useMemo(() => {
    const out = [];
    for (let i = 0; i < 14; i += 1) {
      const k = addKey(todayKey, i);
      const items = [
        ...staysOn(k).filter((s) => s.role !== 'stay').map((s) => ({ kind: 'stay', key: k, s, at: stayInstant(s.r, props.byLocal[s.r.localId], s.role) })),
        ...(entryDays[k] ?? []).map((e) => ({ kind: 'entry', key: k, e, at: e.start })),
      ].sort((a, b) => (a.at?.getTime() ?? 0) - (b.at?.getTime() ?? 0));
      if (items.length) out.push({ key: k, items });
    }
    return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayKey, stayDays, entryDays, props]);

  const monthLabel = anchor.toLocaleDateString([], { month: 'long', year: 'numeric' });
  const monthEntries = entries.filter((e) => { const k = e.start ? dateStrIn(e.start, viewZone) : e.date; return k >= gridStart && k < gridEnd && k.slice(0, 7) === keyOf(anchor).slice(0, 7); }).length;
  const monthArrivals = Object.entries(stayDays).filter(([k]) => k.slice(0, 7) === keyOf(anchor).slice(0, 7)).reduce((s, [, cell]) => s + Object.values(cell).filter((x) => x?.in).length, 0);

  return (
    <div className="page ag">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Agenda</h1>
          <p className="page-head__lede">{canEdit ? 'Your month, as Yash and Khush see it. Add calls, deadlines and shoot days; the Hospitable stays sit on the same grid so nothing lands on a check-in.' : 'Sean\'s month and the Hospitable stays on one grid. Read-only: what Sean adds shows up here as he types it.'}</p>
        </div>
        <div className="page-head__tools">
          <Clocks now={now} />
          <button type="button" className="btn btn--light" onClick={() => h.reload()} disabled={h.status === 'loading'}><Icon name="refresh" size={14} /> {h.status === 'loading' ? 'Syncing…' : 'Sync Hospitable'}</button>
          {canEdit && <button type="button" className="btn" onClick={() => { setPicked(todayKey); setOpenForm(true); }}><Icon name="plus" size={14} /> New entry</button>}
        </div>
      </div>

      {sync.mode === 'firebase' && sync.status !== 'live' && sync.note && <div className="muted ag-note">{sync.note}</div>}
      {sync.mode === 'local' && <div className="muted ag-note">Firebase is not configured on this browser, so this agenda is only saved here. Yash will not see it until it is.</div>}

      <div className="ag-toolbar">
        <div className="ag-toolbar__nav">
          <button type="button" className="btn btn--icon btn--light btn--sm" onClick={() => setAnchor((a) => addMonths(a, -1))} aria-label="Previous month"><Icon name="chevronLeft" size={14} /></button>
          <button type="button" className="btn btn--light btn--sm" onClick={() => setAnchor(noon(dateStrIn(new Date(), viewZone)))}>Today</button>
          <button type="button" className="btn btn--icon btn--light btn--sm" onClick={() => setAnchor((a) => addMonths(a, 1))} aria-label="Next month"><Icon name="chevronRight" size={14} /></button>
          <strong className="ag-toolbar__range">{monthLabel}</strong>
          <span className="muted ag-toolbar__hint">{monthEntries} entr{monthEntries === 1 ? 'y' : 'ies'} · {monthArrivals} arrival{monthArrivals === 1 ? '' : 's'}</span>
        </div>
        <div className="ag-toolbar__right">
          <span className="muted ag-toolbar__hint">Read the days on</span>
          <div className="seg seg--white" role="tablist" aria-label="Clock">
            {CLOCKS.map((c) => <button key={c.tz} type="button" role="tab" aria-selected={viewZone === c.tz} className={`seg__btn ${viewZone === c.tz ? 'is-active' : ''}`} onClick={() => setViewZone(c.tz)} title={`Place every timed entry on the ${c.place} day it falls on`}>{c.place} {c.label}</button>)}
          </div>
        </div>
      </div>

      <div className="ag-layout">
        <Panel tone="white" flush className="ag-month">
          <div className="ag-month__head">{WEEKDAYS_MED.map((w) => <span key={w}>{w}</span>)}</div>
          {rows.map((row) => (
            <div key={row[0].toISOString()} className="ag-month__row">
              {row.map((d) => {
                const k = keyOf(d);
                return <Cell key={k} day={d.getDate()} dayKey={k} outside={d.getMonth() !== anchor.getMonth()} isToday={k === todayKey} picked={picked === k} stays={stayDays[k] ?? {}} entries={entryDays[k] ?? []} viewZone={viewZone} onPick={(key) => { setPicked(key); setOpenForm(false); }} />;
              })}
            </div>
          ))}
          <div className="ag-legend">
            <span className="ag-legend__item"><span className="ag-legend__bar ag-legend__bar--yellow" /> Altitude 22 stay</span>
            <span className="ag-legend__item"><span className="ag-legend__bar ag-legend__bar--pink" /> Samaya stay</span>
            {KIND_LIST.map((k) => <span key={k.id} className="ag-legend__item"><span className={`dot dot--${k.tone}`} /> {k.label}</span>)}
            <span className="muted ag-legend__note">Stays follow the home&apos;s own calendar; entries move with the clock you pick above.</span>
          </div>
        </Panel>

        <Panel tone="beige" title="Next two weeks" sub={`From today on ${CLOCKS.find((c) => c.tz === viewZone)?.place} time`} className="ag-side">
          {upcoming.length === 0 && <div className="muted ag-empty">{h.status === 'live' ? 'Nothing on the books and nothing planned.' : 'No entries planned. Stays appear once Hospitable answers.'}</div>}
          <div className="ag-up">
            {upcoming.map((day) => (
              <div key={day.key} className="ag-up__day">
                <button type="button" className={`ag-up__date ${day.key === todayKey ? 'is-today' : ''}`} onClick={() => { setPicked(day.key); setOpenForm(false); }}>{day.key === todayKey ? 'Today' : day.key === addKey(todayKey, 1) ? 'Tomorrow' : fmtKey(day.key, { weekday: 'short', month: 'short', day: 'numeric' })}</button>
                {day.items.map((it, i) => (
                  it.kind === 'stay'
                    ? (
                      <button type="button" key={`${it.s.r.id}-${it.s.role}-${i}`} className="ag-up__item" onClick={() => setPicked(day.key)}>
                        <span className={`dot dot--${HOME_TONE[it.s.r.localId] ?? 'blue'}`} />
                        <span className="ag-up__text"><strong>{it.s.role === 'in' ? 'Check-in' : 'Check-out'}</strong> {PROPS[it.s.r.localId]?.short} · {it.s.r.guest}</span>
                        <span className="ag-up__time">{it.at ? clockIn(it.at, PH_ZONE, zoneOf(it.s.r.localId)) : ''}</span>
                      </button>
                    )
                    : (
                      <button type="button" key={it.e.id} className="ag-up__item" onClick={() => setPicked(day.key)}>
                        <span className={`dot dot--${KINDS[it.e.kind].tone}`} />
                        <span className="ag-up__text">{it.e.title}{it.e.property ? <span className="muted"> · {PROPS[it.e.property]?.short}</span> : null}</span>
                        <span className="ag-up__time">{it.at ? clockIn(it.at, PH_ZONE, it.e.zone) : 'All day'}</span>
                      </button>
                    )
                ))}
              </div>
            ))}
          </div>
        </Panel>
      </div>

      {picked && (
        <DayDrawer
          dayKey={picked}
          stays={staysOn(picked)}
          entries={entryDays[picked] ?? []}
          props={props}
          viewZone={viewZone}
          canEdit={canEdit}
          me={user}
          onClose={() => { setPicked(null); setOpenForm(false); }}
          openForm={openForm}
          setOpenForm={setOpenForm}
        />
      )}
    </div>
  );
}

export default Agenda;
