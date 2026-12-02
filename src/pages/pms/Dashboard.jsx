import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Panel from '../../components/pms/Panel/Panel';
import ReportHighlights from '../../components/pms/ReportHighlights/ReportHighlights';
import Icon from '../../components/pms/Icon/Icon';
import MiniCalendar from '../../components/pms/MiniCalendar/MiniCalendar';
import { useAuth } from '../../context/AuthContext';
import { formatCurrency } from '../../utils/formatCurrency';
import { fmtTime, fmtLongDate, greeting, minutesOf, isToday } from '../../utils/dates';
import { PROPERTIES, KPIS, APPROVALS, INCIDENTS, LIVE } from '../../data/pms';
import { WEEK_EVENTS, KINDS, eventsOn } from '../../data/schedule';
import { SCORED_PEOPLE } from '../../data/roles';
import { scorecard, COMMENTS, weekKey } from '../../data/scorecards';
import MarketingHome from './MarketingHome';
import OpsHome from './OpsHome';
import './Dashboard.css';
import './Home.css';

/* ---------- Stat panels (reference image 1, top row) ---------- */

function OccupancyPanel() {
  const k = KPIS.occupancy;
  const bars = [0.6, 0.8, 0.5, 0.9, 1, 0.7, 0.85, 0.95, 0.65, 0.8, 1, 0.9, 0.75, 0.85];
  return (
    <Panel tone="yellow" shape="cross" className="dash-stat">
      <h2 className="panel__title">Occupancy:</h2>
      <div className="stat-row">
        <div className="stat"><span className="stat__value">{Math.round(k.value * 100)}%</span><span className="stat__label">Next 30 days</span></div>
        <div className="stat"><span className="stat__value">+{Math.round((k.value - k.target) * 100)} pts</span><span className="stat__label">vs target</span></div>
        <div className="stat"><span className="stat__value">{LIVE.occupied}/{LIVE.total}</span><span className="stat__label">Homes tonight</span></div>
      </div>
      <div className="dash-bars" aria-hidden="true">
        {bars.map((b, i) => <span key={i} style={{ height: `${b * 100}%` }} className={i === 10 ? 'is-peak' : ''} />)}
      </div>
      <div className="dash-axis"><span>Today</span><span>+14d</span></div>
    </Panel>
  );
}

function RevenuePanel() {
  const k = KPIS.revenue;
  const pts = [38, 42, 40, 47, 44, 52, 50, 58, 55, 62, 60, 66, 64, 70, 74];
  const w = 100;
  const h = 40;
  const max = Math.max(...pts);
  const min = Math.min(...pts);
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${(i / (pts.length - 1)) * w} ${h - 3 - ((p - min) / (max - min)) * (h - 6)}`).join(' ');
  return (
    <Panel tone="pink" shape="heart" className="dash-stat">
      <h2 className="panel__title">Revenue, month to date:</h2>
      <div className="stat-row">
        <div className="stat"><span className="stat__value">{formatCurrency(k.value)}</span><span className="stat__label">Payouts</span></div>
        <div className="stat"><span className="stat__value">+{Math.round(k.delta * 100)}%</span><span className="stat__label">vs last month</span></div>
        <div className="stat"><span className="stat__value">{formatCurrency(k.byProperty[0].value)}</span><span className="stat__label">Top: A22</span></div>
      </div>
      <svg className="dash-line" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
        <path d={d} fill="none" stroke="var(--cc-text)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <circle cx={(10 / (pts.length - 1)) * w} cy={h - 3 - ((pts[10] - min) / (max - min)) * (h - 6)} r="2.2" fill="var(--cc-text)" />
      </svg>
      <div className="dash-axis"><span>1st</span><span>8th</span><span>15th</span><span>Today</span></div>
    </Panel>
  );
}

function TurnoverPanel() {
  const stages = [
    { label: 'Cleaning', n: 1 },
    { label: 'Inspection', n: 1 },
    { label: 'Guest ready', n: 1 },
  ];
  return (
    <Panel tone="green" shape="triangle" className="dash-stat dash-stat--short">
      <h2 className="panel__title">Turnovers today:</h2>
      <div className="stat-row">
        {stages.map((s) => (
          <div className="stat" key={s.label}><span className="stat__value">{s.n}</span><span className="stat__label">{s.label}</span></div>
        ))}
      </div>
      <div className="dash-seg" aria-hidden="true">
        <span style={{ flex: 1, background: 'color-mix(in srgb, var(--cc-text) 75%, transparent)' }} />
        <span style={{ flex: 1, background: 'color-mix(in srgb, var(--cc-text) 35%, transparent)' }} />
        <span style={{ flex: 1, background: 'color-mix(in srgb, var(--cc-raise) 55%, transparent)' }} />
      </div>
    </Panel>
  );
}

function ApprovalsPanel() {
  const over24 = APPROVALS.filter((a) => parseInt(a.age, 10) >= 24).length;
  return (
    <Panel tone="blue" shape="star" className="dash-stat dash-stat--short">
      <h2 className="panel__title">Needs you:</h2>
      <div className="stat-row">
        <div className="stat"><span className="stat__value">{APPROVALS.length}</span><span className="stat__label">Approvals</span></div>
        <div className="stat"><span className="stat__value">{over24}</span><span className="stat__label">Over 24h</span></div>
        <div className="stat"><span className="stat__value">1</span><span className="stat__label">Escalation</span></div>
      </div>
      <div className="dash-seg" aria-hidden="true">
        <span style={{ flex: 2, background: 'var(--cc-yellow)' }} />
        <span style={{ flex: 1, background: 'var(--cc-coral)' }} />
        <span style={{ flex: 3, background: 'color-mix(in srgb, var(--cc-raise) 55%, transparent)' }} />
      </div>
    </Panel>
  );
}

/* ---------- Approvals list + detail (reference: patient list + visit details) ---------- */

const APPROVAL_ICON = { 'Spend over $200': 'dollar', 'Pricing change': 'trend', 'Booking exception': 'users' };

function ApprovalsList() {
  const [selectedId, setSelectedId] = useState(APPROVALS[0].id);
  const [decided, setDecided] = useState({});
  const selected = APPROVALS.find((a) => a.id === selectedId);
  const decide = (id, d) => setDecided((x) => ({ ...x, [id]: d }));

  return (
    <div className="dash-split">
      <div>
        <div className="section-head">
          <h2>Approvals</h2>
          <span className="seg"><button type="button" className="seg__btn is-active">Waiting</button><button type="button" className="seg__btn">Decided</button></span>
        </div>
        <ul className="rows">
          {APPROVALS.map((a) => (
            <li key={a.id}>
              <button type="button" className={`row ${a.id === selectedId ? 'is-selected' : ''}`} onClick={() => setSelectedId(a.id)}>
                <span className="row__icon"><Icon name={APPROVAL_ICON[a.kind] ?? 'checkCircle'} size={16} /></span>
                <span className="row__main">
                  <span className="row__title">{a.title}</span>
                  <span className="row__meta">{a.kind} · {a.property}</span>
                </span>
                <span className="row__side">
                  {decided[a.id] ? (
                    <span className={`chip ${decided[a.id] === 'approved' ? 'chip--green' : 'chip--coral'}`}>{decided[a.id]}</span>
                  ) : (
                    <span className={`chip ${parseInt(a.age, 10) >= 24 ? 'chip--yellow' : 'chip--white'}`}>{a.age}</span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <div className="section-head"><h2>Decision details</h2></div>
        <Panel tone="pink" className="dash-detail">
          <div className="dash-detail__top">
            <div>
              <Link to="/pms/approvals" className="dash-detail__title">{selected.title}</Link>
              <div className="panel__sub">{selected.kind} · requested by {selected.requestedBy} · {selected.age} ago</div>
            </div>
            <span className="chip chip--white">{selected.ref}</span>
          </div>
          <div className="hstack" style={{ margin: '0.6rem 0 0.9rem' }}>
            <span className="chip chip--ghost">{selected.property}</span>
            {selected.urgent && <span className="chip chip--yellow">Urgent</span>}
            {parseInt(selected.age, 10) >= 24 && <span className="chip chip--coral">Over 24h</span>}
          </div>
          <dl className="facts">
            {(selected.facts ?? [
              { label: 'Request', value: selected.title },
              { label: 'Property', value: selected.property },
              { label: 'Requested by', value: `${selected.requestedBy}, ${selected.age} ago` },
            ]).map((f) => (
              <div key={f.label} style={{ display: 'contents' }}>
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
            {selected.recommendation && (
              <div style={{ display: 'contents' }}>
                <dt>Recommendation</dt>
                <dd>{selected.recommendation}</dd>
              </div>
            )}
          </dl>
          <div className="dash-detail__actions">
            {decided[selected.id] ? (
              <span className={`chip chip--lg ${decided[selected.id] === 'approved' ? 'chip--green' : 'chip--coral'}`}>
                {decided[selected.id] === 'approved' ? 'Approved' : 'Declined'} just now
              </span>
            ) : (
              <>
                <button type="button" className="btn btn--light btn--sm" onClick={() => decide(selected.id, 'declined')}>Decline</button>
                <button type="button" className="btn btn--light btn--sm">Ask a question</button>
                <button type="button" className="btn btn--sm" onClick={() => decide(selected.id, 'approved')}>Approve</button>
              </>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}

/* ---------- Properties strip + incidents ---------- */

function PropertyStrip() {
  return (
    <div className="dash-props">
      {PROPERTIES.map((p) => (
        <Link to="/pms/properties" key={p.id} className={`panel panel--${p.tone} dash-prop`}>
          <div className="dash-prop__head">
            <span className="chip chip--ghost">{p.tag}</span>
            <span className="chip chip--white">{p.status}</span>
          </div>
          <div className="dash-prop__name">{p.name}</div>
          <div className="panel__sub">{p.location} · sleeps {p.capacity}</div>
          <div className="dash-prop__stats">
            <div><span className="stat__value">{Math.round(p.occupancy30 * 100)}%</span><span className="stat__label">Occ. 30d</span></div>
            <div><span className="stat__value">{formatCurrency(p.revenueMtd)}</span><span className="stat__label">Rev. MTD</span></div>
          </div>
          <div className="dash-prop__note">{p.note}</div>
        </Link>
      ))}
    </div>
  );
}

const INCIDENT_TONE = { warn: 'yellow', critical: 'coral', good: 'green', neutral: 'white' };

function IncidentList() {
  return (
    <div>
      <div className="section-head">
        <h2>Active incidents</h2>
        <Link to="/pms/incidents" className="link" style={{ fontSize: '0.78rem' }}>Escalation board</Link>
      </div>
      <ul className="rows">
        {INCIDENTS.slice(0, 4).map((i) => (
          <li key={i.id}>
            <Link to="/pms/incidents" className="row">
              <span className={`row__icon row__icon--${INCIDENT_TONE[i.tone] === 'white' ? '' : INCIDENT_TONE[i.tone]}`}><Icon name="alert" size={15} /></span>
              <span className="row__main">
                <span className="row__title">{i.title}</span>
                <span className="row__meta">{i.property} · {i.meta}</span>
              </span>
              <span className="row__side"><span className={`chip chip--${INCIDENT_TONE[i.tone]}`}>{i.status}</span></span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- Right rail: mini calendar + today's timeline ---------- */

export function TodayRail() {
  const [day, setDay] = useState(() => new Date());
  const events = useMemo(() => eventsOn(day).sort((a, b) => a.start - b.start), [day]);
  const nowMin = minutesOf(new Date());
  const [filter, setFilter] = useState('all');
  const shown = filter === 'all' ? events : events.filter((e) => e.mine);

  // index of the first event that has not started yet, to draw the now line before it
  const nowIdx = isToday(day) ? shown.findIndex((e) => minutesOf(e.start) > nowMin) : -1;

  return (
    <aside className="page__rail dash-rail">
      <MiniCalendar value={day} onChange={setDay} hasEvents={(d) => eventsOn(d).length > 0} />
      <div className="hstack">
        <Link to="/pms/schedule" className="btn" style={{ flex: 1 }}>Add event</Link>
        <button type="button" className="btn btn--icon btn--light" aria-label="Refresh"><Icon name="refresh" size={15} /></button>
        <button type="button" className="btn btn--icon btn--light" aria-label="Export"><Icon name="file" size={15} /></button>
      </div>

      <div>
        <h2 className="dash-rail__date">{fmtLongDate(day)}</h2>
        <div className="spread" style={{ margin: '0.4rem 0 0.6rem' }}>
          <span className="panel__sub">{isToday(day) ? "Today's timeline" : 'Timeline'}</span>
          <select className="input select" style={{ width: 'auto', padding: '0.25rem 1.8rem 0.25rem 0.7rem', fontSize: '0.72rem' }} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter timeline">
            <option value="all">All</option>
            <option value="mine">Mine</option>
          </select>
        </div>
        {shown.length === 0 && <div className="empty">Nothing scheduled.</div>}
        <ol className="tl">
          {shown.map((e, i) => {
            const startMin = minutesOf(e.start);
            const endMin = minutesOf(e.end);
            const isNow = isToday(day) && nowMin >= startMin && nowMin < endMin;
            const done = isToday(day) && nowMin >= endMin;
            return (
              <Fragment key={e.id}>
                {i === nowIdx && (
                  <li className="tl__item" aria-hidden="true">
                    <span className="tl__time" style={{ paddingTop: 0 }}>{fmtTime(new Date())}</span>
                    <span className="now-line"><span className="now-line__rule" /></span>
                  </li>
                )}
                <li className={`tl__item ${isNow ? 'is-now' : ''} ${done ? 'is-done' : ''}`}>
                  <span className="tl__time">{fmtTime(e.start)}</span>
                  <div className="tl__card">
                    <span className="tl__icon"><Icon name={KINDS[e.kind].icon} size={14} /></span>
                    <div>
                      <div className="tl__title">{e.title}</div>
                      <div className="tl__meta">{e.place}{e.note ? ` · ${e.note}` : ''}</div>
                      <div className="tl__meta">{fmtTime(e.start)} – {fmtTime(e.end)}</div>
                      {e.people.length > 0 && (
                        <div className="avatars" style={{ marginTop: '0.35rem' }}>
                          {e.people.map((p) => <span key={p.id} className={`avatar avatar--sm avatar--${p.tone}`}>{p.initials}</span>)}
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              </Fragment>
            );
          })}
        </ol>
        <Link to="/pms/schedule" className="btn btn--block" style={{ marginTop: '0.75rem' }}>View full schedule</Link>
      </div>
    </aside>
  );
}

/* ---------- Team scorecards (CEO only) ---------- */

function TeamScorecards() {
  return (
    <div>
      <div className="section-head">
        <h2>Team this week</h2>
        <Link to="/pms/scorecard" className="link" style={{ fontSize: '0.78rem' }}>Scorecards and comments</Link>
      </div>
      <div className="home-team">
        {SCORED_PEOPLE.map((p) => {
          const c = scorecard(p.id, 0);
          const latest = COMMENTS.filter((x) => x.person === p.id && x.week === weekKey(0) && x.author !== p.id).slice(-1)[0];
          return (
            <Link to="/pms/scorecard" key={p.id} className={`panel panel--${p.tone} home-team__card`}>
              <span className="avatar avatar--lg" style={{ background: 'var(--cc-paper)', color: 'var(--cc-text)' }}>{p.initials}</span>
              <span className="home-team__main">
                <span className="home-team__name">{p.name} <span className="muted">· {p.role === 'marketing' ? 'Marketing' : 'Operations'}</span></span>
                <span className="home-team__comment">{latest ? `“${latest.text}”` : 'No comment yet this week.'}</span>
              </span>
              <span className="home-team__score">{c.score}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Page ---------- */

function Dashboard() {
  const { user } = useAuth();
  if (user?.role === 'marketing') return <MarketingHome />;
  if (user?.role === 'ops') return <OpsHome />;
  return <CeoHome user={user} />;
}

function CeoHome({ user }) {
  const todayCount = eventsOn(new Date()).length;
  const weekCount = WEEK_EVENTS.length;

  return (
    <div className="page page--rail">
      <div className="page__main">
        <div className="page-head">
          <div>
            <h1 className="page-head__title">{greeting()}, {user?.name}</h1>
            <p className="page-head__lede">
              Nirvana wishes you a good and productive day. {APPROVALS.length} approvals are waiting for you,
              {' '}{todayCount} events are on today&apos;s schedule and {weekCount} this week. Every number here is sample data until the integrations land.
            </p>
          </div>
        </div>

        <div className="spread">
          <span className="eyebrow">Portfolio</span>
          <Link to="/pms/properties" className="link" style={{ fontSize: '0.76rem' }}>Show all …</Link>
        </div>

        <div className="dash-stats">
          <OccupancyPanel />
          <RevenuePanel />
          <TurnoverPanel />
          <ApprovalsPanel />
        </div>

        <TeamScorecards />

        <ReportHighlights tone="white" />

        <ApprovalsList />

        <PropertyStrip />

        <IncidentList />
      </div>

      <TodayRail />
    </div>
  );
}

export default Dashboard;
