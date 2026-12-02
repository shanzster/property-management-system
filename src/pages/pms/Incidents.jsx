import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import { useAuth } from '../../context/AuthContext';
import { memberFor } from '../../data/team';
import { INCIDENT_TYPES, URGENCY, RECOVERY_OFFERS, PROPS } from '../../data/ops';
import { useIncidents, useIncidentSync, logIncident, escalateIncident, resolveIncident, reopenIncident, addIncidentNote, removeIncident } from '../../data/incidentStore';
import { ago } from '../../utils/format';
import './Incidents.css';

function UrgencyChip({ id }) {
  const u = URGENCY[id];
  return u ? <span className={`chip chip--${u.tone}`}>{u.label}</span> : null;
}

const STATUS = { open: { label: 'Open', tone: 'yellow' }, escalated: { label: 'Escalated', tone: 'coral' }, resolved: { label: 'Resolved', tone: 'green' } };

/* ---------- Log a new incident ---------- */

function NewIncident({ me, onClose, onLogged }) {
  const [f, setF] = useState({ title: '', type: 'maintenance', urgency: 'digest', property: 'a22', guest: '', reservation: '', did: '', needs: '' });
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = (e) => { e.preventDefault(); if (!f.title.trim()) return; const item = logIncident(f, me); onLogged(item); };
  const u = URGENCY[f.urgency];
  return (
    <>
      <button type="button" className="drawer-scrim" aria-label="Close" onClick={onClose} />
      <aside className="drawer" aria-label="Log an incident">
        <form onSubmit={submit}>
          <div className="drawer__head">
            <div><h2 className="drawer__title">Log an incident</h2><div className="muted" style={{ fontSize: '0.76rem' }}>What happened, what you did, what you need.</div></div>
            <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
          </div>
          <div className="drawer__body">
            <label className="field"><span className="field__label">What happened</span><input className="input" value={f.title} onChange={set('title')} placeholder="Hot tub not heating, guest asked twice" autoFocus required /></label>
            <div className="grid-2">
              <label className="field"><span className="field__label">Type</span><select className="input select" value={f.type} onChange={set('type')}>{Object.entries(INCIDENT_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
              <label className="field"><span className="field__label">Home</span><select className="input select" value={f.property} onChange={set('property')}>{Object.values(PROPS).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            </div>
            <div className="field">
              <span className="field__label">Urgency</span>
              <div className="stack" style={{ gap: '0.3rem' }}>
                {Object.values(URGENCY).map((x) => (
                  <button type="button" key={x.id} className={`check ${f.urgency === x.id ? 'is-on' : ''}`} onClick={() => setF((y) => ({ ...y, urgency: x.id }))}>
                    <span className="check__box">{f.urgency === x.id && <Icon name="check" size={11} strokeWidth={3} />}</span>
                    <span className="check__label"><strong>{x.label}</strong><span className="muted" style={{ display: 'block', fontSize: '0.7rem' }}>{x.examples}</span></span>
                  </button>
                ))}
              </div>
              <div className="muted" style={{ fontSize: '0.72rem', marginTop: '0.3rem' }}><Icon name="send" size={11} /> {u.channel}{(f.urgency === 'call' || f.urgency === 'asap') ? ' · logging this posts to #general right away.' : ''}</div>
            </div>
            <div className="grid-2">
              <label className="field"><span className="field__label">Guest</span><input className="input" value={f.guest} onChange={set('guest')} placeholder="Name" /></label>
              <label className="field"><span className="field__label">Reservation code</span><input className="input" value={f.reservation} onChange={set('reservation')} placeholder="From Hospitable" /></label>
            </div>
            <label className="field"><span className="field__label">What you did</span><textarea className="input" rows={3} value={f.did} onChange={set('did')} placeholder="Acknowledged in 10 min, vendor booked for 2 PM" /></label>
            <label className="field"><span className="field__label">What you need</span><textarea className="input" rows={2} value={f.needs} onChange={set('needs')} placeholder="Approval over $200, a decision from Sean, nothing" /></label>
          </div>
          <div className="drawer__foot">
            <button type="button" className="btn btn--light" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn" disabled={!f.title.trim()}>Log it</button>
          </div>
        </form>
      </aside>
    </>
  );
}

/* ---------- One incident ---------- */

function IncidentDrawer({ i, me, onClose }) {
  const type = INCIDENT_TYPES[i.type] ?? INCIDENT_TYPES.maintenance;
  const [note, setNote] = useState('');
  const [offer, setOffer] = useState(null);
  const guestFacing = i.type === 'platform' || i.type === 'review';
  const copy = (text) => { try { navigator.clipboard?.writeText(text); } catch { /* no clipboard */ } };
  return (
    <>
      <button type="button" className="drawer-scrim" aria-label="Close" onClick={onClose} />
      <aside className="drawer" aria-label="Incident details">
        <div className="drawer__head">
          <div>
            <div className="hstack" style={{ marginBottom: '0.4rem' }}>
              <UrgencyChip id={i.urgency} />
              <span className={`chip chip--${PROPS[i.property]?.tone ?? ''}`}>{PROPS[i.property]?.short}</span>
              <span className={`chip chip--${STATUS[i.status]?.tone}`}>{STATUS[i.status]?.label}</span>
            </div>
            <h2 className="drawer__title">{i.title}</h2>
            <div className="muted" style={{ fontSize: '0.76rem' }}>{type.label}{i.reservation ? ` · ${i.reservation}` : ''}{i.guest ? ` · ${i.guest}` : ''} · opened {i.openedAt ? `${ago(i.openedAt)} ago` : ''}</div>
          </div>
          <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>

        <div className="drawer__body">
          <dl className="facts">
            <dt>What Kim did</dt><dd>{i.did || <span className="muted">nothing noted</span>}</dd>
            <dt>What she needs</dt><dd>{i.needs || <span className="muted">nothing</span>}</dd>
            <dt>Channel</dt><dd>{URGENCY[i.urgency]?.channel}</dd>
            {i.resolvedAt && <><dt>Resolved</dt><dd>{ago(i.resolvedAt)} ago</dd></>}
          </dl>

          <Panel tone="beige" title="Allowed actions" sub={`${type.label}, per the Escalation SOP`}>
            <ol className="inc-actions">{type.actions.map((a) => <li key={a}>{a}</li>)}</ol>
          </Panel>

          <Panel tone="white" title="Script">
            <p className="inc-script">“{type.script}”</p>
            <button type="button" className="btn btn--light btn--sm" disabled={guestFacing} onClick={() => copy(type.script)}>{guestFacing ? 'Guest-facing reply disabled for Ops' : 'Copy script'}</button>
          </Panel>

          {i.type === 'complaint' && (
            <Panel tone="white" title="Recovery offers" sub="Only the approved list. Anything else goes to Yash and Khush.">
              {RECOVERY_OFFERS.map((o) => (
                <button type="button" key={o.id} className={`check ${offer === o.id ? 'is-on' : ''}`} onClick={() => setOffer(o.id)}>
                  <span className="check__box">{offer === o.id && <Icon name="check" size={11} strokeWidth={3} />}</span>
                  <span className="check__label">{o.label}<span className="muted" style={{ display: 'block', fontSize: '0.7rem' }}>{o.limit}</span></span>
                </button>
              ))}
            </Panel>
          )}

          <div>
            <div className="eyebrow" style={{ marginBottom: '0.3rem' }}>Notes</div>
            {(i.notes ?? []).length === 0 && <div className="muted" style={{ fontSize: '0.76rem' }}>No notes yet.</div>}
            <ul className="inc-notes">{(i.notes ?? []).map((n) => <li key={n.at}><span className="muted">{ago(new Date(n.at))} ago{n.by ? ` · ${n.by}` : ''}</span><span>{n.text}</span></li>)}</ul>
            <div className="hstack" style={{ marginTop: '0.4rem' }}>
              <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note" onKeyDown={(e) => { if (e.key === 'Enter' && note.trim()) { addIncidentNote(i.id, note, me); setNote(''); } }} />
              <button type="button" className="btn btn--light btn--sm" disabled={!note.trim()} onClick={() => { addIncidentNote(i.id, note, me); setNote(''); }}>Add</button>
            </div>
          </div>
        </div>

        <div className="drawer__foot">
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => { removeIncident(i.id); onClose(); }}>Delete</button>
          {i.status === 'resolved'
            ? <button type="button" className="btn btn--light" onClick={() => reopenIncident(i.id)}>Reopen</button>
            : <>
              <button type="button" className="btn btn--light" disabled={i.status === 'escalated'} onClick={() => escalateIncident(i.id, me)}>{i.status === 'escalated' ? 'Escalated' : 'Escalate'}</button>
              <button type="button" className="btn" onClick={() => { resolveIncident(i.id, note); setNote(''); }}>Resolve</button>
            </>}
        </div>
      </aside>
    </>
  );
}

/* ---------- Page ---------- */

function Incidents() {
  const { user } = useAuth();
  const me = memberFor(user);
  const list = useIncidents();
  const sync = useIncidentSync();
  const [params, setParams] = useSearchParams();
  const [urgency, setUrgency] = useState('all');
  const [show, setShow] = useState('open');
  const [openId, setOpenId] = useState(params.get('open'));
  const [adding, setAdding] = useState(params.get('new') === '1');
  useEffect(() => { if (params.get('new') || params.get('open')) setParams({}, { replace: true }); }, [params, setParams]);

  const rows = useMemo(() => list.filter((i) => (urgency === 'all' || i.urgency === urgency) && (show === 'all' || (show === 'open' ? i.status !== 'resolved' : i.status === 'resolved'))), [list, urgency, show]);
  const open = list.find((i) => i.id === openId);
  const openCount = list.filter((i) => i.status !== 'resolved').length;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Incidents</h1>
          <p className="page-head__lede">The escalation matrix as a board: what Kim handled, what needs Sean or the CEOs, and what was resolved. Logging a Call or ASAP incident posts to #general at once.</p>
        </div>
        <div className="page-head__tools">
          <button type="button" className="btn" onClick={() => setAdding(true)}><Icon name="plus" size={14} strokeWidth={2.4} /> Log incident</button>
        </div>
      </div>

      <Panel tone="ink" className="inc-911">
        <span className="inc-911__badge">911</span>
        <div>
          <strong>Accident, injury, fire, gas, CO or a serious safety concern: call 911 first, log after.</strong>
          <div className="muted">Then call Sean. Logging it as Call immediately posts a backup line to #general.</div>
        </div>
      </Panel>

      <div className="grid-4">
        {Object.values(URGENCY).map((u) => {
          const n = list.filter((i) => i.urgency === u.id && i.status !== 'resolved').length;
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
          <strong>{show === 'open' ? `${openCount} open` : show === 'resolved' ? 'Resolved' : `${list.length} in all`}</strong>
          <span className="hstack">
            <div className="seg">{['open', 'resolved', 'all'].map((v) => <button type="button" key={v} className={`seg__btn ${show === v ? 'is-active' : ''}`} onClick={() => setShow(v)}>{v[0].toUpperCase() + v.slice(1)}</button>)}</div>
            {urgency !== 'all' && <button type="button" className="btn btn--ghost btn--sm" onClick={() => setUrgency('all')}>Clear filter</button>}
            <span className="muted" style={{ fontSize: '0.72rem' }}>{sync.mode === 'firebase' && sync.status === 'live' ? 'shared via Firebase' : 'saved on this device'}</span>
          </span>
        </div>
        {rows.length === 0 ? (
          <div className="empty" style={{ padding: '1.4rem' }}>{list.length === 0 ? 'No incidents logged yet. When something happens, Log incident keeps what you did and what you need in one place.' : 'Nothing matches.'}</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Urgency</th><th>Incident</th><th>Type</th><th>Home</th><th>Guest</th><th>What Kim did</th><th>What she needs</th><th>Status</th></tr></thead>
              <tbody>
                {rows.map((i) => (
                  <tr key={i.id} className="is-clickable" onClick={() => setOpenId(i.id)}>
                    <td style={{ fontWeight: 400 }}><UrgencyChip id={i.urgency} /></td>
                    <td className="inc-wrap" style={{ minWidth: 200 }}>{i.title}<span className="sub">{i.openedAt ? `${ago(i.openedAt)} ago` : ''}</span></td>
                    <td><span className="hstack" style={{ gap: '0.3rem' }}><Icon name={INCIDENT_TYPES[i.type]?.icon ?? 'alert'} size={13} /> {INCIDENT_TYPES[i.type]?.label ?? i.type}</span></td>
                    <td><span className={`chip chip--${PROPS[i.property]?.tone ?? ''}`}>{PROPS[i.property]?.short}</span></td>
                    <td>{i.guest || <span className="muted">—</span>}{i.reservation && <span className="sub">{i.reservation}</span>}</td>
                    <td className="inc-wrap">{i.did || <span className="muted">—</span>}</td>
                    <td className="inc-wrap">{i.needs || <span className="muted">—</span>}</td>
                    <td><span className={`chip chip--${STATUS[i.status]?.tone}`}>{STATUS[i.status]?.label}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {adding && <NewIncident me={me} onClose={() => setAdding(false)} onLogged={(item) => { setAdding(false); setOpenId(item.id); }} />}
      {open && <IncidentDrawer i={open} me={me} onClose={() => setOpenId(null)} />}
    </div>
  );
}

export default Incidents;
