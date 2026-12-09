import { lazy, Suspense, useState } from 'react';
import Panel from '../../components/pms/Panel/Panel';
import Icon from '../../components/pms/Icon/Icon';
import { PLATFORMS } from '../../data/social';
import { TARGETS, SPEND_RULES, ATTRIBUTION } from '../../data/admin';
import { DEV_ACCOUNTS } from '../../services/auth';
import { useApiHealth } from '../../services/health';
import { useHospitable } from '../../services/hospitable';
import { useKlaviyo } from '../../services/klaviyo';
import { useMeta } from '../../services/meta';
import { useSocialSync } from '../../data/socialStore';
import { useTeamPresence, PRESENCE_LABEL, PRESENCE_TONE } from '../../data/chatStore';
import { ago, money, pct } from '../../utils/format';
import CloudinaryMeter from '../../components/pms/CloudinaryMeter/CloudinaryMeter';
const Brain3D = lazy(() => import('../../components/pms/Brain3D/Brain3D'));
import { Link } from 'react-router-dom';
import './Settings.css';

const TABS = [['brain', 'Business Brain'], ['integrations', 'Integrations'], ['users', 'Users'], ['targets', 'Targets'], ['spend', 'Spend & pricing'], ['attribution', 'Attribution'], ['automations', 'Automations']];
/**
 * What is really wired, from the API's health check and the client services.
 * No invented accounts or sync times: a line is Connected when the key is on
 * the API and the data is arriving, otherwise it says what is missing.
 */
function Integrations() {
  const health = useApiHealth();
  const hosp = useHospitable();
  const klav = useKlaviyo();
  const meta = useMeta();
  const sync = useSocialSync();
  const up = health.status === 'live';
  const h = health.data ?? {};
  const pubs = Object.entries(h.publishers ?? {}).filter(([, on]) => on).map(([k]) => k);
  const loading = health.status === 'loading';
  const rows = [
    { id: 'api', name: 'Node API', scope: 'Publishing, Hospitable, Klaviyo, Meta, email previews, Ask the SOPs', on: up, detail: up ? `Answering · model ${h.model ?? '?'}` : health.note },
    { id: 'firebase', name: 'Firebase (Firestore)', scope: 'Posts, approvals, tasks, chat, incidents, timesheets, notebooks', on: sync.status === 'live', detail: sync.status === 'live' ? `Project ${sync.project}` : sync.note },
    { id: 'hospitable', name: 'Hospitable', scope: 'Reservations, homes, guest inbox, schedule', on: Boolean(h.hospitable), detail: hosp.status === 'live' ? 'Reading live' : hosp.note || (up ? 'No HOSPITABLE_TOKEN on the API' : 'Needs the API') },
    { id: 'klaviyo', name: 'Klaviyo', scope: 'List, campaigns, flows, email previews', on: Boolean(h.klaviyo), detail: klav.status === 'live' ? 'Reading live' : klav.note || (up ? 'No KLAVIYO_API_KEY on the API' : 'Needs the API') },
    { id: 'meta', name: 'Meta (Instagram + Facebook)', scope: 'Social inbox, insights, ads', on: Boolean(h.meta), detail: meta.status === 'live' ? (meta.data?.ads?.enabled ? 'Inbox, stats and ads live' : 'Inbox and stats live · ad account not assigned yet') : meta.note || (up ? 'No META_PAGE_ACCESS_TOKEN on the API' : 'Needs the API') },
    { id: 'publish', name: 'Auto-posting', scope: 'Approved posts go out on their own at their time', on: pubs.length > 0, detail: pubs.length ? `On for ${pubs.join(', ')}` : up ? 'Off: no platform has publishing tokens' : 'Needs the API' },
    { id: 'google', name: 'Google (Search Console + GA4)', scope: 'Website traffic', on: Boolean(h.google?.enabled), detail: h.google?.enabled ? [h.google.searchConsole && 'Search Console', h.google.ga4 && 'GA4'].filter(Boolean).join(' + ') : 'No service-account key yet (docs/setup-webflow-search-console.md)' },
    { id: 'media', name: 'Cloudinary', scope: 'Photos, videos, report PDFs', on: Boolean(h.media), detail: h.media ? 'Uploads on' : 'No Cloudinary keys on the API' },
    { id: 'sop', name: 'SOP index', scope: 'Ask the SOPs, SOP library', on: Boolean(h.sop), detail: h.sop ? 'Index loaded' : 'server/data/sop-index.json missing or no Anthropic key' },
    { id: 'googleads', name: 'Google Ads', scope: 'Search campaigns', on: false, detail: 'No integration yet' },
    { id: 'baselane', name: 'Baselane', scope: 'Payouts, bills, receipts', on: false, detail: 'No integration yet' },
    { id: 'pricelabs', name: 'PriceLabs', scope: 'Pricing', on: false, detail: 'No integration yet' },
  ];
  const connected = rows.filter((r) => r.on).length;
  return (
    <>
      <div className="hstack">
        <span className="chip chip--green chip--lg">{loading ? '…' : connected} connected</span>
        <span className="chip chip--yellow chip--lg">{loading ? '…' : rows.length - connected} not connected</span>
        <button type="button" className="btn btn--ghost btn--sm" onClick={health.reload}><Icon name="refresh" size={13} /> Check again</button>
      </div>
      <div className="set-grid">
        <CloudinaryMeter />
        {rows.map((i) => (
          <Panel key={i.id} tone={i.on ? 'white' : 'beige'} className="set-int">
            <div className="spread" style={{ marginBottom: '0.4rem' }}>
              <strong>{i.name}</strong>
              <span className={`chip ${loading ? 'chip--white' : i.on ? 'chip--green' : 'chip--yellow'}`}>{loading ? 'Checking…' : i.on ? 'Connected' : 'Not connected'}</span>
            </div>
            <dl className="facts set-int__facts">
              <dt>Scope</dt><dd>{i.scope}</dd>
              <dt>State</dt><dd>{loading ? 'Asking the API…' : i.detail || '—'}</dd>
            </dl>
          </Panel>
        ))}
      </div>
    </>
  );
}

/** The four PMS logins and whether they are in the PMS right now (chat presence). */
function Users() {
  const team = useTeamPresence();
  return (
    <Panel tone="white" title="Users and roles" sub="Who can sign in to the PMS. Presence comes from the team chat heartbeat.">
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Name</th><th>Role</th><th>Now</th><th>Last seen</th></tr></thead>
          <tbody>
            {DEV_ACCOUNTS.map((u) => {
              const p = team.find((m) => m.id === u.username);
              const state = p?.state ?? 'offline';
              return (
                <tr key={u.username}>
                  <td><span className="hstack"><span className={`avatar ${p?.tone ? `avatar--${p.tone}` : ''}`}>{u.name.slice(0, 2).toUpperCase()}</span> {u.name}</span></td>
                  <td><span className="chip chip--white">{u.roleLabel}</span></td>
                  <td><span className={`chip ${PRESENCE_TONE[state] ? `chip--${PRESENCE_TONE[state]}` : 'chip--ghost'}`}>{PRESENCE_LABEL[state]}</span></td>
                  <td className="muted">{p?.lastSeen ? `${ago(p.lastSeen)} ago` : 'not yet'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function Targets() {
  return (
    <div className="grid-2">
      <Panel tone="white" title="Monthly revenue and occupancy" sub="Per property">
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Property</th><th className="num">Revenue</th><th className="num">Occupancy</th></tr></thead>
            <tbody>{TARGETS.properties.map((p) => <tr key={p.id}><td>{p.name}</td><td className="num">{money(p.revenue)}</td><td className="num">{pct(p.occupancy, 0)}</td></tr>)}</tbody>
          </table>
        </div>
      </Panel>
      <Panel tone="white" title="Ads and email">
        <dl className="facts">
          <dt>Cost per booking, Google</dt><dd>{money(TARGETS.costPerBooking.google)}</dd>
          <dt>Cost per booking, Meta</dt><dd>{money(TARGETS.costPerBooking.meta)}</dd>
          <dt>Minimum email open rate</dt><dd>{pct(TARGETS.minOpenRate, 0)}</dd>
        </dl>
      </Panel>
      <Panel tone="white" title="Posting cadence" sub="Per platform per week; the content calendar shows gaps against these">
        <ul className="rows">
          {PLATFORMS.map((p) => (
            <li key={p.id} className="row row--static">
              <span className={`pmark pmark--${p.id}`}><Icon name={p.icon} size={13} /></span>
              <span className="row__main"><span className="row__title">{p.label}</span><span className="row__meta">{p.publish}</span></span>
              <span className="chip chip--white">{TARGETS.cadence[p.id]} / week</span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

function Spend() {
  return (
    <div className="grid-2">
      <Panel tone="yellow" shape="cross" title="Spend authority">
        <div className="stat"><span className="stat__value">{money(SPEND_RULES.limit)}</span><span className="stat__label">Limit without approval</span></div>
        <p className="panel__sub" style={{ marginTop: '0.6rem' }}>Routine and under the limit: Kim pays with the virtual card. Over the limit or non-routine: an approval record first. Orders and tickets over the limit cannot move to Ordered or Approved without a CEO decision.</p>
      </Panel>
      <Panel tone="white" title="Pricing authority" sub="Which PriceLabs settings Kim may change">
        <div className="eyebrow" style={{ marginBottom: '0.3rem' }}>Without approval</div>
        <ul className="set-list">{SPEND_RULES.kimMayChange.map((r) => <li key={r}><span className="chip chip--green">OK</span> {r}</li>)}</ul>
        <div className="eyebrow" style={{ margin: '0.8rem 0 0.3rem' }}>Needs written approval</div>
        <ul className="set-list">{SPEND_RULES.needsApproval.map((r) => <li key={r}><span className="chip chip--yellow">Approval</span> {r}</li>)}</ul>
      </Panel>
    </div>
  );
}

function Attribution() {
  return (
    <Panel tone="white" title="Attribution rules" sub="How direct bookings match to campaigns; applied in order">
      <ol className="set-attr">
        {ATTRIBUTION.map((a, i) => (
          <li key={a.id}>
            <span className="set-attr__num">{i + 1}</span>
            <span className="set-attr__rule">{a.rule}</span>
            <span className="chip chip--blue">{a.weight}</span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

/** The jobs the Node API runs on its own. Running whenever the API is up; there is no per-job switch. */
const API_JOBS = [
  { id: 'scheduler', name: 'Post scheduler', schedule: 'Every minute', what: 'Publishes approved posts at their time on the platforms with auto-posting on' },
  { id: 'push', name: 'Due-post push', schedule: 'Every minute', what: 'Pushes "post due" alerts to the devices that subscribed' },
  { id: 'digest', name: 'Daily chat digest', schedule: '17:00 New York', what: 'Claude summarises each chat channel\'s day into the channel' },
  { id: 'klaviyo', name: 'Klaviyo snapshot', schedule: 'Every 15 minutes', what: 'Refreshes list, campaign and flow numbers while a page is open' },
  { id: 'hospitable', name: 'Hospitable snapshot', schedule: 'Every few minutes', what: 'Refreshes reservations, home states and the guest inbox while a page is open' },
];

function Automations() {
  const health = useApiHealth();
  const up = health.status === 'live';
  return (
    <Panel tone="white" title="Automations" sub="What runs on its own in the Node API" action={<span className={`chip ${up ? 'chip--green' : 'chip--yellow'}`}>{health.status === 'loading' ? 'Checking…' : up ? 'API running' : 'API offline'}</span>}>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Job</th><th>Schedule</th><th>What it does</th><th>State</th></tr></thead>
          <tbody>
            {API_JOBS.map((j) => (
              <tr key={j.id}>
                <td>{j.name}</td>
                <td className="muted">{j.schedule}</td>
                <td className="muted" style={{ whiteSpace: 'normal', minWidth: 260 }}>{j.what}</td>
                <td><span className={`chip ${up ? 'chip--green' : 'chip--white'}`}>{up ? 'Running' : 'Stopped'}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!up && health.status !== 'loading' && <p className="muted" style={{ fontSize: '0.76rem', marginTop: '0.6rem' }}>{health.note}</p>}
    </Panel>
  );
}

function BrainTab() {
  return (
    <>
      <div className="spread" style={{ marginBottom: '0.6rem' }}>
        <p className="muted" style={{ margin: 0, fontSize: '0.8rem' }}>Every file in 01_BUSINESS BRAIN and how they link, as the brain it is. Drag to turn, scroll to zoom, click a file to see what it points to and what points to it, or pick a project to see what it loads.</p>
        <Link to="/pms/brain" className="btn btn--light btn--sm"><Icon name="arrowUpRight" size={12} /> Full screen</Link>
      </div>
      <Suspense fallback={<div className="empty" style={{ height: 680 }}>Waking the brain…</div>}><Brain3D height={680} /></Suspense>
    </>
  );
}

function Settings() {
  const [tab, setTab] = useState('brain');
  return (
    <div className="page set">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Settings</h1>
          <p className="page-head__lede">The Business Brain, what is connected, who can sign in, the targets, spend and pricing authority, attribution rules and what the API runs on its own. CEO only.</p>
        </div>
        <div className="page-head__tools">
          <div className="seg">
            {TABS.map(([k, l]) => <button type="button" key={k} className={`seg__btn ${tab === k ? 'is-active' : ''}`} onClick={() => setTab(k)}>{l}</button>)}
          </div>
        </div>
      </div>

      {tab === 'brain' && <BrainTab />}
      {tab === 'integrations' && <Integrations />}
      {tab === 'users' && <Users />}
      {tab === 'targets' && <Targets />}
      {tab === 'spend' && <Spend />}
      {tab === 'attribution' && <Attribution />}
      {tab === 'automations' && <Automations />}
    </div>
  );
}

export default Settings;
