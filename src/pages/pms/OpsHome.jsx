import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import ShiftCard from '../../components/pms/ShiftCard/ShiftCard';
import { useAuth } from '../../context/AuthContext';
import { memberFor } from '../../data/team';
import { greeting } from '../../utils/dates';
import { DUTIES, FREQ, AREA, dutiesFor } from '../../data/duties';
import { useDutyLog, periodFor, periodLabel, isDone, toggleDuty } from '../../data/dutyStore';
import { useIncidents, openIncidents } from '../../data/incidentStore';
import { useTasks } from '../../data/taskStore';
import { PROPS, PRIORITY, URGENCY } from '../../data/ops';
import { useHospitable } from '../../services/hospitable';
import { useNow } from '../../hooks/useNow';
import { fmtDate } from '../../utils/dates';
import { fmtTimeIn, zoneOf } from '../../utils/zones';
import './Dashboard.css';
import './Home.css';
import './OpsHome.css';

/* ---------- one duty row ---------- */

function DutyRow({ duty, done, onToggle, period }) {
  return (
    <li className={`duty ${done ? 'is-done' : ''}`}>
      <button type="button" className="duty__check" aria-pressed={done} aria-label={done ? `Untick ${duty.title}` : `Tick ${duty.title}`} onClick={() => onToggle(duty, period)}>
        {done && <Icon name="check" size={12} strokeWidth={3} />}
      </button>
      <span className="duty__main">
        <span className="duty__title">{duty.title}{duty.tool && <span className="duty__tool">{duty.tool}</span>}</span>
        <span className="duty__what">{duty.what}</span>
      </span>
      {duty.to && <Link to={duty.to} className="duty__go" aria-label={`Open ${duty.title}`}><Icon name="arrowUpRight" size={13} /></Link>}
    </li>
  );
}

function DutyList({ freq, person, log, now, collapsed = false, onToggle }) {
  const [open, setOpen] = useState(!collapsed);
  const list = dutiesFor(freq);
  const period = periodFor(freq, now);
  const done = period ? list.filter((d) => isDone(log, person, d.id, period)).length : 0;
  const areas = [...new Set(list.map((d) => d.area))];
  const tracked = Boolean(period);
  return (
    <Panel tone={freq === 'daily' ? 'white' : 'beige'} className="duties" title={FREQ[freq].short} sub={tracked ? `${periodLabel(freq, now)} · ${done} of ${list.length} done` : 'When Yash asks'} action={
      <span className="hstack">
        {tracked && <span className={`chip ${done === list.length ? 'chip--green' : done ? 'chip--yellow' : 'chip--white'}`}>{done}/{list.length}</span>}
        {collapsed !== null && <button type="button" className="btn btn--icon btn--light btn--sm" aria-label={open ? 'Collapse' : 'Expand'} onClick={() => setOpen((v) => !v)}><Icon name={open ? 'chevronDown' : 'chevronRight'} size={14} /></button>}
      </span>
    }>
      {open && areas.map((a) => (
        <div key={a} className="duties__area">
          {areas.length > 1 && <div className="eyebrow duties__eyebrow">{AREA[a].label}</div>}
          <ul className="duties__list">
            {list.filter((d) => d.area === a).map((d) => <DutyRow key={d.id} duty={d} period={period} done={tracked && isDone(log, person, d.id, period)} onToggle={tracked ? onToggle : () => {}} />)}
          </ul>
        </div>
      ))}
    </Panel>
  );
}

/* ---------- the homes right now, from Hospitable ---------- */

function HomesNow({ h }) {
  const props = h.data?.properties ?? [];
  const fmtT = (iso, localId) => (iso ? fmtTimeIn(new Date(iso), zoneOf(localId)) : null);
  return (
    <Panel tone="white" title="The homes right now" sub={h.status === 'live' ? `Hospitable · fetched ${h.fetchedAt?.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : h.status === 'off' ? 'Hospitable is not connected' : h.status === 'loading' ? 'Fetching…' : h.note || 'Hospitable is not answering'} action={<Link to="/pms/reservations" className="link" style={{ fontSize: '0.74rem' }}>Reservations</Link>}>
      {h.status !== 'live' && <div className="empty">{h.status === 'off' ? 'Put HOSPITABLE_TOKEN in .env and restart the API to see who is in.' : 'Waiting for Hospitable.'}</div>}
      {h.status === 'live' && (
        <ul className="homes-now">
          {Object.values(PROPS).map((p) => {
            const live = props.find((x) => x.localId === p.id);
            if (!live) return <li key={p.id} className="homes-now__row"><span className={`chip chip--${p.tone}`}>{p.short}</span><span className="muted">not in Hospitable yet</span></li>;
            return (
              <li key={p.id} className="homes-now__row">
                <span className={`chip chip--${p.tone}`}>{p.short}</span>
                <span className="homes-now__main">
                  <span className={`chip ${live.live?.tone === 'green' ? 'chip--green' : 'chip--white'}`}><span className={`dot ${live.live?.tone === 'green' ? 'dot--green dot--live' : ''}`} style={{ marginRight: 4 }} />{live.live?.label}</span>
                  <span className="muted">{live.live?.detail}</span>
                  {live.departingToday && <span className="homes-now__line"><Icon name="logOutDoor" size={12} /> Out today: {live.departingToday.guest}, {live.departingToday.guests ?? '?'} guests</span>}
                  {live.arrivingToday && <span className="homes-now__line"><Icon name="logIn" size={12} /> In today: {live.arrivingToday.guest}, {live.arrivingToday.guests ?? '?'} guests</span>}
                  {!live.arrivingToday && live.nextArrival && <span className="homes-now__line muted"><Icon name="calendar" size={12} /> Next: {live.nextArrival.guest}, {fmtDate(new Date(`${live.nextArrival.arrival}T12:00:00`))}{fmtT(live.nextArrival.checkIn, p.id) ? ` at ${fmtT(live.nextArrival.checkIn, p.id)} local` : ''}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/* ---------- Kim's home ---------- */

function OpsHome() {
  const { user } = useAuth();
  const me = memberFor(user);
  const now = useNow(60000);
  const log = useDutyLog();
  const h = useHospitable();
  const inc = openIncidents(useIncidents());
  const tasks = useTasks();
  const mine = useMemo(() => tasks.filter((t) => t.assignee === me?.id && t.status !== 'done' && !t.done), [tasks, me?.id]);
  const daily = dutiesFor('daily');
  const today = periodFor('daily', now);
  const dailyDone = daily.filter((d) => isDone(log, me?.id, d.id, today)).length;
  const weekly = dutiesFor('weekly');
  const weekKey = periodFor('weekly', now);
  const weeklyDone = weekly.filter((d) => isDone(log, me?.id, d.id, weekKey)).length;
  const props = h.data?.properties ?? [];
  const outToday = props.filter((p) => p.departingToday).length;
  const inToday = props.filter((p) => p.arrivingToday).length;
  const toggle = (duty, period) => toggleDuty(me?.id, duty, period, me?.id);

  return (
    <div className="page page--rail">
      <div className="page__main">
        <div className="page-head">
          <div>
            <h1 className="page-head__title">{greeting()}, {user?.name}</h1>
            <p className="page-head__lede">
              {dailyDone === daily.length ? 'Every daily duty is ticked.' : `${daily.length - dailyDone} of today's ${daily.length} duties still to do.`}
              {' '}{weeklyDone} of {weekly.length} weekly ones done.
              {h.status === 'live' ? ` ${outToday} checkout${outToday === 1 ? '' : 's'} and ${inToday} arrival${inToday === 1 ? '' : 's'} today.` : ''}
              {inc.length ? ` ${inc.length} incident${inc.length === 1 ? '' : 's'} open.` : ' No incidents open.'}
            </p>
          </div>
          <div className="page-head__tools">
            <Link to="/pms/turnovers" className="btn btn--light"><Icon name="broom" size={14} /> Turnovers</Link>
            <Link to="/pms/incidents?new=1" className="btn"><Icon name="plus" size={14} strokeWidth={2.4} /> Log incident</Link>
          </div>
        </div>

        <div className="dash-stats">
          <Panel tone="yellow" shape="cross" className="dash-stat dash-stat--short">
            <h2 className="panel__title">Today:</h2>
            <div className="stat-row">
              <div className="stat"><span className="stat__value">{dailyDone}<small>/{daily.length}</small></span><span className="stat__label">Duties done</span></div>
              <div className="stat"><span className="stat__value">{h.status === 'live' ? outToday : '–'}</span><span className="stat__label">Checkouts</span></div>
              <div className="stat"><span className="stat__value">{h.status === 'live' ? inToday : '–'}</span><span className="stat__label">Arrivals</span></div>
            </div>
          </Panel>
          <Panel tone="green" shape="triangle" className="dash-stat dash-stat--short">
            <h2 className="panel__title">This week:</h2>
            <div className="stat-row">
              <div className="stat"><span className="stat__value">{weeklyDone}<small>/{weekly.length}</small></span><span className="stat__label">Weekly duties</span></div>
              <div className="stat"><span className="stat__value">{mine.length}</span><span className="stat__label">Open tasks</span></div>
            </div>
          </Panel>
          <Panel tone="coral" shape="star" className="dash-stat dash-stat--short">
            <h2 className="panel__title">Incidents:</h2>
            <div className="stat-row">
              <div className="stat"><span className="stat__value">{inc.length}</span><span className="stat__label">Open</span></div>
              <div className="stat"><span className="stat__value">{inc.filter((i) => i.status === 'escalated').length}</span><span className="stat__label">Escalated</span></div>
            </div>
          </Panel>
        </div>

        <DutyList freq="daily" person={me?.id} log={log} now={now} collapsed={null} onToggle={toggle} />
        <DutyList freq="weekly" person={me?.id} log={log} now={now} onToggle={toggle} />
        <DutyList freq="monthly" person={me?.id} log={log} now={now} collapsed onToggle={toggle} />
        <DutyList freq="seasonal" person={me?.id} log={log} now={now} collapsed onToggle={toggle} />
        <DutyList freq="asneeded" person={me?.id} log={log} now={now} collapsed onToggle={toggle} />
        <p className="muted" style={{ fontSize: '0.72rem' }}>These are Kim&apos;s master responsibilities as Yash set them out. Ticks are per day, week, month or season on Philippine time and are shared, so the CEOs see the same list. {DUTIES.length} duties in all.</p>
      </div>

      <aside className="page__rail">
        <ShiftCard member={me} compact />
        <HomesNow h={h} />
        {inc.length > 0 && (
          <Panel tone="coral" title="Open incidents" action={<Link to="/pms/incidents" className="link" style={{ fontSize: '0.74rem' }}>All</Link>}>
            <ul className="rows">
              {inc.slice(0, 5).map((i) => (
                <li key={i.id}>
                  <Link to={`/pms/incidents?open=${i.id}`} className="row" style={{ background: 'var(--cc-paper)' }}>
                    <span className="row__main"><span className="row__title" style={{ fontSize: '0.8rem' }}>{i.title}</span><span className="row__meta">{PROPS[i.property]?.short} · {URGENCY[i.urgency]?.label}</span></span>
                    <span className="row__side"><span className={`chip chip--${i.status === 'escalated' ? 'coral' : 'yellow'}`}>{i.status}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        <Panel tone="white" title="My tasks" action={<Link to="/pms/tasks" className="link" style={{ fontSize: '0.74rem' }}>All tasks</Link>}>
          {mine.length === 0 && <div className="muted" style={{ fontSize: '0.76rem' }}>Nothing assigned to you. Add one on the Tasks page.</div>}
          <ul className="rows">
            {mine.slice(0, 6).map((t) => (
              <li key={t.id} className="row row--static" style={{ padding: '0.45rem 0.6rem' }}>
                <span className="row__main">
                  <span className="row__title" style={{ fontSize: '0.8rem' }}>{t.title}</span>
                  <span className="row__meta">{t.due ? `due ${fmtDate(new Date(t.due))}` : 'no due date'}{t.property ? ` · ${PROPS[t.property]?.short ?? ''}` : ''}</span>
                </span>
                {t.priority && <span className="row__side"><span className={`chip chip--${PRIORITY[t.priority]?.tone ?? ''}`}>{PRIORITY[t.priority]?.label ?? t.priority}</span></span>}
              </li>
            ))}
          </ul>
        </Panel>
      </aside>
    </div>
  );
}

export default OpsHome;
