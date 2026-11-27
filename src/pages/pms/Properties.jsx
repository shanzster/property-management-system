import { useState } from 'react';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import { formatCurrency } from '../../utils/formatCurrency';
import { PROPERTIES } from '../../data/pms';
import { PROFILES } from '../../data/ops';
import './Properties.css';

const STATUS_TONE = { good: 'green', warn: 'yellow', neutral: 'white' };

function Properties() {
  const [selectedId, setSelectedId] = useState(PROPERTIES[0].id);
  const p = PROPERTIES.find((x) => x.id === selectedId);
  const prof = PROFILES[selectedId];

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Properties</h1>
          <p className="page-head__lede">Profiles, emergency sheets and the launch tracker for every home. The CEO edits; Ops, inspectors and cleaners read what they need.</p>
        </div>
        <div className="page-head__tools">
          <button type="button" className="btn btn--light"><Icon name="edit" size={14} /> Edit profile</button>
          <button type="button" className="btn"><Icon name="plus" size={14} strokeWidth={2.4} /> Add property</button>
        </div>
      </div>

      <div className="grid-3">
        {PROPERTIES.map((x) => {
          const pr = PROFILES[x.id];
          return (
            <button type="button" key={x.id} className={`panel panel--${x.tone} prp-card ${x.id === selectedId ? 'is-selected' : ''}`} onClick={() => setSelectedId(x.id)}>
              <img src={x.image} alt="" className="prp-card__img" loading="lazy" />
              <div className="spread">
                <span className="chip chip--ghost">{x.tag}</span>
                <span className={`chip chip--${STATUS_TONE[x.statusTone]}`}>{x.status}</span>
              </div>
              <div className="prp-card__name">{x.name}</div>
              <div className="panel__sub">{x.location} · sleeps {x.capacity} · {pr.bedrooms} bd / {pr.baths} ba</div>
              <dl className="facts prp-card__facts">
                <dt>Check-in / out</dt><dd>{pr.checkIn} / {pr.checkOut}</dd>
                <dt>Lock</dt><dd>{pr.lock}</dd>
                <dt>Wi-Fi</dt><dd>{pr.wifi}</dd>
                <dt>Parking</dt><dd>{pr.parking}</dd>
              </dl>
              <div className="hstack" style={{ marginTop: '0.5rem' }}>
                {pr.channels.map((c) => <span key={c.label} className="chip chip--white" title={c.id}>{c.label} · {c.id}</span>)}
              </div>
            </button>
          );
        })}
      </div>

      <div className="prp-profile">
        <div className="stack">
          <Panel tone="white" title={`${p.name} profile`} sub={`${prof.entity} · ${prof.address}`} action={<span className="hstack"><span className="chip chip--white">Occ. 30d {Math.round(p.occupancy30 * 100)}%</span><span className="chip chip--white">Rev. MTD {formatCurrency(p.revenueMtd)}</span></span>}>
            <div className="prp-cols">
              <div>
                <div className="eyebrow">Amenities</div>
                <ul className="prp-list">{prof.amenities.map((a) => <li key={a}>{a}</li>)}</ul>
              </div>
              <div>
                <div className="eyebrow">Seasons</div>
                <ul className="prp-list">{prof.seasons.map((a) => <li key={a}>{a}</li>)}</ul>
              </div>
              <div>
                <div className="eyebrow">Purchasing</div>
                <ul className="prp-list"><li>{prof.cards}</li><li>$200 spend gate applies</li></ul>
              </div>
            </div>
            <div className="eyebrow" style={{ marginTop: '0.9rem' }}>House rules summary</div>
            <p className="prp-rules">{prof.rules}</p>
          </Panel>

          <div className="grid-split">
            <Panel tone="coral" title="Emergency contact order" sub="Call in this order">
              <ol className="prp-contacts">
                {prof.contacts.map((c, i) => <li key={c}><span className="prp-contacts__n">{i + 1}</span>{c}</li>)}
              </ol>
            </Panel>
            <Panel tone="beige" title="Utility shutoffs" sub="Lockout and leak runbook">
              <dl className="facts">
                {prof.shutoffs.map((s) => <div key={s.label} style={{ display: 'contents' }}><dt>{s.label}</dt><dd>{s.where}</dd></div>)}
              </dl>
              <button type="button" className="btn btn--light btn--sm" style={{ marginTop: '0.8rem' }}><Icon name="key" size={13} /> Open lockout runbook</button>
            </Panel>
          </div>
        </div>

        <div className="stack">
          {prof.launch ? (
            <Panel tone="yellow" shape="star" title="Launch tracker" sub="Documents move to Approved only through the CEO queue">
              <div className="spread" style={{ marginBottom: '0.35rem' }}>
                <span className="stat__value">{Math.round(prof.launch.progress * 100)}%</span>
                <span className="panel__sub">{prof.launch.items.filter((i) => i.status === 'Done').length} of {prof.launch.items.length} done</span>
              </div>
              <div className="bar" style={{ background: 'color-mix(in srgb, var(--cc-text) 12%, transparent)' }}><span className="bar__fill" style={{ width: `${prof.launch.progress * 100}%` }} /></div>
              <ul className="prp-launch">
                {prof.launch.items.map((it) => (
                  <li key={it.label} className="spread">
                    <span>{it.label}</span>
                    <span className={`chip ${it.tone ? `chip--${it.tone}` : 'chip--white'}`}>{it.status}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : (
            <Panel tone="green" shape="heart" title="Launched" sub="Altitude 22 is fully onboarded">
              <div className="stat__value">100%</div>
              <div className="panel__sub">Emergency sheet, seasonal checklists and vendor list complete. Next seasonal close: April.</div>
            </Panel>
          )}
          <Panel tone="white" title="Seasonal checklist" sub="Generated Oct 1 and May 1">
            <ul className="rows">
              {[
                { label: 'Winterize outdoor plumbing', status: 'Done', tone: 'green' },
                { label: 'Hot tub / pool service contract', status: 'Done', tone: 'green' },
                { label: 'Snow / landscaping vendor confirmed', status: 'In progress', tone: 'yellow' },
                { label: 'Guest amenity text updated', status: 'Not started', tone: '' },
              ].map((s) => (
                <li key={s.label} className="row row--static">
                  <span className="row__main"><span className="row__title">{s.label}</span></span>
                  <span className={`chip ${s.tone ? `chip--${s.tone}` : 'chip--white'}`}>{s.status}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}

export default Properties;
