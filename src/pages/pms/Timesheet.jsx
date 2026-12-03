import { useEffect, useState } from 'react';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import ShiftCard from '../../components/pms/ShiftCard/ShiftCard';
import { useNow } from '../../hooks/useNow';
import { useAuth } from '../../context/AuthContext';
import { TEAM, MEMBER, memberFor } from '../../data/team';
import { Link } from 'react-router-dom';
import { useTasks, toggleTask } from '../../data/taskStore';
import {
  useShifts, useShiftSync, useRates, rateFor, setRate, openShiftFor,
  addShiftTask, removeShiftTask, setShiftNote, setShiftTimes, addManualShift, removeShift,
  shiftSnapshot, restoreShifts, clearShifts,
  shiftHours, hoursBetween, isLongShift, fmtHours, earned, phDay, phDayStart, MS_HOUR, breakMs, openBreak,
} from '../../data/timeStore';
import { PH_ZONE, fmtTimeIn, fmtDateIn, hhmmIn, dateStrIn, zonedDate, partsIn } from '../../utils/zones';
import { money } from '../../utils/format';
import './Timesheet.css';

const STAFF = TEAM.filter((m) => m.role !== 'ceo');
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/* ---------- Philippine calendar maths (instants) ---------- */

const dayStartOf = (y, m, d) => zonedDate(y, m, d, 0, 0, PH_ZONE);
const addPhDays = (start, n) => { const p = partsIn(start, PH_ZONE); return dayStartOf(p.y, p.m, p.d + n); };

/** Monday 00:00 PH of the week holding `now`. */
function phWeekStart(now) {
  const p = partsIn(now, PH_ZONE);
  const dow = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday);
  return dayStartOf(p.y, p.m, p.d - (dow < 0 ? 0 : dow));
}

/** The semi-monthly pay period (1st–15th, 16th–end) holding `now`: { from, to, label }. */
function phPeriod(now) {
  const p = partsIn(now, PH_ZONE);
  const first = p.d <= 15;
  const from = dayStartOf(p.y, p.m, first ? 1 : 16);
  const to = first ? dayStartOf(p.y, p.m, 16) : dayStartOf(p.y, p.m + 1, 1);
  const last = new Date(to.getTime() - 1);
  return { from, to, label: `${fmtDateIn(from, PH_ZONE, { month: 'short', day: 'numeric' })} – ${fmtDateIn(last, PH_ZONE, { day: 'numeric' })}` };
}

function phMonth(now) {
  const p = partsIn(now, PH_ZONE);
  return { from: dayStartOf(p.y, p.m, 1), to: dayStartOf(p.y, p.m + 1, 1), label: fmtDateIn(now, PH_ZONE, { month: 'long', year: 'numeric' }) };
}

/* ---------- drawer: fix or add a shift ---------- */

function ShiftDrawer({ shift, person, onClose, onSave }) {
  const now = new Date();
  const [form, setForm] = useState(() => ({
    date: shift ? dateStrIn(shift.inAt, PH_ZONE) : dateStrIn(now, PH_ZONE),
    inAt: shift ? hhmmIn(shift.inAt, PH_ZONE) : '09:00',
    outAt: shift?.outAt ? hhmmIn(shift.outAt, PH_ZONE) : shift ? '' : '17:00',
    note: shift?.note ?? '',
  }));
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const toInstant = (hhmm) => {
    if (!hhmm) return null;
    const [y, m, d] = form.date.split('-').map(Number);
    const [h, min] = hhmm.split(':').map(Number);
    return zonedDate(y, m, d, h, min, PH_ZONE);
  };
  const inAt = toInstant(form.inAt);
  let outAt = toInstant(form.outAt);
  if (inAt && outAt && outAt <= inAt) outAt = new Date(outAt.getTime() + 24 * MS_HOUR); // past midnight
  const hours = inAt && outAt ? (outAt - inAt) / MS_HOUR : null;
  const valid = Boolean(form.date && inAt) && (shift ? true : Boolean(outAt)) && (hours === null || hours <= 24);

  return (
    <>
      <button type="button" className="drawer-scrim" aria-label="Close" onClick={onClose} />
      <aside className="drawer" aria-label={shift ? 'Fix shift times' : 'Add a past shift'}>
        <div className="drawer__head">
          <div>
            <h2 className="drawer__title">{shift ? 'Fix shift times' : 'Add a past shift'}</h2>
            <div className="muted" style={{ fontSize: '0.74rem' }}>{person.name} · Philippine time</div>
          </div>
          <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        <form className="drawer__body" onSubmit={(e) => { e.preventDefault(); if (valid) onSave({ inAt, outAt, note: form.note }); }}>
          <label className="ts-field"><span className="eyebrow">Date (PH)</span><input className="input" type="date" value={form.date} onChange={set('date')} /></label>
          <div className="grid-2">
            <label className="ts-field"><span className="eyebrow">Time in</span><input className="input" type="time" value={form.inAt} onChange={set('inAt')} /></label>
            <label className="ts-field"><span className="eyebrow">Time out</span><input className="input" type="time" value={form.outAt} onChange={set('outAt')} />{shift && !form.outAt && <span className="muted" style={{ fontSize: '0.7rem' }}>Leave empty to keep the shift running.</span>}</label>
          </div>
          <label className="ts-field"><span className="eyebrow">Note</span><textarea className="input ts-textarea" rows={3} value={form.note} onChange={set('note')} placeholder="Why the fix, or what the day was about" /></label>
          <div className="block">
            <div className="block__label">Hours</div>
            <div className="block__value">{hours === null ? 'Still running' : hours > 24 ? 'More than a day, check the times' : fmtHours(hours)}{outAt && inAt && dateStrIn(outAt, PH_ZONE) !== form.date ? ' · ends the next day' : ''}</div>
          </div>
          <div className="drawer__foot" style={{ padding: 0, borderTop: 0 }}>
            <button type="button" className="btn btn--light" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn" disabled={!valid}>{shift ? 'Save times' : 'Add shift'}</button>
          </div>
        </form>
      </aside>
    </>
  );
}

/* ---------- pieces ---------- */

function Person({ id }) {
  const p = MEMBER[id] ?? { name: id, initials: id.slice(0, 2).toUpperCase(), tone: 'beige' };
  return <span className="hstack" style={{ gap: '0.4rem' }}><span className={`avatar avatar--sm avatar--${p.tone}`}>{p.initials}</span>{p.name}</span>;
}

function Money({ value }) {
  if (value === null) return <span className="muted">—</span>;
  return <>{money(value, 2)}</>;
}

/**
 * The task lines for one shift. A line is picked from the person's tasks on the
 * Tasks page (open ones first, then the ones ticked off today), never typed, so
 * the pipeline stays Tasks -> shift -> pay. Picking an open task ticks it off.
 */
function ShiftTasks({ shift, canEdit, options, onToast }) {
  const [pick, setPick] = useState('');
  const logged = new Set((shift.tasks ?? []).map((t) => t.taskId ?? t.text.toLowerCase()));
  const fresh = options.filter((t) => !logged.has(t.id) && !logged.has(t.title.toLowerCase()));
  const open = fresh.filter((t) => t.status === 'open');
  const done = fresh.filter((t) => t.status !== 'open');
  const add = (task) => {
    const s = addShiftTask(shift.id, task.title, task.id);
    if (!s) return;
    if (task.status === 'open') toggleTask(task.id);
    setPick('');
    onToast(task.status === 'open' ? `Logged “${task.title}” and ticked it off in Tasks.` : `Logged “${task.title}”.`);
  };
  const submit = (e) => { e.preventDefault(); const t = fresh.find((x) => x.id === pick); if (t) add(t); };
  return (
    <div className="ts-tasks">
      {(shift.tasks ?? []).length === 0 && <div className="muted" style={{ fontSize: '0.78rem' }}>Nothing logged for this shift yet.</div>}
      <ul className="ts-tasks__list">
        {(shift.tasks ?? []).map((t, i) => (
          <li key={t.id} className="ts-task">
            <span className="ts-task__n">{i + 1}</span>
            <span className="ts-task__text">{t.text}</span>
            <span className="ts-task__at muted">{t.at ? fmtTimeIn(t.at, PH_ZONE) : ''}</span>
            {canEdit && <button type="button" className="btn btn--icon btn--light btn--sm" aria-label="Remove" onClick={() => { removeShiftTask(shift.id, t.id); onToast('Removed.'); }}><Icon name="x" size={11} strokeWidth={2.4} /></button>}
          </li>
        ))}
      </ul>
      {canEdit && fresh.length > 0 && (
        <>
          <form className="ts-tasks__add" onSubmit={submit}>
            <select className="input" value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Pick a task you worked on">
              <option value="">Pick a task you worked on…</option>
              {open.length > 0 && <optgroup label="Open">{open.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</optgroup>}
              {done.length > 0 && <optgroup label="Ticked off today">{done.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</optgroup>}
            </select>
            <button type="submit" className="btn btn--sm" disabled={!pick}><Icon name="plus" size={12} strokeWidth={2.6} /> Log</button>
          </form>
          {open.length > 0 && (
            <div className="ts-suggest">
              <span className="eyebrow" style={{ color: 'var(--cc-muted)' }}>Or tap one</span>
              <div className="hstack" style={{ gap: '0.35rem' }}>
                {open.slice(0, 6).map((t) => <button type="button" key={t.id} className="chip chip--white ts-suggest__chip" onClick={() => add(t)}>+ {t.title}</button>)}
              </div>
            </div>
          )}
        </>
      )}
      {canEdit && fresh.length === 0 && (
        <div className="muted" style={{ fontSize: '0.76rem' }}>
          {options.length === 0 ? 'No tasks are assigned to you yet.' : 'Every task of yours is logged on this shift.'} Add what you are working on in <Link to="/pms/tasks" className="link">Tasks</Link>, then pick it here.
        </div>
      )}
    </div>
  );
}

function WeekBars({ list, weekStart, now, rate }) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const from = addPhDays(weekStart, i);
    const to = addPhDays(weekStart, i + 1);
    return { label: WEEKDAYS[i], from, hours: hoursBetween(list, from, to, now), today: from <= now && now < to, future: from > now };
  });
  const max = Math.max(8, ...days.map((d) => d.hours));
  const total = days.reduce((s, d) => s + d.hours, 0);
  return (
    <>
      <div className="ts-week">
        {days.map((d) => (
          <div key={d.label} className={`ts-day ${d.today ? 'is-today' : ''} ${d.future ? 'is-future' : ''}`}>
            <span className="ts-day__hours tabular">{d.hours > 0 ? d.hours.toFixed(1) : ''}</span>
            <span className="ts-day__bar"><span className="ts-day__fill" style={{ height: `${Math.max(d.hours > 0 ? 6 : 0, (d.hours / max) * 100)}%` }} /></span>
            <span className="ts-day__label">{d.label}</span>
          </div>
        ))}
      </div>
      <div className="spread" style={{ marginTop: '0.6rem', fontSize: '0.8rem' }}>
        <span><strong className="tabular">{fmtHours(total)}</strong> <span className="muted">this week</span></span>
        {rate !== null && <span><strong className="tabular"><Money value={earned(total, rate)} /></strong> <span className="muted">earned</span></span>}
      </div>
    </>
  );
}

/* ---------- page ---------- */

function Timesheet() {
  const { user } = useAuth();
  const me = memberFor(user);
  const ceo = user?.role === 'ceo';
  const [who, setWho] = useState(ceo ? 'team' : me.id);
  const [range, setRange] = useState('period');
  const [drawer, setDrawer] = useState(null); // { shift } | { add: true }
  const [toast, setToast] = useState(null);
  const [rateDraft, setRateDraft] = useState(null);

  const all = useShifts();
  const sync = useShiftSync();
  const rates = useRates();
  const tasks = useTasks();
  const anyOpen = all.some((s) => !s.outAt);
  const now = useNow(anyOpen ? 1000 : 30000);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  const notify = (text, undo) => setToast({ text, undo, key: Date.now() });

  const person = who === 'team' ? null : (MEMBER[who] ?? me);
  const canEdit = (s) => ceo || s.person === me.id;
  const dayStart = phDayStart(now);
  const weekStart = phWeekStart(now);
  const period = phPeriod(now);
  const month = phMonth(now);
  const today = phDay(now);

  const mine = person ? all.filter((s) => s.person === person.id) : all.filter((s) => STAFF.some((m) => m.id === s.person));
  const span = range === 'period' ? period : range === 'month' ? month : range === 'week' ? { from: weekStart, to: addPhDays(weekStart, 7), label: 'this week' } : null;
  const history = span ? mine.filter((s) => (s.outAt ?? now) > span.from && s.inAt < span.to) : mine;

  const rate = person ? rateFor(rates, person.id) : null;
  const sums = (list, r) => {
    const t = hoursBetween(list, dayStart, now, now);
    const w = hoursBetween(list, weekStart, now, now);
    const p = hoursBetween(list, period.from, period.to, now);
    const m = hoursBetween(list, month.from, month.to, now);
    return { today: t, week: w, period: p, month: m, earnedToday: earned(t, r), earnedWeek: earned(w, r), earnedPeriod: earned(p, r), earnedMonth: earned(m, r) };
  };
  const totals = sums(mine, rate);

  // The shift that takes task lines: the open one, else the latest one today.
  const current = person ? (openShiftFor(mine, person.id) ?? mine.find((s) => s.day === today) ?? null) : null;
  // What a shift line can be picked from: the person's open tasks, then the ones ticked off today.
  const pickable = person
    ? tasks.filter((t) => t.assignee === person.id && (t.status === 'open' || (t.doneAt && phDay(t.doneAt) === today))).sort((a, b) => (a.status === b.status ? 0 : a.status === 'open' ? -1 : 1))
    : [];

  const saveDrawer = ({ inAt, outAt, note }) => {
    const before = shiftSnapshot();
    if (drawer.shift) {
      setShiftTimes(drawer.shift.id, inAt, outAt);
      if (note !== drawer.shift.note) setShiftNote(drawer.shift.id, note);
      notify('Shift times saved.', () => restoreShifts(before));
    } else {
      addManualShift(person?.id ?? me.id, inAt, outAt, note);
      notify(`Added a ${fmtHours((outAt - inAt) / MS_HOUR)} shift on ${fmtDateIn(inAt, PH_ZONE)}.`, () => restoreShifts(before));
    }
    setDrawer(null);
  };
  const remove = (s) => {
    const before = shiftSnapshot();
    removeShift(s.id);
    notify(`Deleted the ${fmtDateIn(s.inAt, PH_ZONE)} shift.`, () => restoreShifts(before));
  };

  const exportCsv = () => {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['Person', 'Date (PH)', 'Time in', 'Time out', 'Hours worked', 'Breaks', 'Break time (h)', 'Rate', 'Earned', 'Tasks', 'Note']];
    history.slice().reverse().forEach((s) => {
      const h = shiftHours(s, now);
      const r = rateFor(rates, s.person);
      rows.push([MEMBER[s.person]?.name ?? s.person, s.day, hhmmIn(s.inAt, PH_ZONE), s.outAt ? hhmmIn(s.outAt, PH_ZONE) : 'running', h.toFixed(2), (s.breaks ?? []).map((b) => `${hhmmIn(b.startAt, PH_ZONE)}-${b.endAt ? hhmmIn(b.endAt, PH_ZONE) : 'running'}`).join(' '), (breakMs(s, now) / MS_HOUR).toFixed(2), r ?? '', earned(h, r) ?? '', (s.tasks ?? []).map((t) => t.text).join('; '), s.note]);
    });
    const blob = new Blob([rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `timesheet-${person?.id ?? 'team'}-${span ? span.label.replace(/[^a-z0-9]+/gi, '-').toLowerCase() : 'all'}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const WHO = ceo ? [...STAFF.map((m) => ({ id: m.id, label: m.name })), { id: 'team', label: 'Team' }] : null;
  const RANGES = [{ id: 'week', label: 'Week' }, { id: 'period', label: 'Pay period' }, { id: 'month', label: 'Month' }, { id: 'all', label: 'All' }];

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">{ceo ? 'Timesheets' : 'Timesheet'}</h1>
          <p className="page-head__lede">
            {ceo ? 'Who is on shift, the hours each person worked, what they did and what it earned. ' : 'Time in when you start, time out when you stop, and log what you worked on. '}
            Days and pay periods run on Philippine time. Pay periods are the 1st to the 15th and the 16th to the end of the month.
          </p>
        </div>
        <div className="page-head__tools">
          {WHO && <div className="seg">{WHO.map((w) => <button type="button" key={w.id} className={`seg__btn ${who === w.id ? 'is-active' : ''}`} onClick={() => setWho(w.id)}>{w.label}</button>)}</div>}
          {person && <button type="button" className="btn btn--light" onClick={() => setDrawer({ add: true })}><Icon name="plus" size={14} strokeWidth={2.4} /> Add past shift</button>}
        </div>
      </div>

      <div className="ts-layout">
        <div className="stack">
          {/* Clock */}
          {person && person.id === me.id && <ShiftCard member={me} onChange={(kind) => notify(kind === 'in' ? `Timed in at ${fmtTimeIn(new Date(), PH_ZONE)} PH. Have a good shift.` : kind === 'pause' ? `Break started at ${fmtTimeIn(new Date(), PH_ZONE)} PH. The clock is paused.` : kind === 'resume' ? 'Welcome back. The clock is running again.' : `Timed out at ${fmtTimeIn(new Date(), PH_ZONE)} PH.`)} />}
          {person && person.id !== me.id && (() => {
            const open = openShiftFor(mine, person.id);
            return (
              <Panel tone={openBreak(open) ? 'yellow' : open ? 'green' : person.tone} shape={open ? 'star' : 'cross'}>
                <div className="spread"><span className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>{person.name} · {openBreak(open) ? `On a break since ${fmtTimeIn(openBreak(open).startAt, PH_ZONE)} PH` : open ? 'On shift' : 'Off shift'}</span><span className={`dot ${openBreak(open) ? 'dot--yellow' : open ? 'dot--green dot--live' : ''}`} /></div>
                <div className="stat__value" style={{ fontSize: '2.2rem', margin: '0.3rem 0 0.1rem' }}>{open ? fmtHours(shiftHours(open, now)) : fmtHours(totals.today)}</div>
                <div className="muted" style={{ fontSize: '0.78rem' }}>{open ? `since ${fmtTimeIn(open.inAt, PH_ZONE)} PH · ${fmtHours(totals.today)} today` : totals.today > 0 ? 'worked today · timed out' : 'not timed in today'}</div>
                {open && isLongShift(open, now) && <div className="ts-warn">Over 14 hours on this shift. Probably forgot to time out: fix the times below.</div>}
              </Panel>
            );
          })()}
          {!person && (
            <div className="grid-2">
              {STAFF.map((m) => {
                const list = all.filter((s) => s.person === m.id);
                const open = openShiftFor(list, m.id);
                const r = rateFor(rates, m.id);
                const t = sums(list, r);
                return (
                  <Panel key={m.id} tone={open ? 'green' : m.tone} shape={open ? 'star' : 'cross'} className="ts-person">
                    <div className="spread">
                      <span className="hstack" style={{ gap: '0.5rem' }}><span className={`avatar avatar--sm avatar--${m.tone}`}>{m.initials}</span><strong>{m.name}</strong><span className="muted" style={{ fontSize: '0.74rem' }}>{m.roleLabel}</span></span>
                      <span className={`chip ${openBreak(open) ? 'chip--yellow' : open ? 'chip--green' : 'chip--white'}`}><span className={`dot ${openBreak(open) ? 'dot--yellow' : open ? 'dot--green dot--live' : ''}`} style={{ marginRight: 4 }} />{openBreak(open) ? 'On a break' : open ? `On shift · ${fmtHours(shiftHours(open, now))}` : 'Off shift'}</span>
                    </div>
                    <div className="stat-row" style={{ marginTop: '0.8rem', marginBottom: 0 }}>
                      <div className="stat"><span className="stat__value">{fmtHours(t.today)}</span><span className="stat__label">today</span></div>
                      <div className="stat"><span className="stat__value">{fmtHours(t.week)}</span><span className="stat__label">this week</span></div>
                      <div className="stat"><span className="stat__value">{fmtHours(t.period)}</span><span className="stat__label">pay period</span></div>
                      <div className="stat"><span className="stat__value"><Money value={t.earnedPeriod} /></span><span className="stat__label">{r === null ? 'no rate set' : `earned · ${money(r, 2)}/h`}</span></div>
                    </div>
                    <button type="button" className="link ts-person__open" onClick={() => setWho(m.id)}>Open {m.name}&apos;s timesheet</button>
                  </Panel>
                );
              })}
            </div>
          )}

          {/* Tasks for the current shift */}
          {person && (
            <Panel tone="white" title="What I did" sub={current ? `${current.outAt ? 'Last shift today' : 'This shift'} · timed in ${fmtTimeIn(current.inAt, PH_ZONE)} PH${current.outAt ? `, out ${fmtTimeIn(current.outAt, PH_ZONE)}` : ''}` : person.id === me.id ? 'Time in to start logging what you work on.' : `${person.name} has not timed in today.`}>
              {current && <ShiftTasks shift={current} canEdit={canEdit(current)} options={pickable} onToast={notify} />}
            </Panel>
          )}

          {/* History */}
          <Panel tone="white" flush title="Shifts" action={
            <span className="hstack">
              <div className="seg seg--white">{RANGES.map((r) => <button type="button" key={r.id} className={`seg__btn ${range === r.id ? 'is-active' : ''}`} onClick={() => setRange(r.id)}>{r.label}</button>)}</div>
              <button type="button" className="btn btn--light btn--sm" onClick={exportCsv} disabled={!history.length}><Icon name="download" size={12} strokeWidth={2.2} /> CSV</button>
            </span>
          }>
            <div className="table-wrap">
              <table className="table ts-table">
                <thead><tr>{!person && <th>Person</th>}<th>Date</th><th>In</th><th>Out</th><th>Hours</th>{(rate !== null || !person) && <th>Earned</th>}<th>What was done</th><th /></tr></thead>
                <tbody>
                  {history.map((s) => {
                    const h = shiftHours(s, now);
                    const r = rateFor(rates, s.person);
                    const long = isLongShift(s, now);
                    return (
                      <tr key={s.id} className={!s.outAt ? 'ts-row--open' : ''}>
                        {!person && <td style={{ fontWeight: 400 }}><Person id={s.person} /></td>}
                        <td>{s.day === today ? 'Today' : fmtDateIn(s.inAt, PH_ZONE)}{s.edited && <span className="sub">edited</span>}</td>
                        <td className="tabular" style={{ fontWeight: 400 }}>{fmtTimeIn(s.inAt, PH_ZONE)}</td>
                        <td className="tabular" style={{ fontWeight: 400 }}>{s.outAt ? <>{fmtTimeIn(s.outAt, PH_ZONE)}{dateStrIn(s.outAt, PH_ZONE) !== s.day && <span className="sub">next day</span>}</> : <span className={`chip ${long ? 'chip--coral' : 'chip--green'}`}>{long ? 'Still running · check' : 'On shift'}</span>}</td>
                        <td className="tabular" style={{ fontWeight: 400 }}>{fmtHours(h)}{(s.breaks ?? []).length > 0 && <span className="sub" title={s.breaks.map((b) => `${fmtTimeIn(b.startAt, PH_ZONE)}${b.endAt ? ` to ${fmtTimeIn(b.endAt, PH_ZONE)}` : ' running'}`).join(', ')}>{s.breaks.length === 1 ? '1 break' : `${s.breaks.length} breaks`} · {fmtHours(breakMs(s, now) / MS_HOUR)}</span>}</td>
                        {(rate !== null || !person) && <td className="tabular" style={{ fontWeight: 400 }}><Money value={earned(h, r)} /></td>}
                        <td style={{ whiteSpace: 'normal', minWidth: 240, fontWeight: 400 }}>
                          {(s.tasks ?? []).length ? <ul className="ts-table__tasks">{s.tasks.map((t) => <li key={t.id}>{t.text}</li>)}</ul> : <span className="muted">—</span>}
                          {s.note && <div className="muted" style={{ fontSize: '0.72rem', marginTop: 2 }}>{s.note}</div>}
                        </td>
                        <td style={{ width: 76 }}>
                          {canEdit(s) && (
                            <span className="hstack" style={{ gap: '0.25rem', flexWrap: 'nowrap' }}>
                              <button type="button" className="btn btn--icon btn--light btn--sm" aria-label="Fix times" title="Fix times" onClick={() => setDrawer({ shift: s })}><Icon name="edit" size={12} strokeWidth={2.2} /></button>
                              <button type="button" className="btn btn--icon btn--light btn--sm" aria-label="Delete shift" title="Delete" onClick={() => remove(s)}><Icon name="x" size={12} strokeWidth={2.4} /></button>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {history.length === 0 && <tr><td colSpan={9}><div className="empty">{mine.length === 0 ? (person?.id === me.id ? 'No shifts yet. Time in to start your first one.' : 'No shifts logged yet.') : `Nothing in ${span?.label ?? 'this range'}.`}</div></td></tr>}
                </tbody>
              </table>
            </div>
            <div className="ts-store muted">
              <span>
                <span className={`dot ${sync.status === 'live' ? 'dot--green' : sync.status === 'error' ? 'dot--coral' : sync.status === 'connecting' ? 'dot--yellow' : ''}`} />{' '}
                {all.length} shifts ·{' '}
                {sync.mode === 'local' && 'saved on this device'}
                {sync.mode === 'firebase' && sync.status === 'live' && `shared via Firebase (${sync.project})`}
                {sync.mode === 'firebase' && sync.status === 'connecting' && 'connecting to Firebase…'}
                {sync.mode === 'firebase' && sync.status === 'error' && 'saved on this device'}
              </span>
              {ceo && all.length > 0 && <button type="button" className="link" onClick={() => { const before = shiftSnapshot(); clearShifts(); notify(`Cleared ${before.length} shifts.`, () => restoreShifts(before)); }}>Clear all</button>}
            </div>
          </Panel>
        </div>

        {/* Rail */}
        <aside className="stack">
          {person ? (
            <Panel tone={rate === null ? 'white' : 'green'} shape="heart" title={person.id === me.id ? 'Earned' : `${person.name} earned`} sub={rate === null ? 'No hourly rate set yet' : `${money(rate, 2)} an hour · paid for time on shift`}>
              <div className="ts-earn">
                <div className="ts-earn__row"><span>Today</span><span className="tabular">{fmtHours(totals.today)}</span><strong className="tabular"><Money value={totals.earnedToday} /></strong></div>
                <div className="ts-earn__row"><span>This week</span><span className="tabular">{fmtHours(totals.week)}</span><strong className="tabular"><Money value={totals.earnedWeek} /></strong></div>
                <div className="ts-earn__row is-main"><span>Pay period<span className="sub">{period.label}</span></span><span className="tabular">{fmtHours(totals.period)}</span><strong className="tabular"><Money value={totals.earnedPeriod} /></strong></div>
                <div className="ts-earn__row"><span>{month.label}</span><span className="tabular">{fmtHours(totals.month)}</span><strong className="tabular"><Money value={totals.earnedMonth} /></strong></div>
              </div>
              {ceo && (
                <div className="ts-rate">
                  {rateDraft === null ? (
                    <button type="button" className="link" onClick={() => setRateDraft(rate ?? '')}>{rate === null ? `Set ${person.name}'s hourly rate` : 'Change rate'}</button>
                  ) : (
                    <form className="hstack" style={{ gap: '0.35rem', flexWrap: 'nowrap' }} onSubmit={(e) => { e.preventDefault(); setRate(person.id, rateDraft === '' ? null : rateDraft, me.id); setRateDraft(null); notify(rateDraft === '' ? `Cleared ${person.name}'s rate.` : `${person.name} now earns ${money(Number(rateDraft), 2)} an hour.`); }}>
                      <span className="muted" style={{ fontSize: '0.78rem' }}>$</span>
                      <input className="input ts-rate__input" type="number" min="0" step="0.25" value={rateDraft} onChange={(e) => setRateDraft(e.target.value)} autoFocus />
                      <span className="muted" style={{ fontSize: '0.78rem' }}>/h</span>
                      <button type="submit" className="btn btn--sm">Save</button>
                      <button type="button" className="btn btn--light btn--sm" onClick={() => setRateDraft(null)}>Cancel</button>
                    </form>
                  )}
                </div>
              )}
            </Panel>
          ) : (
            <Panel tone="green" shape="heart" title="Payroll this period" sub={period.label}>
              <div className="ts-earn">
                {STAFF.map((m) => {
                  const r = rateFor(rates, m.id);
                  const h = hoursBetween(all.filter((s) => s.person === m.id), period.from, period.to, now);
                  return <div key={m.id} className="ts-earn__row"><span>{m.name}<span className="sub">{r === null ? 'no rate' : `${money(r, 2)}/h`}</span></span><span className="tabular">{fmtHours(h)}</span><strong className="tabular"><Money value={earned(h, r)} /></strong></div>;
                })}
                <div className="ts-earn__row is-main"><span>Total</span><span className="tabular">{fmtHours(STAFF.reduce((s, m) => s + hoursBetween(all.filter((x) => x.person === m.id), period.from, period.to, now), 0))}</span><strong className="tabular"><Money value={STAFF.reduce((s, m) => s + (earned(hoursBetween(all.filter((x) => x.person === m.id), period.from, period.to, now), rateFor(rates, m.id)) ?? 0), 0)} /></strong></div>
              </div>
            </Panel>
          )}

          <Panel tone="white" title="This week" sub={`Mon ${fmtDateIn(weekStart, PH_ZONE, { month: 'short', day: 'numeric' })} · hours per day`}>
            <WeekBars list={mine} weekStart={weekStart} now={now} rate={rate} />
          </Panel>

          <Panel tone="beige" title="How it works">
            <ul className="ts-help">
              <li><strong>Time in</strong> when you start, <strong>time out</strong> when you stop. Taking a break pauses the clock and shows when you stopped; break time is not paid.</li>
              <li>While the shift runs, pick the tasks you worked on from your Tasks list. Picking an open one ticks it off there too.</li>
              <li>Forgot to time out? A shift over 14 hours turns coral. Use the pencil on the row to fix the times.</li>
              <li>Your time in and out post a line in #general so the team knows who is on.</li>
            </ul>
          </Panel>
        </aside>
      </div>

      {drawer && person && <ShiftDrawer shift={drawer.shift ?? null} person={person} onClose={() => setDrawer(null)} onSave={saveDrawer} />}
      {toast && (
        <div className="ts-toast" role="status" key={toast.key}>
          <span>{toast.text}</span>
          {toast.undo && <button type="button" onClick={() => { toast.undo(); setToast(null); }}>Undo</button>}
        </div>
      )}
    </div>
  );
}

export default Timesheet;
