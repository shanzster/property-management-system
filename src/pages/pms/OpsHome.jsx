import { Link } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import ShiftCard from '../../components/pms/ShiftCard/ShiftCard';
import { useAuth } from '../../context/AuthContext';
import { memberFor } from '../../data/team';
import { greeting } from '../../utils/dates';
import { TODAY_BOARD, TURNOVERS, INCIDENT_LIST, URGENCY, APPROVAL_QUEUE, TASKS, PRIORITY, PROPS } from '../../data/ops';
import { scorecard, COMMENTS, AUTHORS, weekKey } from '../../data/scorecards';
import { TodayRail } from './Dashboard';
import './Dashboard.css';
import './Home.css';

const STAGE_TONE = { scheduled: '', cleaning: 'yellow', inspection: 'blue', passed: 'green' };

/** Kimberly's home: the Today board. */
function OpsHome() {
  const { user } = useAuth();
  const arrivals = TODAY_BOARD.arrivals ?? [];
  const departures = TODAY_BOARD.departures ?? [];
  const cleaning = TURNOVERS.filter((t) => t.stage === 'cleaning').length;
  const inspection = TURNOVERS.filter((t) => t.stage === 'inspection').length;
  const openIncidents = INCIDENT_LIST.filter((i) => i.status !== 'Resolved');
  const asap = openIncidents.filter((i) => i.urgency === 'asap').length;
  const waitingOnCeo = APPROVAL_QUEUE.length;
  const myTasks = TASKS.filter((t) => t.assignee === 'kim' && t.status === 'open');
  const card = scorecard('kim', 0);
  const latest = COMMENTS.filter((c) => c.person === 'kim' && c.week === weekKey(0) && c.author !== 'kim').slice(-1)[0];

  return (
    <div className="page page--rail">
      <div className="page__main">
        <div className="page-head">
          <div>
            <h1 className="page-head__title">{greeting()}, {user?.name}</h1>
            <p className="page-head__lede">
              {arrivals.length} arrival{arrivals.length === 1 ? '' : 's'} and {departures.length} departure{departures.length === 1 ? '' : 's'} today,
              {' '}{cleaning + inspection} turnover{cleaning + inspection === 1 ? '' : 's'} in progress, {openIncidents.length} incidents open.
              {waitingOnCeo ? ` ${waitingOnCeo} of your requests are waiting on Yash and Khush.` : ''}
            </p>
          </div>
          <div className="page-head__tools">
            <Link to="/pms/incidents" className="btn btn--light"><Icon name="file" size={14} /> Build EOD digest</Link>
            <Link to="/pms/incidents" className="btn"><Icon name="plus" size={14} strokeWidth={2.4} /> Log incident</Link>
          </div>
        </div>

        <div className="dash-stats">
          <Panel tone="yellow" shape="cross" className="dash-stat dash-stat--short">
            <h2 className="panel__title">Today:</h2>
            <div className="stat-row">
              <div className="stat"><span className="stat__value">{arrivals.length}</span><span className="stat__label">Arrivals</span></div>
              <div className="stat"><span className="stat__value">{departures.length}</span><span className="stat__label">Departures</span></div>
              <div className="stat"><span className="stat__value">{arrivals.filter((a) => !a.ready).length}</span><span className="stat__label">Gates open</span></div>
            </div>
          </Panel>
          <Panel tone="green" shape="triangle" className="dash-stat dash-stat--short">
            <h2 className="panel__title">Turnovers:</h2>
            <div className="stat-row">
              <div className="stat"><span className="stat__value">{cleaning}</span><span className="stat__label">Cleaning</span></div>
              <div className="stat"><span className="stat__value">{inspection}</span><span className="stat__label">Inspection</span></div>
              <div className="stat"><span className="stat__value">{TURNOVERS.filter((t) => t.stage === 'passed').length}</span><span className="stat__label">Guest ready</span></div>
            </div>
          </Panel>
          <Panel tone="coral" shape="star" className="dash-stat dash-stat--short">
            <h2 className="panel__title">Incidents:</h2>
            <div className="stat-row">
              <div className="stat"><span className="stat__value">{openIncidents.length}</span><span className="stat__label">Open</span></div>
              <div className="stat"><span className="stat__value">{asap}</span><span className="stat__label">ASAP</span></div>
              <div className="stat"><span className="stat__value">11<small>min</small></span><span className="stat__label">Median reply</span></div>
            </div>
          </Panel>
          <Panel tone="blue" shape="heart" className="dash-stat dash-stat--short">
            <h2 className="panel__title">Waiting on the CEOs:</h2>
            <div className="stat-row">
              <div className="stat"><span className="stat__value">{waitingOnCeo}</span><span className="stat__label">Requests</span></div>
              <div className="stat"><span className="stat__value">{APPROVAL_QUEUE.filter((a) => parseInt(a.age, 10) >= 24).length}</span><span className="stat__label">Over 24h</span></div>
            </div>
            <div className="panel__sub">Spend over $200, pricing and exceptions go to Yash and Khush.</div>
          </Panel>
        </div>

        <div className="dash-split">
          <div>
            <div className="section-head">
              <h2>Today board</h2>
              <Link to="/pms/reservations" className="link" style={{ fontSize: '0.78rem' }}>Reservations</Link>
            </div>
            <ul className="rows">
              {arrivals.map((a) => (
                <li key={a.id}>
                  <Link to="/pms/reservations" className="row">
                    <span className="row__icon row__icon--yellow"><Icon name="logIn" size={15} /></span>
                    <span className="row__main">
                      <span className="row__title">Arrival · {a.guest}, {a.guests} guests, {a.time}</span>
                      <span className="row__meta">{PROPS[a.property]?.name ?? a.property} · {a.turnover}</span>
                    </span>
                    <span className="row__side"><span className={`chip ${a.ready ? 'chip--green' : 'chip--coral'}`}>{a.ready ? 'Ready' : a.gate}</span></span>
                  </Link>
                </li>
              ))}
              {departures.map((d) => (
                <li key={d.id}>
                  <Link to="/pms/reservations" className="row">
                    <span className="row__icon row__icon--pink"><Icon name="logOutDoor" size={15} /></span>
                    <span className="row__main">
                      <span className="row__title">Departure · {d.guest}, {d.guests} guests, {d.time}</span>
                      <span className="row__meta">{PROPS[d.property]?.name ?? d.property} · {d.cleaner}</span>
                    </span>
                    <span className="row__side"><span className={`chip ${d.confirmed ? 'chip--green' : 'chip--yellow'}`}>{d.confirmed ? 'Confirmed' : 'Unconfirmed'}</span></span>
                  </Link>
                </li>
              ))}
              {TURNOVERS.filter((t) => t.stage === 'cleaning' || t.stage === 'inspection').map((t) => (
                <li key={t.id}>
                  <Link to="/pms/turnovers" className="row">
                    <span className={`row__icon row__icon--${STAGE_TONE[t.stage]}`}><Icon name={t.stage === 'cleaning' ? 'broom' : 'checkCircle'} size={15} /></span>
                    <span className="row__main">
                      <span className="row__title">{t.id} · next: {t.nextGuest}</span>
                      <span className="row__meta">{PROPS[t.property]?.name ?? t.property} · {t.window}</span>
                    </span>
                    <span className="row__side"><span className={`chip chip--${STAGE_TONE[t.stage]}`}>{t.stage === 'cleaning' ? 'Cleaning' : 'Inspection'}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div className="section-head">
              <h2>Open incidents</h2>
              <Link to="/pms/incidents" className="link" style={{ fontSize: '0.78rem' }}>Escalation board</Link>
            </div>
            <ul className="rows">
              {openIncidents.slice(0, 5).map((i) => (
                <li key={i.id}>
                  <Link to="/pms/incidents" className="row">
                    <span className={`row__icon row__icon--${URGENCY[i.urgency]?.tone ?? ''}`}><Icon name="alert" size={15} /></span>
                    <span className="row__main">
                      <span className="row__title">{i.title}</span>
                      <span className="row__meta">{PROPS[i.property]?.short ?? i.property} · {i.id} · {i.opened}</span>
                    </span>
                    <span className="row__side"><span className={`chip chip--${URGENCY[i.urgency]?.tone ?? ''}`}>{URGENCY[i.urgency]?.label ?? i.urgency}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <Panel tone="white" title="My tasks" action={<Link to="/pms/tasks" className="link" style={{ fontSize: '0.74rem' }}>All tasks</Link>}>
          <ul className="rows">
            {myTasks.map((t) => (
              <li key={t.id} className="row row--static" style={{ padding: '0.5rem 0.6rem' }}>
                <span className="row__main">
                  <span className="row__title" style={{ fontSize: '0.8rem' }}>{t.title}</span>
                  <span className="row__meta">{t.linked ?? t.id}{t.property ? ` · ${PROPS[t.property]?.short ?? ''}` : ''}</span>
                </span>
                <span className="row__side"><span className={`chip chip--${PRIORITY[t.priority]?.tone ?? ''}`}>{PRIORITY[t.priority]?.label ?? t.priority}</span></span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <aside className="page__rail">
        <ShiftCard member={memberFor(user)} compact />
        <Panel tone="yellow" shape="cross" className="home-score">
          <div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Your week so far</div>
          <div className="home-score__row">
            <span className="home-score__num">{card.score}</span>
            <span className={`chip ${card.grade.tone === 'green' ? 'chip--green' : card.grade.tone === 'coral' ? 'chip--coral' : 'chip--white'}`}>{card.grade.label}</span>
          </div>
          {latest && (
            <div className="home-score__comment">
              <span className={`avatar avatar--sm avatar--${AUTHORS[latest.author].tone}`}>{AUTHORS[latest.author].initials}</span>
              <span>“{latest.text}” <span className="muted">· {AUTHORS[latest.author].name}</span></span>
            </div>
          )}
          <Link to="/pms/scorecard" className="btn btn--block btn--sm" style={{ marginTop: '0.7rem' }}>Open my scorecard</Link>
        </Panel>
        <TodayRail compact />
      </aside>
    </div>
  );
}

export default OpsHome;
