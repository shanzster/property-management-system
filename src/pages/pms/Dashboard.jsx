import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Panel from '../../components/pms/Panel/Panel';
import ReportHighlights from '../../components/pms/ReportHighlights/ReportHighlights';
import Icon from '../../components/pms/Icon/Icon';
import MiniCalendar from '../../components/pms/MiniCalendar/MiniCalendar';
import { useAuth } from '../../context/AuthContext';
import { formatCurrency } from '../../utils/formatCurrency';
import { fmtTime, fmtLongDate, greeting, minutesOf, isToday, isSameDay, startOfWeek, addDays } from '../../utils/dates';
import { fmtShort } from '../../utils/format';
import { PROPERTIES } from '../../data/pms';
import { PROPS } from '../../data/ops';
import { KINDS } from '../../data/schedule';
import { useSocialPosts, awaitingApproval } from '../../data/socialStore';
import { useCampaigns, campaignPhase, daysUntil, CAMPAIGN_STATUS } from '../../data/campaignStore';
import { LinkChip } from './Campaigns';
import { useEmailApprovals, awaitingEmailApproval } from '../../data/emailApprovalStore';
import { useIncidents, openIncidents } from '../../data/incidentStore';
import { useScheduleEvents } from '../../data/scheduleEvents';
import { useHospitable, useHomesLive } from '../../services/hospitable';
import { PLATFORM, FORMATS } from '../../data/social';
import MarketingHome from './MarketingHome';
import OpsHome from './OpsHome';
import './Dashboard.css';
import './Home.css';

/*
 * The CEO home. Everything on it is real or empty: bookings, revenue and the
 * schedule from Hospitable, approvals from the content calendar and the email
 * queue, incidents from the incident log, reports from the reports store. Nothing is sample data (2026-12-10).
 */

const DAY = 86400000;
const isoIn = (days) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
const hoursSince = (d) => (d ? Math.max(0, Math.round((Date.now() - d.getTime()) / 36e5)) : 0);

/* ---------- Stat panels (top row) ---------- */

function OccupancyPanel({ homes, reservations, connected }) {
  const vals = Object.values(homes).map((h) => h.occupancy30).filter((v) => v != null);
  const occ = vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
  const total = PROPERTIES.length;
  const occupiedOn = (d) => new Set(reservations.filter((r) => r.accepted && r.arrival <= d && r.departure > d).map((r) => r.localId)).size;
  const tonight = occupiedOn(isoIn(0));
  const bars = Array.from({ length: 14 }, (_, i) => occupiedOn(isoIn(i)) / total);
  return (
    <Panel tone="yellow" shape="cross" className="dash-stat">
      <h2 className="panel__title">Occupancy:</h2>
      <div className="stat-row">
        <div className="stat"><span className="stat__value">{occ != null ? `${Math.round(occ * 100)}%` : '—'}</span><span className="stat__label">Next 30 days</span></div>
        <div className="stat"><span className="stat__value">{connected ? `${tonight}/${total}` : '—'}</span><span className="stat__label">Homes with guests tonight</span></div>
        <div className="stat"><span className="stat__value">{connected ? bars.filter((b) => b > 0).length : '—'}</span><span className="stat__label">of next 14 nights booked</span></div>
      </div>
      <div className="dash-bars" aria-hidden="true">
        {bars.map((b, i) => <span key={i} style={{ height: `${Math.max(4, b * 100)}%`, opacity: b ? 1 : 0.25 }} className={i === 0 ? 'is-peak' : ''} />)}
      </div>
      <div className="dash-axis"><span>Tonight</span><span>+14 nights</span></div>
    </Panel>
  );
}

function RevenuePanel({ homes, reservations, connected }) {
  const vals = Object.entries(homes).filter(([, h]) => h.revenueMtd != null);
  const total = vals.length ? vals.reduce((s, [, h]) => s + h.revenueMtd, 0) : null;
  const top = vals.sort((a, b) => b[1].revenueMtd - a[1].revenueMtd)[0];
  // Cumulative booked revenue through the month, by arrival day.
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  const days = now.getDate();
  const pts = [];
  let run = 0;
  for (let d = 1; d <= days; d += 1) {
    const day = new Date(now.getFullYear(), now.getMonth(), d).toISOString().slice(0, 10);
    run += reservations.filter((r) => r.accepted && r.arrival === day && r.arrival >= monthStart).reduce((s, r) => s + (r.revenue ?? 0), 0);
    pts.push(run);
  }
  const w = 100;
  const h = 40;
  const max = Math.max(1, ...pts);
  const path = pts.length > 1 ? pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${(i / (pts.length - 1)) * w} ${h - 3 - (p / max) * (h - 6)}`).join(' ') : '';
  return (
    <Panel tone="pink" shape="heart" className="dash-stat">
      <h2 className="panel__title">Booked revenue, month to date:</h2>
      <div className="stat-row">
        <div className="stat"><span className="stat__value">{total != null ? formatCurrency(total) : '—'}</span><span className="stat__label">Host revenue</span></div>
        {PROPERTIES.map((p) => (
          <div className="stat" key={p.id}><span className="stat__value">{homes[p.id]?.revenueMtd != null ? formatCurrency(homes[p.id].revenueMtd) : '—'}</span><span className="stat__label">{p.tag}{top && top[0] === p.id ? ' · top' : ''}</span></div>
        ))}
      </div>
      <svg className="dash-line" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
        {connected && path && <path d={path} fill="none" stroke="var(--cc-text)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />}
      </svg>
      <div className="dash-axis"><span>1st</span><span>Today</span></div>
    </Panel>
  );
}

function TodayPanel({ events, connected }) {
  const today = events.filter((e) => isToday(e.start));
  const stages = [
    { label: 'Arrivals', n: today.filter((e) => e.kind === 'arrival').length },
    { label: 'Departures', n: today.filter((e) => e.kind === 'departure').length },
    { label: 'Turnovers', n: today.filter((e) => e.kind === 'clean').length },
  ];
  const total = Math.max(1, stages.reduce((s, x) => s + x.n, 0));
  return (
    <Panel tone="green" shape="triangle" className="dash-stat dash-stat--short">
      <h2 className="panel__title">At the homes today:</h2>
      <div className="stat-row">
        {stages.map((s) => (
          <div className="stat" key={s.label}><span className="stat__value">{connected ? s.n : '—'}</span><span className="stat__label">{s.label}</span></div>
        ))}
      </div>
      <div className="dash-seg" aria-hidden="true">
        <span style={{ flex: stages[0].n / total, background: 'color-mix(in srgb, var(--cc-text) 75%, transparent)' }} />
        <span style={{ flex: stages[1].n / total, background: 'color-mix(in srgb, var(--cc-text) 35%, transparent)' }} />
        <span style={{ flex: Math.max(0.1, stages[2].n / total), background: 'color-mix(in srgb, var(--cc-raise) 55%, transparent)' }} />
      </div>
    </Panel>
  );
}

/** What is really waiting on a CEO: posts in review and email campaigns sent for a go-ahead, oldest first. */
function useWaiting() {
  const posts = useSocialPosts();
  const emails = useEmailApprovals();
  return useMemo(() => [
    ...awaitingApproval(posts).map((p) => ({ id: `post-${p.id}`, title: p.title, kind: 'Content post', property: p.property.name, ref: `${PLATFORM[p.platform]?.label ?? p.platform} ${FORMATS[p.format]?.label ?? p.format}`, by: p.owner, hours: hoursSince(p.reviewAt ?? p.comments?.[p.comments.length - 1]?.at), icon: PLATFORM[p.platform]?.icon ?? 'image', tone: PLATFORM[p.platform]?.tone ?? 'yellow' })),
    ...awaitingEmailApproval(emails).map((r) => ({ id: `email-${r.id}`, title: r.subject, kind: 'Email campaign', property: PROPERTIES.find((h) => h.id === r.property)?.name ?? 'Nirvana Stays', ref: r.audience ? `To ${r.audience}` : r.source === 'direct' ? 'Direct email · Gmail' : 'Klaviyo campaign', by: r.requestedBy, hours: hoursSince(r.requestedAt), icon: 'mail', tone: 'yellow' })),
  ].sort((a, b) => b.hours - a.hours), [posts, emails]);
}

function ApprovalsPanel({ waiting, escalations }) {
  const over24 = waiting.filter((a) => a.hours >= 24).length;
  const total = Math.max(1, waiting.length + escalations);
  return (
    <Panel tone="blue" shape="star" className="dash-stat dash-stat--short">
      <h2 className="panel__title">Needs you:</h2>
      <div className="stat-row">
        <div className="stat"><span className="stat__value">{waiting.length}</span><span className="stat__label">Approvals</span></div>
        <div className="stat"><span className="stat__value">{over24}</span><span className="stat__label">Over 24h</span></div>
        <div className="stat"><span className="stat__value">{escalations}</span><span className="stat__label">Escalation{escalations === 1 ? '' : 's'}</span></div>
      </div>
      <div className="dash-seg" aria-hidden="true">
        <span style={{ flex: Math.max(0, waiting.length - over24) / total, background: 'var(--cc-yellow)' }} />
        <span style={{ flex: over24 / total, background: 'var(--cc-coral)' }} />
        <span style={{ flex: Math.max(0.15, 1 - waiting.length / total), background: 'color-mix(in srgb, var(--cc-raise) 55%, transparent)' }} />
      </div>
    </Panel>
  );
}

/* ---------- Approvals list: the real queue, each row opens the decision in /pms/approvals ---------- */

function ApprovalsList({ waiting }) {
  return (
    <div>
      <div className="section-head">
        <h2>Approvals</h2>
        <Link to="/pms/approvals" className="link" style={{ fontSize: '0.76rem' }}>Open the queue</Link>
      </div>
      <ul className="rows">
        {waiting.slice(0, 6).map((a) => (
          <li key={a.id}>
            <Link to={`/pms/approvals?item=${encodeURIComponent(a.id)}`} className="row">
              <span className={`row__icon row__icon--${a.tone}`}><Icon name={a.icon} size={16} /></span>
              <span className="row__main">
                <span className="row__title">{a.title}</span>
                <span className="row__meta">{a.kind} · {a.property} · {a.ref} · {a.by}</span>
              </span>
              <span className="row__side">
                <span className={`chip ${a.hours >= 72 ? 'chip--coral' : a.hours >= 24 ? 'chip--yellow' : 'chip--white'}`}>{a.hours}h</span>
              </span>
            </Link>
          </li>
        ))}
        {waiting.length > 6 && <li className="empty">{waiting.length - 6} more in the queue.</li>}
        {waiting.length === 0 && <li className="empty">Nothing is waiting for your decision.</li>}
      </ul>
    </div>
  );
}

/* ---------- Campaigns: Sean's pushes, with the Claude artifacts he linked ---------- */

const fmtDay = (iso) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '');
const campaignWhen = (c) => {
  const phase = campaignPhase(c);
  if (phase === 'live' && c.end) { const n = daysUntil(c.end); return n === 0 ? 'last day' : `${n} day${n === 1 ? '' : 's'} left`; }
  if (phase === 'planning' && c.start) { const n = daysUntil(c.start); return `starts ${fmtDay(c.start)}${n > 0 ? ` · in ${n} day${n === 1 ? '' : 's'}` : ''}`; }
  return c.end ? `ended ${fmtDay(c.end)}` : 'no dates';
};

/** Live and upcoming campaigns, newest update first in each, with the artifacts Sean linked. Read only: everything opens on the Campaigns page. */
function CampaignsList({ campaigns }) {
  const shown = campaigns.filter((c) => campaignPhase(c) !== 'done');
  return (
    <div>
      <div className="section-head">
        <h2>Campaigns</h2>
        <Link to="/pms/campaigns" className="link" style={{ fontSize: '0.76rem' }}>All campaigns</Link>
      </div>
      <ul className="rows dash-cmps">
        {shown.slice(0, 5).map((c) => {
          const st = CAMPAIGN_STATUS[campaignPhase(c)];
          const latest = c.updates?.[0];
          return (
            <li key={c.id} className="dash-cmp">
              <Link to={`/pms/campaigns?open=${encodeURIComponent(c.id)}`} className="row">
                <span className={`row__icon row__icon--${c.tone === 'lilac' ? 'blue' : c.tone}`}><Icon name="flag" size={16} /></span>
                <span className="row__main">
                  <span className="row__title">{c.name} <span className="muted" style={{ fontWeight: 400 }}>· {PROPERTIES.find((h) => h.id === c.property)?.name ?? 'Nirvana Stays'}</span></span>
                  <span className="row__meta">{latest ? `${fmtDay(latest.date)} · ${latest.text}` : c.objective || 'No update logged yet'}</span>
                </span>
                <span className="row__side"><span className={`chip ${st?.tone ? `chip--${st.tone}` : 'chip--white'}`}>{st?.label} · {campaignWhen(c)}</span></span>
              </Link>
              {c.links?.length > 0 && <div className="dash-cmp__links">{c.links.map((l) => <LinkChip key={l.id} l={l} />)}</div>}
            </li>
          );
        })}
        {shown.length > 5 && <li className="empty">{shown.length - 5} more on the Campaigns page.</li>}
        {shown.length === 0 && <li className="empty">No live or upcoming campaign. Sean sets them up on the Campaigns page.</li>}
      </ul>
    </div>
  );
}

/* ---------- Properties strip + incidents ---------- */

function PropertyStrip({ homes }) {
  return (
    <div className="dash-props">
      {PROPERTIES.map((p) => {
        const hl = homes[p.id];
        return (
          <Link to="/pms/bookings" key={p.id} className={`panel panel--${p.tone} dash-prop`}>
            <div className="dash-prop__head">
              <span className="chip chip--ghost">{p.tag}</span>
              <span className="chip chip--white"><span className={`status__led status__led--${hl?.live?.tone ?? 'muted'}`} /> {hl?.live?.label ?? '—'}</span>
            </div>
            <div className="dash-prop__name">{p.name}</div>
            <div className="panel__sub">{p.location} · sleeps {p.capacity}</div>
            <div className="dash-prop__stats">
              <div><span className="stat__value">{hl?.occupancy30 != null ? `${Math.round(hl.occupancy30 * 100)}%` : '—'}</span><span className="stat__label">Booked 30d</span></div>
              <div><span className="stat__value">{hl?.revenueMtd != null ? formatCurrency(hl.revenueMtd) : '—'}</span><span className="stat__label">Rev. MTD</span></div>
            </div>
            <div className="dash-prop__note">{hl?.next ? `Next arrival ${fmtShort(hl.next.checkIn)}${hl.next.guests ? ` · ${hl.next.guests} guests` : ''}` : hl?.source === 'hospitable' ? 'No arrival booked yet' : hl?.live?.detail ?? ''}</div>
          </Link>
        );
      })}
    </div>
  );
}

const INCIDENT_TONE = { escalated: 'coral', open: 'yellow', resolved: 'green' };

function IncidentList({ incidents }) {
  return (
    <div>
      <div className="section-head">
        <h2>Open incidents</h2>
        <Link to="/pms/incidents" className="link" style={{ fontSize: '0.78rem' }}>Escalation board</Link>
      </div>
      <ul className="rows">
        {incidents.slice(0, 4).map((i) => (
          <li key={i.id}>
            <Link to="/pms/incidents" className="row">
              <span className={`row__icon row__icon--${INCIDENT_TONE[i.status] ?? 'yellow'}`}><Icon name="alert" size={15} /></span>
              <span className="row__main">
                <span className="row__title">{i.title}</span>
                <span className="row__meta">{PROPS[i.property]?.name ?? i.property} · {i.type}{i.openedAt ? ` · ${hoursSince(i.openedAt)}h ago` : ''}</span>
              </span>
              <span className="row__side"><span className={`chip chip--${INCIDENT_TONE[i.status] ?? 'white'}`}>{i.status}</span></span>
            </Link>
          </li>
        ))}
        {incidents.length === 0 && <li className="empty">No incidents open.</li>}
      </ul>
    </div>
  );
}

/* ---------- Right rail: mini calendar + the day's timeline from Hospitable ---------- */

export function TodayRail({ events, connected }) {
  const [day, setDay] = useState(() => new Date());
  const shown = useMemo(() => events.filter((e) => isSameDay(e.start, day)).sort((a, b) => a.start - b.start), [events, day]);
  const nowMin = minutesOf(new Date());
  const nowIdx = isToday(day) ? shown.findIndex((e) => minutesOf(e.start) > nowMin) : -1;

  return (
    <aside className="page__rail dash-rail">
      <MiniCalendar value={day} onChange={setDay} hasEvents={(d) => events.some((e) => isSameDay(e.start, d))} />
      <div>
        <h2 className="dash-rail__date">{fmtLongDate(day)}</h2>
        <div className="spread" style={{ margin: '0.4rem 0 0.6rem' }}>
          <span className="panel__sub">{isToday(day) ? "Today at the homes" : 'At the homes'}</span>
          <span className="muted" style={{ fontSize: '0.7rem' }}>home-clock times</span>
        </div>
        {shown.length === 0 && <div className="empty">{connected ? 'Nothing booked that day.' : 'Hospitable is not connected.'}</div>}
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
                    <span className="tl__icon"><Icon name={KINDS[e.kind]?.icon ?? 'calendar'} size={14} /></span>
                    <div>
                      <div className="tl__title">{e.title}</div>
                      <div className="tl__meta">{e.property?.short} · {e.place}{e.note ? ` · ${e.note}` : ''}{e.status ? ` · ${e.status}` : ''}</div>
                      <div className="tl__meta">{fmtTime(e.start)} – {fmtTime(e.end)}</div>
                      {e.people?.length > 0 && (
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

/* ---------- Page ---------- */

function Dashboard() {
  const { user } = useAuth();
  if (user?.role === 'marketing') return <MarketingHome />;
  if (user?.role === 'ops') return <OpsHome />;
  return <CeoHome user={user} />;
}

function CeoHome({ user }) {
  const waiting = useWaiting();
  const campaigns = useCampaigns();
  const h = useHospitable();
  const homesLive = useHomesLive();
  const events = useScheduleEvents();
  const incidents = openIncidents(useIncidents());
  const connected = h.status === 'live';
  const reservations = h.data?.reservations ?? [];
  const todayCount = events.filter((e) => isToday(e.start)).length;
  const monday = startOfWeek(new Date());
  const sunday = addDays(monday, 7);
  const weekCount = events.filter((e) => e.start >= monday && e.start < sunday).length;

  return (
    <div className="page page--rail">
      <div className="page__main">
        <div className="page-head">
          <div>
            <h1 className="page-head__title">{greeting()}, {user?.name}</h1>
            <p className="page-head__lede">
              {waiting.length === 0 ? 'Nothing is waiting for your approval' : `${waiting.length} approval${waiting.length === 1 ? ' is' : 's are'} waiting for you`}
              {connected ? `, ${todayCount} thing${todayCount === 1 ? '' : 's'} happen${todayCount === 1 ? 's' : ''} at the homes today and ${weekCount} this week.` : '. Hospitable is not connected, so bookings, revenue and the schedule are empty until it is.'}
              {' '}Everything on this page is live or empty; nothing is sample data.
            </p>
          </div>
        </div>

        {!connected && h.status !== 'loading' && (
          <Panel tone="yellow" shape="cross">
            <div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Hospitable is not connected</div>
            <div style={{ fontSize: '0.84rem', marginTop: 4 }}>{h.note || 'The API is not answering.'}</div>
          </Panel>
        )}

        <div className="spread">
          <span className="eyebrow">Portfolio</span>
          <Link to="/pms/bookings" className="link" style={{ fontSize: '0.76rem' }}>Bookings …</Link>
        </div>

        <div className="dash-stats">
          <OccupancyPanel homes={homesLive.homes} reservations={reservations} connected={connected} />
          <RevenuePanel homes={homesLive.homes} reservations={reservations} connected={connected} />
          <TodayPanel events={events} connected={connected} />
          <ApprovalsPanel waiting={waiting} escalations={incidents.filter((i) => i.status === 'escalated').length} />
        </div>

        <ReportHighlights tone="white" />

        <ApprovalsList waiting={waiting} />

        <CampaignsList campaigns={campaigns} />

        <PropertyStrip homes={homesLive.homes} />

        <IncidentList incidents={incidents} />
      </div>

      <TodayRail events={events} connected={connected} />
    </div>
  );
}

export default Dashboard;
