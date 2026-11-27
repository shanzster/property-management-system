import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Panel from '../../components/pms/Panel/Panel';
import Icon from '../../components/pms/Icon/Icon';
import { useAuth } from '../../context/AuthContext';
import { CRM_STATS, CONTACTS, LEAD_STAGES, HYGIENE } from '../../data/marketing';
import { useLeads, useLeadSync, addLead, moveLead, noteLead, updateLead, removeLead, leadAge, leadSnapshot, restoreLeads, loadSampleLeads } from '../../data/leadStore';
import { createStore } from '../../data/store';
import { memberFor, MEMBER } from '../../data/team';
import { ago, num, pct } from '../../utils/format';
import { fmtDate, fmtTime12 } from '../../utils/dates';
import './Crm.css';

const SOURCE_TONE = { Hospitable: 'yellow', StayFi: 'blue', Direct: 'green' };
const STAGE_TONE = { New: '', Contacted: 'blue', 'Call booked': 'yellow', Proposal: 'pink', Won: 'green', Lost: '' };

/** The monthly hygiene checklist, one shared doc so the VA's ticks show for everyone. */
const checklists = createStore({ col: 'checklists', key: 'nirvana:checklists', version: 1 });
const HYGIENE_ID = 'crm-hygiene';

function LeadDrawer({ lead, me, onClose, onRemove }) {
  const [note, setNote] = useState('');
  const [f, setF] = useState({ name: lead.name, owner: lead.owner ?? '', value: lead.value ?? '', meta: lead.meta ?? '' });
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = () => {
    const patch = { name: f.name.trim() || lead.name, owner: f.owner.trim(), value: f.value.trim(), meta: f.meta.trim() };
    if (Object.keys(patch).some((k) => patch[k] !== (lead[k] ?? ''))) updateLead(lead.id, patch);
  };
  const addNote = () => { if (note.trim()) { noteLead(lead.id, note, me?.name ?? 'Sean'); setNote(''); } };
  return (
    <>
      <button type="button" className="drawer-scrim" aria-label="Close" onClick={onClose} />
      <aside className="drawer" aria-label="Lead">
        <div className="drawer__head">
          <div>
            <div className="eyebrow">Owner lead · {leadAge(lead)} old</div>
            <h2 className="drawer__title">{lead.name}</h2>
          </div>
          <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        <div className="drawer__body">
          <label className="tsk-field"><span className="eyebrow">Stage</span>
            <select className="input select" value={lead.stage} onChange={(e) => moveLead(lead.id, e.target.value)}>
              {LEAD_STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label className="tsk-field"><span className="eyebrow">Property</span><input className="input" value={f.name} onChange={set('name')} onBlur={save} /></label>
          <div className="soc-form__row">
            <label className="tsk-field"><span className="eyebrow">Owner</span><input className="input" value={f.owner} onChange={set('owner')} onBlur={save} placeholder="Who owns it" /></label>
            <label className="tsk-field"><span className="eyebrow">Value</span><input className="input" value={f.value} onChange={set('value')} onBlur={save} placeholder="Est. $3k/mo" /></label>
          </div>
          <label className="tsk-field"><span className="eyebrow">Next step / context</span><input className="input" value={f.meta} onChange={set('meta')} onBlur={save} placeholder="Call Friday 2 PM" /></label>

          <div>
            <div className="eyebrow" style={{ marginBottom: '0.3rem' }}>Notes</div>
            {(lead.notes ?? []).length === 0 && <div className="muted" style={{ fontSize: '0.76rem' }}>No notes yet.</div>}
            <ul className="soc-comments">
              {(lead.notes ?? []).map((n) => (
                <li key={n.id} className="soc-comment">
                  <span className={`avatar avatar--sm avatar--${Object.values(MEMBER).find((m) => m.name === n.author)?.tone ?? 'beige'}`}>{(n.author ?? '?').slice(0, 2).toUpperCase()}</span>
                  <span className="soc-comment__main">
                    <span className="soc-comment__head"><strong>{n.author}</strong><span className="muted">{n.at ? `${fmtDate(n.at)} · ${fmtTime12(n.at)}` : ''}</span></span>
                    <span className="soc-comment__text">{n.text}</span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="soc-linkform soc-linkform--comment">
              <textarea className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Call notes, what they asked, next step" aria-label="Note" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); addNote(); } }} />
              <button type="button" className="btn btn--light btn--sm" onClick={addNote} disabled={!note.trim()}>Add note</button>
            </div>
          </div>
        </div>
        <div className="drawer__foot">
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => onRemove(lead)}>Delete lead</button>
          <button type="button" className="btn" onClick={onClose}>Done</button>
        </div>
      </aside>
    </>
  );
}

function AddLeadDrawer({ onClose, onAdd }) {
  const [f, setF] = useState({ name: '', owner: '', value: '', meta: '', stage: 'New' });
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  return (
    <>
      <button type="button" className="drawer-scrim" aria-label="Close" onClick={onClose} />
      <form className="drawer" aria-label="Add lead" onSubmit={(e) => { e.preventDefault(); if (f.name.trim()) onAdd(f); }}>
        <div className="drawer__head">
          <h2 className="drawer__title">Add owner lead</h2>
          <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        <div className="drawer__body">
          <label className="tsk-field"><span className="eyebrow">Property</span><input className="input" value={f.name} onChange={set('name')} placeholder="Bethel lakefront, 6 bed" autoFocus /></label>
          <label className="tsk-field"><span className="eyebrow">Owner</span><input className="input" value={f.owner} onChange={set('owner')} placeholder="R. Collins" /></label>
          <div className="soc-form__row">
            <label className="tsk-field"><span className="eyebrow">Value</span><input className="input" value={f.value} onChange={set('value')} placeholder="Est. $4k/mo" /></label>
            <label className="tsk-field"><span className="eyebrow">Stage</span>
              <select className="input select" value={f.stage} onChange={set('stage')}>{LEAD_STAGES.map((s) => <option key={s} value={s}>{s}</option>)}</select>
            </label>
          </div>
          <label className="tsk-field"><span className="eyebrow">How they found us</span><input className="input" value={f.meta} onChange={set('meta')} placeholder="Inbound via website, referral from…" /></label>
        </div>
        <div className="drawer__foot">
          <button type="button" className="btn btn--light" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn" disabled={!f.name.trim()}>Add lead</button>
        </div>
      </form>
    </>
  );
}

function Crm() {
  const { user } = useAuth();
  const me = memberFor(user);
  const [source, setSource] = useState('all');
  const [query, setQuery] = useState('');
  const leads = useLeads();
  const sync = useLeadSync();
  const lists = checklists.use();
  const hygieneDoc = lists.find((d) => d.id === HYGIENE_ID);
  const hygiene = HYGIENE.map((h) => ({ ...h, done: hygieneDoc ? Boolean(hygieneDoc.done?.[h.id]) : h.done }));
  const [openId, setOpenId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState(null);
  const [dragId, setDragId] = useState(null);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  const notify = (text, undo) => setToast({ text, undo, key: Date.now() });

  const contacts = CONTACTS.filter((c) => (source === 'all' || c.source === source) && (!query || c.name.toLowerCase().includes(query.toLowerCase())));
  const hygieneDone = hygiene.filter((h) => h.done).length;
  const openLead = leads.find((l) => l.id === openId);

  const toggleHygiene = (id) => {
    const done = Object.fromEntries(hygiene.map((h) => [h.id, h.id === id ? !h.done : h.done]));
    checklists.set({ id: HYGIENE_ID, done, updatedAt: new Date().toISOString(), by: me?.name ?? null });
  };
  const add = (f) => {
    const l = addLead({ ...f, createdBy: me?.id ?? null });
    setAdding(false);
    notify(`Added “${l.name}” to ${l.stage}.`);
  };
  const remove = (l) => {
    const before = leadSnapshot();
    removeLead(l.id);
    setOpenId(null);
    notify(`Deleted “${l.name}”.`, () => restoreLeads(before));
  };
  const drop = (stage) => {
    if (!dragId) return;
    const l = leads.find((x) => x.id === dragId);
    setDragId(null);
    if (l && l.stage !== stage) {
      moveLead(l.id, stage);
      notify(`“${l.name}” moved to ${stage}.`);
    }
  };

  return (
    <div className="page crm">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">CRM &amp; leads</h1>
          <p className="page-head__lede">Every profile Klaviyo knows about, where it came from and whether it still opens our emails, plus the owner lead pipeline. Flows and campaigns live under Email marketing.</p>
        </div>
        <div className="page-head__tools">
          <Link to="/pms/email-marketing" className="btn btn--light">Email marketing</Link>
          <button type="button" className="btn" onClick={() => setAdding(true)}><Icon name="plus" size={14} strokeWidth={2.4} /> Add lead</button>
        </div>
      </div>

      <div className="grid-4">
        <Panel tone="yellow" shape="cross"><div className="stat"><span className="stat__value">{num(CRM_STATS.contacts)}</span><span className="stat__label">Contacts</span></div></Panel>
        <Panel tone={CRM_STATS.openRate30 >= CRM_STATS.openFloor ? 'green' : 'coral'} shape="heart"><div className="stat"><span className="stat__value">{pct(CRM_STATS.openRate30)}</span><span className="stat__label">Open rate 30d · floor {pct(CRM_STATS.openFloor, 0)}</span></div></Panel>
        <Panel tone="pink" shape="star"><div className="stat"><span className="stat__value">{leads.filter((l) => !['Won', 'Lost'].includes(l.stage)).length}</span><span className="stat__label">Open owner leads</span></div></Panel>
        <Panel tone="blue" shape="triangle"><div className="stat"><span className="stat__value">{leads.filter((l) => l.stage === 'Won').length}</span><span className="stat__label">Won · {leads.filter((l) => l.stage === 'Lost').length} lost</span></div></Panel>
      </div>

      <div>
        <div className="section-head">
          <h2>Owner leads</h2>
          <span className="muted crm-store" style={{ fontSize: '0.74rem' }}>
            <span className={`dot ${sync.status === 'live' ? 'dot--green' : sync.status === 'error' ? 'dot--coral' : sync.status === 'connecting' ? 'dot--yellow' : ''}`} />{' '}
            Drag a card between stages, click it for notes ·{' '}
            {sync.mode === 'firebase' && sync.status === 'live' ? 'shared via Firebase' : 'saved on this device'}
            {import.meta.env.DEV && leads.length === 0 && <> · <button type="button" className="link" onClick={() => { loadSampleLeads(); notify('Sample leads loaded.'); }}>Load sample leads</button></>}
          </span>
        </div>
        <div className="kanban">
          {LEAD_STAGES.map((stage) => {
            const cards = leads.filter((l) => l.stage === stage);
            return (
              <div
                key={stage}
                className={`kanban__col ${dragId ? 'is-droppable' : ''}`}
                onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }}
                onDrop={(e) => { e.preventDefault(); drop(stage); }}
              >
                <div className="kanban__head"><span>{stage}</span><span className={`chip ${STAGE_TONE[stage] ? `chip--${STAGE_TONE[stage]}` : 'chip--white'}`}>{cards.length}</span></div>
                {cards.map((l) => (
                  <button
                    type="button"
                    key={l.id}
                    className={`kcard kcard--btn ${stage === 'Won' ? 'kcard--green' : stage === 'Proposal' ? 'kcard--pink' : ''}`}
                    draggable
                    onDragStart={(e) => { e.dataTransfer.setData('text/plain', l.id); e.dataTransfer.effectAllowed = 'move'; setDragId(l.id); }}
                    onDragEnd={() => setDragId(null)}
                    onClick={() => setOpenId(l.id)}
                  >
                    <div className="kcard__title">{l.name}</div>
                    <div className="kcard__meta">{[l.owner, l.meta].filter(Boolean).join(' · ') || 'No details yet'}</div>
                    <div className="kcard__foot"><span className="muted" style={{ fontSize: '0.7rem' }}>{l.value}</span><span className="chip chip--ghost">{leadAge(l)}{l.notes?.length ? ` · ${l.notes.length} note${l.notes.length === 1 ? '' : 's'}` : ''}</span></div>
                  </button>
                ))}
                {cards.length === 0 && <div className="empty" style={{ padding: '1rem 0' }}>Empty</div>}
              </div>
            );
          })}
        </div>
      </div>

      <Panel
        tone="white"
        title="Contacts"
        sub="Sample until Klaviyo is connected in Settings. Hospitable guests are pushed as profiles; StayFi captures are reconciled nightly"
        action={
          <div className="filters">
            <input className="input" placeholder="Search name" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search contacts" />
            <div className="seg">
              {['all', 'Hospitable', 'StayFi', 'Direct'].map((s) => (
                <button type="button" key={s} className={`seg__btn ${source === s ? 'is-active' : ''}`} onClick={() => setSource(s)}>{s === 'all' ? 'All' : s}</button>
              ))}
            </div>
          </div>
        }
      >
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Name</th><th>Email</th><th>Source</th><th>Last stay</th><th>Last open</th><th>Last click</th><th>Tags</th></tr></thead>
            <tbody>
              {contacts.map((c) => (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  <td className="muted">{c.email}</td>
                  <td><span className={`chip chip--${SOURCE_TONE[c.source]}`}>{c.source}</span></td>
                  <td><span className="chip chip--ghost">{c.property}</span></td>
                  <td>{c.lastOpen ? <span className="chip chip--green">{ago(c.lastOpen)} ago</span> : <span className="chip chip--white">never</span>}</td>
                  <td>{c.lastClick ? <span className="chip chip--green">{ago(c.lastClick)} ago</span> : <span className="chip chip--white">never</span>}</td>
                  <td><span className="hstack">{c.tags.map((t) => <span key={t} className="chip">{t}</span>)}</span></td>
                </tr>
              ))}
              {contacts.length === 0 && <tr><td colSpan={7} className="empty">No contacts match.</td></tr>}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid-split grid-split--wide">
        <Panel tone="white" title="Engagement" sub="Of the profiles above, 30 days">
          <div className="stat-row">
            <div className="stat"><span className="stat__value">{pct(CRM_STATS.openRate30)}</span><span className="stat__label">Opened something</span></div>
            <div className="stat"><span className="stat__value">{pct(CRM_STATS.clickRate30)}</span><span className="stat__label">Clicked something</span></div>
            <div className="stat"><span className="stat__value">{CRM_STATS.stayfiNew}</span><span className="stat__label">New from StayFi</span></div>
          </div>
          <p className="muted" style={{ fontSize: '0.76rem', marginTop: '0.6rem' }}>Profiles that have not opened in 90 days get suppressed in the monthly hygiene pass so the open rate stays honest.</p>
        </Panel>

        <Panel tone="beige" title="List hygiene" sub={hygieneDoc?.by ? `Monthly checklist · last tick by ${hygieneDoc.by}` : 'Monthly checklist, done by the VA'} action={<span className={`chip ${hygieneDone === hygiene.length ? 'chip--green' : 'chip--yellow'}`}>{hygieneDone}/{hygiene.length}</span>}>
          <div className="crm-hygiene">
            {hygiene.map((h) => (
              <button type="button" key={h.id} className={`check ${h.done ? 'is-on is-done' : ''}`} onClick={() => toggleHygiene(h.id)}>
                <span className="check__box">{h.done && <Icon name="check" size={11} strokeWidth={3} />}</span>
                <span className="check__label">{h.label}</span>
              </button>
            ))}
          </div>
        </Panel>
      </div>

      {openLead && <LeadDrawer key={openLead.id} lead={openLead} me={me} onClose={() => setOpenId(null)} onRemove={remove} />}
      {adding && <AddLeadDrawer onClose={() => setAdding(false)} onAdd={add} />}
      {toast && (
        <div className="soc-toast" role="status" key={toast.key}>
          <span>{toast.text}</span>
          {toast.undo && <button type="button" onClick={() => { toast.undo(); setToast(null); }}>Undo</button>}
        </div>
      )}
    </div>
  );
}

export default Crm;
