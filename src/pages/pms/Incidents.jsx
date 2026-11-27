import { useMemo, useState } from 'react';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import {
  INCIDENT_LIST, INCIDENT_TYPES, URGENCY, RECOVERY_OFFERS, EOD_DIGEST, LOST_FOUND, DAMAGE_CLAIMS, PROPS,
} from '../../data/ops';
import './Incidents.css';

function UrgencyChip({ id }) {
  const u = URGENCY[id];
  return <span className={`chip chip--${u.tone}`}>{u.label}</span>;
}

function IncidentDrawer({ i, onClose }) {
  const type = INCIDENT_TYPES[i.type];
  const [escalated, setEscalated] = useState(i.status === 'With Sean' || i.status === 'Flagged to property manager');
  const [offer, setOffer] = useState(null);
  const guestFacing = i.type === 'platform' || i.type === 'review';

  return (
    <>
      <button type="button" className="drawer-scrim" aria-label="Close" onClick={onClose} />
      <aside className="drawer" aria-label="Incident details">
        <div className="drawer__head">
          <div>
            <div className="hstack" style={{ marginBottom: '0.4rem' }}>
              <span className="chip chip--white">{i.id}</span>
              <UrgencyChip id={i.urgency} />
              <span className={`chip chip--${PROPS[i.property].tone}`}>{PROPS[i.property].short}</span>
            </div>
            <h2 className="drawer__title">{i.title}</h2>
            <div className="muted" style={{ fontSize: '0.76rem' }}>{type.label} · {i.reservation} · {i.guest} · opened {i.opened}</div>
          </div>
          <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>

        <div className="drawer__body">
          <dl className="facts">
            <dt>What Kim did</dt><dd>{i.did}</dd>
            <dt>What she needs</dt><dd>{i.needs}</dd>
            <dt>Status</dt><dd><span className={`chip chip--${i.tone}`}>{i.status}</span></dd>
            <dt>Channel</dt><dd>{URGENCY[i.urgency].channel}</dd>
          </dl>

          <Panel tone="beige" title="Allowed actions" sub={`${type.label}, per the Escalation SOP`}>
            <ol className="inc-actions">
              {type.actions.map((a) => <li key={a}>{a}</li>)}
            </ol>
          </Panel>

          <Panel tone="white" title="Script">
            <p className="inc-script">“{type.script}”</p>
            <button type="button" className="btn btn--light btn--sm" disabled={guestFacing}>{guestFacing ? 'Guest-facing reply disabled for Ops' : 'Copy to Hospitable'}</button>
          </Panel>

          {i.type === 'complaint' && (
            <Panel tone="white" title="Recovery offers" sub="Only the approved list. Anything else goes to Approvals.">
              {RECOVERY_OFFERS.map((o) => (
                <button type="button" key={o.id} className={`check ${offer === o.id ? 'is-on' : ''}`} onClick={() => setOffer(o.id)}>
                  <span className="check__box">{offer === o.id && <Icon name="check" size={11} strokeWidth={3} />}</span>
                  <span className="check__label">{o.label}<span className="muted" style={{ display: 'block', fontSize: '0.7rem' }}>{o.limit}</span></span>
                </button>
              ))}
              {i.status === 'Flagged to property manager' && <div className="chip chip--coral" style={{ marginTop: '0.5rem' }}>Guest threatens to leave: no refund until Sean decides</div>}
            </Panel>
          )}
        </div>

        <div className="drawer__foot">
          <button type="button" className="btn btn--light">Add to EOD digest</button>
          <button type="button" className="btn" disabled={escalated} onClick={() => setEscalated(true)}>{escalated ? 'Escalated to Sean' : 'Escalate to Sean'}</button>
        </div>
      </aside>
    </>
  );
}

function Incidents() {
  const [urgency, setUrgency] = useState('all');
  const [openId, setOpenId] = useState(null);
  const rows = useMemo(() => INCIDENT_LIST.filter((i) => urgency === 'all' || i.urgency === urgency), [urgency]);
  const open = INCIDENT_LIST.find((i) => i.id === openId);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Incidents</h1>
          <p className="page-head__lede">The escalation matrix as a board: what Kim handled, what needs you, and what goes in tonight&apos;s digest.</p>
        </div>
        <div className="page-head__tools">
          <button type="button" className="btn btn--light"><Icon name="file" size={14} /> Build EOD digest</button>
          <button type="button" className="btn"><Icon name="plus" size={14} strokeWidth={2.4} /> Log incident</button>
        </div>
      </div>

      <Panel tone="ink" className="inc-911">
        <span className="inc-911__badge">911</span>
        <div>
          <strong>Accident, injury, fire, gas, CO or a serious safety concern: call 911 first, log after.</strong>
          <div className="muted">Then call Sean. The PMS sends a backup Slack ping when the incident is logged as Call immediately.</div>
        </div>
        <button type="button" className="btn btn--pink btn--sm" style={{ marginLeft: 'auto' }}>Emergency contacts</button>
      </Panel>

      <div className="grid-4">
        {Object.values(URGENCY).map((u) => {
          const n = INCIDENT_LIST.filter((i) => i.urgency === u.id).length;
          return (
            <button type="button" key={u.id} className={`panel panel--${u.tone} inc-matrix ${urgency === u.id ? 'is-active' : ''}`} onClick={() => setUrgency((x) => (x === u.id ? 'all' : u.id))}>
              <div className="spread"><span className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>{u.label}</span><span className="stat__value">{n}</span></div>
              <div className="inc-matrix__ex">{u.examples}</div>
              <div className="inc-matrix__ch"><Icon name="send" size={11} /> {u.channel}</div>
            </button>
          );
        })}
      </div>

      <Panel tone="white" flush>
        <div className="inc-table-head">
          <strong>Open incidents</strong>
          <span className="hstack">
            {urgency !== 'all' && <button type="button" className="btn btn--ghost btn--sm" onClick={() => setUrgency('all')}>Clear filter</button>}
            <span className="muted" style={{ fontSize: '0.74rem' }}>{rows.length} shown</span>
          </span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Urgency</th><th>Incident</th><th>Type</th><th>Property</th><th>Reservation</th><th>What Kim did</th><th>What she needs</th><th>Status</th></tr>
            </thead>
            <tbody>
              {rows.map((i) => (
                <tr key={i.id} className="is-clickable" onClick={() => setOpenId(i.id)}>
                  <td style={{ fontWeight: 400 }}><UrgencyChip id={i.urgency} /></td>
                  <td className="inc-wrap" style={{ minWidth: 200 }}>{i.title}<span className="sub">{i.id} · {i.opened}</span></td>
                  <td><span className="hstack" style={{ gap: '0.3rem' }}><Icon name={INCIDENT_TYPES[i.type].icon} size={13} /> {INCIDENT_TYPES[i.type].label}</span></td>
                  <td><span className={`chip chip--${PROPS[i.property].tone}`}>{PROPS[i.property].short}</span></td>
                  <td>{i.reservation}<span className="sub">{i.guest}</span></td>
                  <td className="inc-wrap">{i.did}</td>
                  <td className="inc-wrap">{i.needs}</td>
                  <td><span className={`chip chip--${i.tone}`}>{i.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid-split grid-split--wide">
        <Panel tone="white" title="Yesterday's EOD digest" sub={`${EOD_DIGEST.date} · assembled from incidents, approvals and email labels`} action={<span className="chip chip--green">Sent 6:02 PM</span>}>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Property</th><th>Issue</th><th>Action</th><th>Resolution</th><th>Follow-up</th></tr></thead>
              <tbody>
                {EOD_DIGEST.rows.map((r) => (
                  <tr key={r.property + r.issue}>
                    <td><span className={`chip chip--${PROPS[r.property].tone}`}>{PROPS[r.property].short}</span></td>
                    <td style={{ fontWeight: 500 }}>{r.issue}</td>
                    <td className="inc-wrap">{r.action}</td>
                    <td className="inc-wrap">{r.resolution}</td>
                    <td className="inc-wrap">{r.followUp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted" style={{ fontSize: '0.74rem', margin: '0.7rem 0 0' }}><strong>Email:</strong> {EOD_DIGEST.email}</p>
        </Panel>

        <div className="stack">
          <Panel tone="beige" title="Lost and found" action={<span className="chip chip--white">{LOST_FOUND.length}</span>}>
            <ul className="rows">
              {LOST_FOUND.map((l) => (
                <li key={l.id} className="row row--static" style={{ background: 'var(--cc-paper)' }}>
                  <span className="row__icon row__icon--yellow"><Icon name="box" size={14} /></span>
                  <span className="row__main"><span className="row__title">{l.item}</span><span className="row__meta">{PROPS[l.property].short} · {l.guest} · found {l.found}</span></span>
                  <span className={`chip ${l.tone ? `chip--${l.tone}` : ''}`}>{l.status}</span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel tone="beige" title="Damage claims" sub="Happy Guest deadlines" action={<span className="chip chip--white">{DAMAGE_CLAIMS.length}</span>}>
            <ul className="rows">
              {DAMAGE_CLAIMS.map((c) => (
                <li key={c.id} className="row row--static" style={{ background: 'var(--cc-paper)' }}>
                  <span className="row__icon row__icon--coral"><Icon name="shield" size={14} /></span>
                  <span className="row__main"><span className="row__title">{c.item} · ${c.amount}</span><span className="row__meta">{PROPS[c.property].short} · {c.reservation} · deadline {c.deadline}</span></span>
                  <span className={`chip ${c.tone ? `chip--${c.tone}` : ''}`}>{c.status}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>

      {open && <IncidentDrawer i={open} onClose={() => setOpenId(null)} />}
    </div>
  );
}

export default Incidents;
