import { Link } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import ShiftCard from '../../components/pms/ShiftCard/ShiftCard';
import ReportHighlights from '../../components/pms/ReportHighlights/ReportHighlights';
import { useAuth } from '../../context/AuthContext';
import { memberFor } from '../../data/team';
import { greeting, fmtTime12, isToday, addDays, startOfWeek } from '../../utils/dates';
import { PLATFORM, STATUS, CADENCE, PLATFORMS } from '../../data/social';
import { useSocialPosts } from '../../data/socialStore';
import { INBOX, CAMPAIGNS, AD_TARGETS, CRM_STATS } from '../../data/marketing';
import { PRIORITY } from '../../data/ops';
import { useTasks } from '../../data/taskStore';
import { awaitingApproval } from '../../data/socialStore';
import { scorecard, COMMENTS, AUTHORS, weekKey } from '../../data/scorecards';
import { PROPERTIES } from '../../data/pms';
import { PLACES, seasonFor } from '../../data/places';
import { useHomesLive, useOpenDates } from '../../services/hospitable';
import { useKlaviyo } from '../../services/klaviyo';
import { useMeta } from '../../services/meta';
import { PROPS as SOCIAL_PROPS } from '../../data/social';
import { useWeather, describeWeather, localTime } from '../../hooks/useWeather';
import { fmtShort, money, num } from '../../utils/format';
import './Dashboard.css';
import './Home.css';

function hoursSince(v) {
  if (typeof v === 'number') return v;
  return (Date.now() - new Date(v).getTime()) / 36e5;
}

/** Sean's home: marketing only. */
function MarketingHome() {
  const { user } = useAuth();
  const weather = useWeather();
  const POSTS = useSocialPosts();
  const TASKS = useTasks();
  const homes = useHomesLive();
  const klaviyo = useKlaviyo();
  const kl = klaviyo.status === 'live' && klaviyo.data ? { open: klaviyo.data.totals30.openRate, contacts: klaviyo.data.listSize, live: true } : { open: CRM_STATS.openRate30, contacts: CRM_STATS.contacts, live: false };
  const openDates = useOpenDates(90);
  const gapRows = Object.entries(openDates.byHome)
    .flatMap(([id, g]) => g.gaps.map((gap) => ({ ...gap, home: id })))
    .filter((g) => g.nights >= 2)
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(0, 8);
  const fmtGap = (s) => new Date(`${s}T12:00:00`).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  const waiting = awaitingApproval(POSTS);
  const declined = POSTS.filter((p) => p.status === 'declined');
  const monday = startOfWeek(new Date());
  const weekPosts = POSTS.filter((p) => p.start >= monday && p.start < addDays(monday, 7) && p.status !== 'idea');
  const cadenceTotal = Object.values(CADENCE).reduce((s, n) => s + n, 0);
  const gaps = PLATFORMS.reduce((s, pl) => s + Math.max(0, CADENCE[pl.id] - weekPosts.filter((p) => p.platform === pl.id).length), 0);
  const todayPosts = POSTS.filter((p) => isToday(p.start)).sort((a, b) => a.start - b.start);
  const meta = useMeta();
  const openInbox = (meta.status === 'live' && meta.data ? meta.data.inbox.map((i) => ({ ...i, receivedAt: new Date(i.receivedAt) })) : INBOX).filter((i) => i.open);
  const overSla = openInbox.filter((i) => hoursSince(i.receivedAt) > 24);
  const spend = CAMPAIGNS.reduce((s, c) => s + (c.spend ?? 0), 0);
  const conv = CAMPAIGNS.reduce((s, c) => s + (c.conversions ?? 0), 0);
  const cpb = conv ? Math.round(spend / conv) : 0;
  const myTasks = TASKS.filter((t) => t.assignee === 'sean' && t.status === 'open');
  const card = scorecard('sean', 0);
  const latest = COMMENTS.filter((c) => c.person === 'sean' && c.week === weekKey(0) && c.author !== 'sean').slice(-1)[0];

  return (
    <div className="page page--rail">
      <div className="page__main">
        <div className="page-head">
          <div>
            <h1 className="page-head__title">{greeting()}, {user?.name}</h1>
            <p className="page-head__lede">
              {todayPosts.length} posts go out today, {openInbox.length} conversations are waiting in the inbox and the week is scoring {card.score} so far.
              {gaps > 0 ? ` ${gaps} cadence gaps to fill before Sunday.` : ' Cadence is covered for the week.'}
              {waiting.length ? ` ${waiting.length} post${waiting.length === 1 ? '' : 's'} waiting on Yash and Khush.` : ''}
              {declined.length ? ` ${declined.length} declined to revise.` : ''}
            </p>
          </div>
          <div className="page-head__tools">
            <Link to="/pms/social" className="btn"><Icon name="plus" size={14} strokeWidth={2.4} /> Add post</Link>
          </div>
        </div>

        <div className="section-head">
          <h2>Your homes</h2>
          <Link to="/pms/globe" className="link" style={{ fontSize: '0.78rem' }}>Open the globe</Link>
        </div>
        <div className="home-homes">
          {PROPERTIES.map((p) => {
            const place = PLACES[p.id];
            const h = homes.homes[p.id];
            const live = h.live;
            const w = weather.byId[p.id];
            const wd = describeWeather(w.code);
            const season = seasonFor(place);
            const next = h.next;
            const posts = weekPosts.filter((x) => x.property.short === p.tag).length;
            const inbox = openInbox.filter((i) => i.property === p.tag).length;
            return (
              <Link key={p.id} to={`/pms/homes/${p.id}`} className={`panel panel--${p.tone} home-home`}>
                <div className="home-home__top">
                  <span className="home-home__name">{p.name} <span className="chip chip--ghost">{p.tag}</span></span>
                  <span className="home-home__live" title={`${live.label}, ${live.detail}`}><span className={`status__led status__led--${live.tone}`} /> {live.label.split(' · ')[0]}</span>
                </div>
                <div className="panel__sub home-home__sub">
                  {p.location} · {localTime(place.tz)} · <Icon name={wd.icon} size={12} /> {w.temp}° {wd.label}
                </div>
                <div className="home-home__stats">
                  <div><span className="stat__value">{h.occupancy30 == null ? '—' : `${Math.round(h.occupancy30 * 100)}%`}</span><span className="stat__label">Occ. 30d</span></div>
                  <div><span className="stat__value">{h.revenueMtd == null ? '—' : money(h.revenueMtd)}</span><span className="stat__label">Rev. MTD</span></div>
                  <div><span className="stat__value">{posts}</span><span className="stat__label">Posts this wk</span></div>
                  <div><span className="stat__value">{inbox}</span><span className="stat__label">Inbox open</span></div>
                </div>
                <div className="home-home__foot">
                  <span className={`chip chip--${season.tone === 'muted' ? 'white' : season.tone}`}>{season.label}</span>
                  <span className="muted">{next ? `Next arrival ${fmtShort(next.checkIn)} · ${next.guests} guests` : h.source === 'missing' ? 'Not in Hospitable yet' : 'No upcoming arrival'}</span>
                  {h.source === 'hospitable' ? <span className="chip chip--green home-home__src" title={homes.fetchedAt ? `Hospitable, fetched ${homes.fetchedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Hospitable'}><span className="dot dot--live" /> Live</span> : <span className="chip chip--white home-home__src">{h.source === 'missing' ? 'Not in Hospitable' : h.source === 'loading' ? 'Loading…' : 'Sample'}</span>}
                </div>
              </Link>
            );
          })}
        </div>

        <Panel tone={gapRows.length ? 'yellow' : 'white'} shape="cross" className="home-gaps" title="Open dates to market" sub={openDates.status === 'live' ? `From Hospitable · next 90 days · ${Object.values(openDates.byHome).map((g) => `${g.name}: ${g.openNights} open nights`).join(' · ')}` : 'Needs Hospitable (start the API) to show which nights are still unsold'} action={<span className="hstack"><Link to="/pms/bookings" className="link" style={{ fontSize: '0.74rem' }}>All bookings</Link><Link to="/pms/social?view=monthly" className="link" style={{ fontSize: '0.74rem' }}>Open calendar</Link></span>}>
          {openDates.status === 'live' && gapRows.length === 0 && <div className="muted" style={{ fontSize: '0.78rem' }}>Every night in the next 90 days has guests. Nothing to push.</div>}
          <div className="home-gaps__list">
            {gapRows.map((g) => (
              <Link key={`${g.home}-${g.start}`} to={`/pms/social?date=${g.start}&view=monthly`} className="home-gap" title="Plan posts for these dates">
                <span className={`chip chip--${SOCIAL_PROPS[g.home] ? (g.home === 'a22' ? 'yellow' : g.home === 'samaya' ? 'pink' : 'blue') : 'white'}`}>{SOCIAL_PROPS[g.home]?.short ?? g.home}</span>
                <span className="home-gap__dates">{fmtGap(g.start)}{g.nights > 1 ? ` – ${fmtGap(g.end)}` : ''}</span>
                <span className="home-gap__meta">{g.nights} night{g.nights === 1 ? '' : 's'} open{g.weekend ? ' · weekend' : ''}</span>
                {g.soon && <span className="chip chip--coral">Soon</span>}
                <Icon name="chevronRight" size={13} />
              </Link>
            ))}
          </div>
        </Panel>

        <div className="dash-stats">
          <Panel tone="yellow" shape="cross" className="dash-stat dash-stat--short">
            <h2 className="panel__title">Posting this week:</h2>
            <div className="stat-row">
              <div className="stat"><span className="stat__value">{weekPosts.length}/{cadenceTotal}</span><span className="stat__label">vs cadence</span></div>
              <div className="stat"><span className="stat__value">{gaps}</span><span className="stat__label">Gaps</span></div>
              <div className="stat"><span className="stat__value">{weekPosts.filter((p) => p.status === 'review').length}</span><span className="stat__label">In review</span></div>
            </div>
            <div className="home-platforms">
              {PLATFORMS.map((pl) => {
                const n = weekPosts.filter((p) => p.platform === pl.id).length;
                return <span key={pl.id} className={`chip ${n >= CADENCE[pl.id] ? 'chip--ink' : 'chip--white'}`}><Icon name={pl.icon} size={11} /> {n}/{CADENCE[pl.id]}</span>;
              })}
            </div>
          </Panel>
          <Panel tone="pink" shape="heart" className="dash-stat dash-stat--short">
            <div className="spread"><h2 className="panel__title">Social inbox:</h2><span className="chip chip--white" title="Needs a Meta page token">Sample</span></div>
            <div className="stat-row">
              <div className="stat"><span className="stat__value">{openInbox.length}</span><span className="stat__label">Open</span></div>
              <div className="stat"><span className="stat__value">{overSla.length}</span><span className="stat__label">Past 24h SLA</span></div>
              <div className="stat"><span className="stat__value">91%</span><span className="stat__label">SLA hit, 30d</span></div>
            </div>
            <div className="dash-seg" aria-hidden="true">
              <span style={{ flex: openInbox.length - overSla.length || 1, background: 'color-mix(in srgb, var(--cc-text) 70%, transparent)' }} />
              <span style={{ flex: overSla.length || 1, background: 'var(--cc-coral)' }} />
            </div>
          </Panel>
          <Panel tone="green" shape="triangle" className="dash-stat dash-stat--short">
            <div className="spread"><h2 className="panel__title">Ads, month to date:</h2><span className="chip chip--white" title="Needs Google Ads and Meta credentials">Sample</span></div>
            <div className="stat-row">
              <div className="stat"><span className="stat__value">${spend.toLocaleString()}</span><span className="stat__label">Blended spend</span></div>
              <div className="stat"><span className="stat__value">${cpb}</span><span className="stat__label">Per booking · target ${AD_TARGETS.costPerBooking}</span></div>
              <div className="stat"><span className="stat__value">{conv}</span><span className="stat__label">Direct bookings</span></div>
            </div>
          </Panel>
          <Panel tone="blue" shape="star" className="dash-stat dash-stat--short">
            <div className="spread"><h2 className="panel__title">Email (Klaviyo):</h2>{kl.live ? <span className="chip chip--green" title={klaviyo.fetchedAt ? `Klaviyo, fetched ${klaviyo.fetchedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Klaviyo'}><span className="dot dot--live" /> Live</span> : <span className="chip chip--white" title={klaviyo.note || 'Needs a Klaviyo private key'}>{klaviyo.status === 'loading' || klaviyo.status === 'idle' ? 'Loading…' : 'Sample'}</span>}</div>
            <div className="stat-row">
              <div className="stat"><span className="stat__value">{kl.open != null ? `${Math.round(kl.open * 1000) / 10}%` : '—'}</span><span className="stat__label">Open rate 30d</span></div>
              <div className="stat"><span className="stat__value">{Math.round(CRM_STATS.openFloor * 100)}%</span><span className="stat__label">Floor</span></div>
              <div className="stat"><span className="stat__value">{kl.contacts != null ? kl.contacts.toLocaleString() : '—'}</span><span className="stat__label">Contacts</span></div>
            </div>
          </Panel>
        </div>

        <ReportHighlights tone="white" />

        <div className="dash-split">
          <div>
            <div className="section-head">
              <h2>Today&apos;s posts</h2>
              <Link to="/pms/social" className="link" style={{ fontSize: '0.78rem' }}>Open calendar</Link>
            </div>
            {todayPosts.length === 0 && <div className="empty">Nothing scheduled today.</div>}
            <ul className="rows">
              {todayPosts.map((p) => (
                <li key={p.id}>
                  <Link to="/pms/social" className="row">
                    <span className={`pmark pmark--${p.platform}`} style={{ width: 36, height: 36 }}><Icon name={PLATFORM[p.platform].icon} size={15} /></span>
                    <span className="row__main">
                      <span className="row__title">{p.title}</span>
                      <span className="row__meta">{fmtTime12(p.start)} · {p.property.short} · {PLATFORM[p.platform].publish}</span>
                    </span>
                    <span className="row__side"><span className={`chip ${STATUS[p.status].tone ? `chip--${STATUS[p.status].tone}` : ''}`}>{STATUS[p.status].label}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div className="section-head">
              <h2>Needs a reply</h2>
              <Link to="/pms/social-inbox" className="link" style={{ fontSize: '0.78rem' }}>Open inbox</Link>
            </div>
            <ul className="rows">
              {openInbox.slice(0, 5).map((i) => {
                const h = hoursSince(i.receivedAt);
                const left = Math.round(24 - h);
                return (
                  <li key={i.id}>
                    <Link to="/pms/social-inbox" className="row">
                      <span className={`pmark pmark--${i.platform}`} style={{ width: 36, height: 36 }}><Icon name={PLATFORM[i.platform].icon} size={15} /></span>
                      <span className="row__main">
                        <span className="row__title">{i.author} · {i.kind}</span>
                        <span className="row__meta">{i.snippet}</span>
                      </span>
                      <span className="row__side"><span className={`chip ${left < 0 ? 'chip--coral' : left < 12 ? 'chip--yellow' : 'chip--green'}`}>{left < 0 ? `${-left}h over SLA` : `${left}h left`}</span></span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>

      <aside className="page__rail">
        <ShiftCard member={memberFor(user)} compact />
        {(() => {
          const ig = meta.status === 'live' ? meta.data?.instagram : null;
          const t = ig?.totals?.d28 ?? {};
          return (
            <Panel tone="white" title="Socials · 28 days" sub={ig ? `${ig.handle} · live from Meta` : 'Instagram, live from Meta when the API is up'} action={<Link to="/pms/analytics" className="link" style={{ fontSize: '0.74rem' }}>Analytics</Link>}>
              {!ig && <div className="muted" style={{ fontSize: '0.78rem' }}>{meta.status === 'loading' || meta.status === 'idle' ? 'Asking Meta…' : 'Not connected right now.'}</div>}
              {ig && (
                <div className="home-socials">
                  <div><strong className="tabular">{num(t.views ?? 0)}</strong><small>views</small></div>
                  <div><strong className="tabular">{num(t.total_interactions ?? 0)}</strong><small>engagement</small></div>
                  <div><strong className="tabular">{num(t.reach ?? 0)}</strong><small>reach</small></div>
                  <div><strong className="tabular">+{num(ig.newFollowers28 ?? 0)}</strong><small>followers</small></div>
                </div>
              )}
            </Panel>
          );
        })()}
        <Panel tone="pink" shape="heart" className="home-score">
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

        <Panel tone="white" title="My tasks" action={<Link to="/pms/tasks" className="link" style={{ fontSize: '0.74rem' }}>All</Link>}>
          <ul className="rows">
            {myTasks.map((t) => (
              <li key={t.id} className="row row--static" style={{ padding: '0.5rem 0.6rem' }}>
                <span className="row__main">
                  <span className="row__title" style={{ fontSize: '0.8rem' }}>{t.title}</span>
                  <span className="row__meta">{t.linked ?? t.id}</span>
                </span>
                <span className="row__side"><span className={`chip chip--${PRIORITY[t.priority]?.tone ?? ''}`}>{PRIORITY[t.priority]?.label ?? t.priority}</span></span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel tone="beige" title="Quick links">
          <div className="home-links">
            <Link to="/pms/website" className="btn btn--light btn--sm">Website</Link>
            <Link to="/pms/email-marketing" className="btn btn--light btn--sm">Email</Link>
            <Link to="/pms/ads" className="btn btn--light btn--sm">Ads</Link>
            <Link to="/pms/crm" className="btn btn--light btn--sm">CRM</Link>
            <Link to="/pms/newsletter" className="btn btn--light btn--sm">Newsletter</Link>
            <Link to="/pms/library" className="btn btn--light btn--sm">Brand guidelines</Link>
          </div>
        </Panel>
      </aside>
    </div>
  );
}

export default MarketingHome;
