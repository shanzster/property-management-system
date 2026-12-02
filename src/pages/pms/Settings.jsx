import { lazy, Suspense, useState } from 'react';
import Panel from '../../components/pms/Panel/Panel';
import Icon from '../../components/pms/Icon/Icon';
import { PLATFORMS } from '../../data/social';
import { INTEGRATIONS, USERS, TARGETS, SPEND_RULES, ATTRIBUTION, JOBS } from '../../data/admin';
import { ago, money, pct } from '../../utils/format';
import CloudinaryMeter from '../../components/pms/CloudinaryMeter/CloudinaryMeter';
const Brain3D = lazy(() => import('../../components/pms/Brain3D/Brain3D'));
import { Link } from 'react-router-dom';
import './Settings.css';

const TABS = [['brain', 'Business Brain'], ['integrations', 'Integrations'], ['users', 'Users'], ['targets', 'Targets'], ['spend', 'Spend & pricing'], ['attribution', 'Attribution'], ['automations', 'Automations']];
const STATUS_TONE = { Connected: 'green', 'Needs reconnect': 'yellow', 'Not connected': 'white' };

function Toggle({ on, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`set-toggle ${on ? 'is-on' : ''}`} onClick={() => onChange(!on)}>
      <span className="set-toggle__knob" />
    </button>
  );
}

function Integrations() {
  const needs = INTEGRATIONS.filter((i) => i.status !== 'Connected').length;
  return (
    <>
      <div className="hstack">
        <span className="chip chip--green chip--lg">{INTEGRATIONS.length - needs} connected</span>
        <span className="chip chip--yellow chip--lg">{needs} need attention</span>
      </div>
      <div className="set-grid">
        <CloudinaryMeter />
        {INTEGRATIONS.map((i) => (
          <Panel key={i.id} tone={i.status === 'Connected' ? 'white' : i.status === 'Needs reconnect' ? 'yellow' : 'beige'} className="set-int">
            <div className="spread" style={{ marginBottom: '0.4rem' }}>
              <strong>{i.name}</strong>
              <span className={`chip chip--${STATUS_TONE[i.status]}`}>{i.status}</span>
            </div>
            <dl className="facts set-int__facts">
              <dt>Account</dt><dd>{i.account}</dd>
              <dt>Scope</dt><dd>{i.scope}</dd>
              <dt>Last sync</dt><dd>{i.lastSync ? `${ago(i.lastSync)} ago` : '—'}</dd>
              <dt>Last error</dt><dd>{i.lastError ?? <span className="muted">none</span>}</dd>
            </dl>
            <div className="set-int__foot">
              {i.status === 'Connected' ? <button type="button" className="btn btn--ghost btn--sm">Sync now</button> : <button type="button" className="btn btn--sm">{i.status === 'Needs reconnect' ? 'Reconnect' : 'Connect'}</button>}
            </div>
          </Panel>
        ))}
      </div>
    </>
  );
}

function Users() {
  const [users, setUsers] = useState(USERS);
  return (
    <Panel tone="white" title="Users and roles" sub="Deactivating a user starts the access-removal checklist (codes, Slack, Drive, Hospitable)." action={<button type="button" className="btn btn--sm"><Icon name="plus" size={13} strokeWidth={2.4} /> Add user</button>}>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Name</th><th>Role</th><th>Last seen</th><th>Active</th><th /></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td><span className="hstack"><span className={`avatar ${u.roleTone ? `avatar--${u.roleTone}` : ''}`}>{u.name.slice(0, 2).toUpperCase()}</span> {u.name}</span></td>
                <td><span className={`chip ${u.roleTone ? `chip--${u.roleTone}` : ''}`}>{u.role}</span></td>
                <td className="muted">{ago(u.lastSeen)} ago</td>
                <td><Toggle on={u.active} label={`${u.name} active`} onChange={(v) => setUsers((xs) => xs.map((x) => (x.id === u.id ? { ...x, active: v } : x)))} /></td>
                <td className="num">{u.id !== 'sean' && <button type="button" className="btn btn--light btn--sm" onClick={() => setUsers((xs) => xs.map((x) => (x.id === u.id ? { ...x, active: false } : x)))}>Deactivate</button>}</td>
              </tr>
            ))}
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
      <Panel tone="white" title="Inventory reorder points">
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Item</th><th>Property</th><th className="num">Reorder at</th><th className="num">Target</th></tr></thead>
            <tbody>{TARGETS.inventory.map((i) => <tr key={i.item + i.property}><td>{i.item}</td><td>{i.property}</td><td className="num">{i.reorderAt}</td><td className="num">{i.target}</td></tr>)}</tbody>
          </table>
        </div>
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

function Automations() {
  const [jobs, setJobs] = useState(JOBS);
  return (
    <Panel tone="white" title="Viktor's jobs" sub="Each job has a run log and an on/off switch" action={<span className="chip chip--green">{jobs.filter((j) => j.on).length} running</span>}>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Job</th><th>Schedule</th><th>Last run</th><th>Status</th><th>On</th></tr></thead>
          <tbody>
            {jobs.map((j) => (
              <tr key={j.id}>
                <td>{j.name}</td>
                <td className="muted">{j.schedule}</td>
                <td className="muted">{j.lastRun ? `${ago(j.lastRun)} ago` : '—'}</td>
                <td><span className={`chip ${j.status === 'OK' ? 'chip--green' : j.status.startsWith('Fired') ? 'chip--yellow' : 'chip--white'}`}>{j.status}</span></td>
                <td><Toggle on={j.on} label={`${j.name} on`} onChange={(v) => setJobs((xs) => xs.map((x) => (x.id === j.id ? { ...x, on: v } : x)))} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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
          <p className="page-head__lede">The Business Brain, integrations, users, targets, spend and pricing authority, attribution rules and the automation jobs. CEO only.</p>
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
