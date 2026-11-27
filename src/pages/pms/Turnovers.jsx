import { useState } from 'react';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import { fmtDate, isToday } from '../../utils/dates';
import {
  TURNOVERS, TURNOVER_STAGES, CLEANERS, CLEANER_WEEK, INSPECTION_SECTIONS, INSPECTION_RESULTS, PROPS, PEOPLE,
} from '../../data/ops';
import './Turnovers.css';

const STAGE_TONE = { scheduled: '', cleaning: 'yellow', inspection: 'blue', passed: 'green' };

function cleaner(id) {
  return CLEANERS.find((c) => c.id === id);
}

function TurnoverCard({ t, selected, onSelect }) {
  const c = cleaner(t.cleaner);
  return (
    <button type="button" className={`kcard trn-card ${selected ? 'is-selected' : ''}`} onClick={() => onSelect(t.id)}>
      <div className="spread">
        <span className={`chip chip--${PROPS[t.property].tone}`}>{PROPS[t.property].short}</span>
        <span className="kcard__meta">{isToday(t.date) ? 'Today' : fmtDate(t.date)}</span>
      </div>
      <div className="kcard__title">{t.id} · {t.nextGuest}</div>
      <div className="kcard__meta">Window {t.window}{t.started ? ` · started ${t.started}` : ''}{t.finished ? ` · done ${t.finished}` : ''}</div>
      {t.note && <div className="kcard__meta trn-card__note"><Icon name="flag" size={11} /> {t.note}</div>}
      <div className="kcard__foot">
        <span className="hstack" style={{ gap: '0.3rem' }}>
          <span className={`avatar avatar--sm avatar--${c.tone}`} title={c.name}>{c.initials}</span>
          <span className={`avatar avatar--sm avatar--${PEOPLE[t.inspector].tone}`} title={PEOPLE[t.inspector].name}>{PEOPLE[t.inspector].initials}</span>
        </span>
        <span className="hstack" style={{ gap: '0.3rem' }}>
          <span className="chip chip--white"><Icon name="camera" size={11} /> {t.photos}</span>
          {t.failed > 0 && <span className="chip chip--coral">{t.failed} failed</span>}
          {t.stage === 'passed' && <span className="chip chip--green">Guest ready</span>}
        </span>
      </div>
    </button>
  );
}

function Turnovers() {
  const [selectedId, setSelectedId] = useState('TO-411');
  const selected = TURNOVERS.find((t) => t.id === selectedId) ?? TURNOVERS[0];
  const results = INSPECTION_RESULTS[selectedId];
  const totalItems = INSPECTION_SECTIONS.reduce((s, x) => s + x.items, 0);
  const failedTotal = results ? Object.values(results).reduce((s, n) => s + n, 0) : 0;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Turnovers</h1>
          <p className="page-head__lede">Every departure runs through clean, inspection and sign-off before the next guest&apos;s code goes out. Early check-in is only offered after a pass.</p>
        </div>
        <div className="page-head__tools">
          <button type="button" className="btn btn--light"><Icon name="send" size={14} /> Post Monday calendar to Slack</button>
          <button type="button" className="btn"><Icon name="plus" size={14} strokeWidth={2.4} /> Schedule clean</button>
        </div>
      </div>

      <div className="grid-4">
        {TURNOVER_STAGES.map((s) => {
          const n = TURNOVERS.filter((t) => t.stage === s.id).length;
          const tone = STAGE_TONE[s.id] || 'beige';
          return (
            <Panel key={s.id} tone={tone} shape={s.id === 'passed' ? 'star' : s.id === 'cleaning' ? 'cross' : undefined}>
              <div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>{s.label}</div>
              <div className="stat__value">{n}</div>
              <div className="panel__sub">{s.id === 'scheduled' ? 'next 7 days' : s.id === 'passed' ? 'this week' : 'right now'}</div>
            </Panel>
          );
        })}
      </div>

      <div className="kanban">
        {TURNOVER_STAGES.map((s) => (
          <div key={s.id} className="kanban__col">
            <div className="kanban__head">
              <span><span className={`dot ${STAGE_TONE[s.id] ? `dot--${STAGE_TONE[s.id]}` : ''}`} style={{ marginRight: 6 }} />{s.label}</span>
              <span className="chip chip--white">{TURNOVERS.filter((t) => t.stage === s.id).length}</span>
            </div>
            {TURNOVERS.filter((t) => t.stage === s.id).sort((a, b) => a.date - b.date).map((t) => (
              <TurnoverCard key={t.id} t={t} selected={t.id === selectedId} onSelect={setSelectedId} />
            ))}
            {TURNOVERS.filter((t) => t.stage === s.id).length === 0 && <div className="empty">Nothing here.</div>}
          </div>
        ))}
      </div>

      <div className="grid-split">
        <Panel tone="white" title="Inspection checklist" sub={`${selected.id} · ${PROPS[selected.property].name} · inspector ${PEOPLE[selected.inspector].name}`} action={
          results === null || results === undefined
            ? <span className="chip chip--yellow">{selected.stage === 'scheduled' ? 'Not started' : 'Clean in progress'}</span>
            : failedTotal === 0 ? <span className="chip chip--green">Passed {selected.passedAt ?? ''}</span> : <span className="chip chip--coral">{failedTotal} failed</span>
        }>
          <ul className="trn-sections">
            {INSPECTION_SECTIONS.map((sec) => {
              const failed = results?.[sec.id] ?? 0;
              const checked = results ? sec.items : 0;
              return (
                <li key={sec.id} className="trn-section">
                  <span className={`row__icon ${failed ? 'row__icon--coral' : results ? 'row__icon--green' : ''}`} style={{ width: 30, height: 30 }}>
                    <Icon name={failed ? 'x' : results ? 'check' : 'clock'} size={14} strokeWidth={2.4} />
                  </span>
                  <span className="row__main">
                    <span className="row__title">{sec.label}</span>
                    <span className="row__meta">{checked - failed}/{sec.items} passed{failed ? ` · ${failed} corrective task${failed > 1 ? 's' : ''} created` : ''}</span>
                  </span>
                  {failed > 0 && <span className="chip chip--coral">Task due {fmtDate(selected.date)}</span>}
                </li>
              );
            })}
          </ul>
          <div className="trn-foot">
            <span className="muted" style={{ fontSize: '0.72rem' }}>{totalItems} items · required photo set {selected.photos >= 10 ? 'complete' : `${selected.photos}/10`}</span>
            <span className="hstack">
              {failedTotal > 0 && <button type="button" className="btn btn--light btn--sm">Reinspect</button>}
              <button type="button" className="btn btn--sm" disabled={!results || failedTotal > 0}>Sign off, guest ready</button>
            </span>
          </div>
        </Panel>

        <div className="stack">
          <Panel tone="beige" title="Cleaner schedule this week" action={<span className="chip chip--white">Request a change</span>}>
            <ul className="trn-week">
              {CLEANER_WEEK.map((dRow) => (
                <li key={dRow.day} className="trn-week__row">
                  <span className="trn-week__day">{dRow.day}</span>
                  <span className="trn-week__cleans">
                    {dRow.cleans.length === 0 && <span className="muted" style={{ fontSize: '0.74rem' }}>No cleans</span>}
                    {dRow.cleans.map((c) => {
                      const cl = cleaner(c.cleaner);
                      return (
                        <span key={c.property + c.window} className="trn-week__clean">
                          <span className={`avatar avatar--sm avatar--${cl.tone}`}>{cl.initials}</span>
                          <span className={`chip chip--${PROPS[c.property].tone}`}>{PROPS[c.property].short}</span>
                          <span className="muted" style={{ fontSize: '0.7rem' }}>{c.window}</span>
                        </span>
                      );
                    })}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel tone="white" title="Cleaners">
            <ul className="rows">
              {CLEANERS.map((c) => (
                <li key={c.id} className="row row--static">
                  <span className={`avatar avatar--${c.tone}`}>{c.initials}</span>
                  <span className="row__main">
                    <span className="row__title">{c.name} <span className="muted" style={{ fontWeight: 400 }}>· {c.phone}</span></span>
                    <span className="row__meta">{c.properties.map((p) => PROPS[p].short).join(', ')} · reports via Slack</span>
                  </span>
                  <span className="row__side"><span className="chip chip--white">{TURNOVERS.filter((t) => t.cleaner === c.id && t.stage !== 'passed').length} upcoming</span></span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}

export default Turnovers;
