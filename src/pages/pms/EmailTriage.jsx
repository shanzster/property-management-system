import { useState } from 'react';
import Panel from '../../components/pms/Panel/Panel';
import Icon from '../../components/pms/Icon/Icon';
import { LABELS, EMAILS, TRIPWIRES, TRIAGE_STEPS, FRIDAY_TOP3, OPEN_ITEMS_5PM } from '../../data/admin';
import { ago, hoursSince } from '../../utils/format';
import './EmailTriage.css';

const PROP_TONE = { A22: 'yellow', SAM: 'pink' };

function tripwire(subject) {
  const s = subject.toLowerCase();
  return TRIPWIRES.find((t) => s.includes(t));
}

function labelTone(label) {
  const l = LABELS.find((x) => x.id === label);
  return l?.tone ? `chip--${l.tone}` : label === 'Sean only' ? 'chip--ink' : '';
}

function EmailTriage() {
  const [active, setActive] = useState('unlabelled');
  const [emails, setEmails] = useState(EMAILS);

  const counts = {
    unlabelled: emails.filter((e) => !e.label).length,
    urgent: emails.filter((e) => e.label === '_1_Urgent_Today').length,
    kim: emails.filter((e) => e.label === '_4_Kim').length,
    waitingOld: emails.filter((e) => e.label === '_5_Waiting' && hoursSince(e.receivedAt) > 72).length,
  };

  const shown = emails.filter((e) => {
    if (active === 'unlabelled') return !e.label;
    if (['A22', 'SAM'].includes(active)) return e.property === active;
    return e.label === active;
  });

  const applyLabel = (id, label) => setEmails((xs) => xs.map((e) => (e.id === id ? { ...e, label } : e)));

  return (
    <div className="page page--left-rail eml">
      <aside className="page__rail">
        <Panel tone="white" title="Labels" sub="Gmail, read through the API">
          <ul className="eml-labels">
            {LABELS.map((l) => (
              <li key={l.id}>
                <button type="button" className={`eml-label ${active === l.id ? 'is-active' : ''}`} onClick={() => setActive(l.id)}>
                  <span className={`dot ${l.tone ? `dot--${l.tone}` : ''}`} />
                  <span className="eml-label__name">{l.label}</span>
                  <span className="eml-label__count">{l.id === 'unlabelled' ? counts.unlabelled : l.count}</span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel tone="ink">
          <div className="hstack" style={{ marginBottom: '0.3rem' }}><Icon name="shield" size={15} /> <strong>Hard rules</strong></div>
          <ul className="eml-rules">
            <li>No delete, ever. Filed-without-action is audited.</li>
            <li>Baselane mail goes to Sean only.</li>
            <li>Kim never replies on Airbnb policy or resolution threads.</li>
          </ul>
        </Panel>
      </aside>

      <div className="page__main">
        <div className="page-head">
          <div>
            <h1 className="page-head__title">Email triage</h1>
            <p className="page-head__lede">The business inbox label workflow: Kim labels, Sean clears the owner labels, tripwires jump the queue, and nothing is ever deleted.</p>
          </div>
          <div className="page-head__tools">
            <span className="chip chip--yellow chip--lg">Gmail token expired · reconnect in Settings</span>
            <button type="button" className="btn btn--icon btn--light" aria-label="Refresh"><Icon name="refresh" size={15} /></button>
          </div>
        </div>

        <div className="grid-4">
          <Panel tone="coral" shape="triangle"><div className="stat"><span className="stat__value">{counts.unlabelled}</span><span className="stat__label">Unlabelled queue</span></div></Panel>
          <Panel tone="yellow" shape="cross"><div className="stat"><span className="stat__value">{counts.urgent}</span><span className="stat__label">_1_Urgent_Today</span></div></Panel>
          <Panel tone="pink" shape="heart"><div className="stat"><span className="stat__value">{counts.kim}</span><span className="stat__label">_4_Kim</span></div></Panel>
          <Panel tone="blue" shape="star"><div className="stat"><span className="stat__value">{counts.waitingOld}</span><span className="stat__label">_5_Waiting over 3 business days</span></div></Panel>
        </div>

        <Panel tone="white" title={LABELS.find((l) => l.id === active)?.label ?? active} sub={`${shown.length} messages`}>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>From</th><th>Subject</th><th>Property</th><th>Label</th><th>Age</th><th /></tr></thead>
              <tbody>
                {shown.map((e) => {
                  const tw = tripwire(e.subject);
                  return (
                    <tr key={e.id}>
                      <td>{e.from}</td>
                      <td style={{ whiteSpace: 'normal' }}>
                        {e.subject}
                        {tw && <span className="chip chip--coral" style={{ marginLeft: '0.4rem' }}>Tripwire: {tw}</span>}
                      </td>
                      <td>{e.property ? <span className={`chip chip--${PROP_TONE[e.property]}`}>{e.property}</span> : <span className="muted">—</span>}</td>
                      <td>{e.label ? <span className={`chip ${labelTone(e.label)}`}>{e.label}</span> : <span className="chip chip--white">unlabelled</span>}</td>
                      <td>{ago(e.receivedAt)}</td>
                      <td className="num">
                        {!e.label && (
                          <select className="input select eml-pick" defaultValue="" aria-label="Apply label" onChange={(ev) => ev.target.value && applyLabel(e.id, ev.target.value)}>
                            <option value="" disabled>Label…</option>
                            {LABELS.filter((l) => l.id !== 'unlabelled').map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                          </select>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {shown.length === 0 && <tr><td colSpan={6} className="empty">Nothing under this label.</td></tr>}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="grid-3">
          <Panel tone="beige" title="Decision tree" sub="Apply in order">
            <ol className="eml-steps">
              {TRIAGE_STEPS.map((s, i) => (
                <li key={s.step}>
                  <span className="eml-steps__num">{i + 1}</span>
                  <div><strong>{s.step}</strong><div className="muted" style={{ fontSize: '0.72rem' }}>{s.detail}</div></div>
                </li>
              ))}
            </ol>
          </Panel>

          <Panel tone="green" shape="star" title="Friday top 3 reads" sub="From 11_Learning_Newsletters">
            <ul className="rows">
              {FRIDAY_TOP3.map((t, i) => (
                <li key={t.id} className="row row--static" style={{ background: 'color-mix(in srgb, var(--cc-raise) 55%, transparent)' }}>
                  <span className="row__icon">{i + 1}</span>
                  <span className="row__main"><span className="row__title">{t.title}</span><span className="row__meta">{t.source} · {t.why}</span></span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel tone="yellow" shape="cross" title="5 PM MST open items" sub="Reminder preview, posted to Slack">
            <ul className="eml-open">
              {OPEN_ITEMS_5PM.map((o) => (
                <li key={o.id}><Icon name="clock" size={13} /> <span>{o.item}</span> <span className="chip chip--ghost">{o.owner}</span></li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}

export default EmailTriage;
