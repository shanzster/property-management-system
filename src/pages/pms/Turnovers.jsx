import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import { useAuth } from '../../context/AuthContext';
import { memberFor } from '../../data/team';
import { fmtDate } from '../../utils/dates';
import { TURNOVER_STAGES, INSPECTION_SECTIONS, PROPS } from '../../data/ops';
import { useHospitable } from '../../services/hospitable';
import { useTurnoverState, turnoversFrom, setTurnoverStage, setTurnoverNote, STAGE_IDS } from '../../data/turnoverStore';
import { fmtTimeIn, zoneOf } from '../../utils/zones';
import './Turnovers.css';

const STAGE_TONE = { scheduled: '', cleaning: 'yellow', inspection: 'blue', passed: 'green' };
const fmtDay = (s) => fmtDate(new Date(`${s}T12:00:00`));
/** Check-in and checkout times on the home's own clock (Bethel for A22, Sedona for Samaya). */
const fmtT = (iso, localId) => (iso ? fmtTimeIn(new Date(iso), zoneOf(localId ?? 'a22')) : null);

function TurnoverCard({ t, selected, onSelect }) {
  const p = PROPS[t.localId];
  return (
    <button type="button" className={`kcard trn-card ${selected ? 'is-selected' : ''}`} onClick={() => onSelect(t.id)}>
      <div className="spread">
        {p ? <span className={`chip chip--${p.tone}`}>{p.short}</span> : <span className="chip chip--white">Home</span>}
        <span className="kcard__meta">{t.isToday ? 'Today' : fmtDay(t.date)}</span>
      </div>
      <div className="kcard__title">{t.guest} out{fmtT(t.checkOut, t.localId) ? ` ${fmtT(t.checkOut, t.localId)}` : ''}</div>
      <div className="kcard__meta">{t.next ? `Next: ${t.next.guest}, ${t.next.guests ?? '?'} guests, ${t.next.sameDay ? 'same day' : fmtDay(t.next.arrival)}${fmtT(t.next.checkIn, t.localId) ? ` at ${fmtT(t.next.checkIn, t.localId)}` : ''}` : 'No arrival booked after this yet'}</div>
      {t.note && <div className="kcard__meta trn-card__note"><Icon name="flag" size={11} /> {t.note}</div>}
      <div className="kcard__foot">
        <span className="chip chip--white">{t.code}</span>
        <span className="hstack" style={{ gap: '0.3rem' }}>
          {t.next?.sameDay && t.stage !== 'passed' && <span className="chip chip--coral">Same-day</span>}
          {t.stage === 'passed' && <span className="chip chip--green">Guest ready</span>}
        </span>
      </div>
    </button>
  );
}

function Turnovers() {
  const { user } = useAuth();
  const me = memberFor(user);
  const h = useHospitable();
  const state = useTurnoverState();
  const list = useMemo(() => turnoversFrom(h.data?.reservations ?? [], state), [h.data, state]);
  const [selectedId, setSelectedId] = useState(null);
  const selected = list.find((t) => t.id === selectedId) ?? list.find((t) => t.isToday) ?? list[0] ?? null;
  const [note, setNote] = useState('');
  const live = h.status === 'live';
  const totalItems = INSPECTION_SECTIONS.reduce((s, x) => s + x.items, 0);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Turnovers</h1>
          <p className="page-head__lede">Every departure in Hospitable is a turnover. Move it through clean, inspection and sign-off before the next guest&apos;s code goes out. Early check-in is only offered after a pass.</p>
        </div>
        <div className="page-head__tools">
          <button type="button" className="btn btn--light" onClick={() => h.reload()} disabled={h.status === 'loading'}><Icon name="refresh" size={14} /> {h.status === 'loading' ? 'Syncing…' : 'Sync Hospitable'}</button>
          <Link to="/pms/schedule" className="btn btn--light"><Icon name="calendar" size={14} /> Week schedule</Link>
        </div>
      </div>

      {!live && <Panel tone="yellow"><strong>{h.status === 'off' ? 'Hospitable is not connected.' : h.status === 'loading' ? 'Fetching Hospitable…' : 'Hospitable is not answering.'}</strong> <span className="muted">{h.status === 'off' ? 'Turnovers come from the departures there; put HOSPITABLE_TOKEN in .env and restart the API.' : h.note}</span></Panel>}

      <div className="grid-4">
        {TURNOVER_STAGES.map((s) => {
          const n = list.filter((t) => t.stage === s.id).length;
          return (
            <Panel key={s.id} tone={STAGE_TONE[s.id] || 'beige'} shape={s.id === 'passed' ? 'star' : s.id === 'cleaning' ? 'cross' : undefined}>
              <div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>{s.label}</div>
              <div className="stat__value">{live ? n : '–'}</div>
              <div className="panel__sub">{s.id === 'scheduled' ? 'departures in the next 10 days' : s.id === 'passed' ? 'signed off' : 'right now'}</div>
            </Panel>
          );
        })}
      </div>

      <div className="kanban">
        {TURNOVER_STAGES.map((s) => (
          <div key={s.id} className="kanban__col">
            <div className="kanban__head">
              <span><span className={`dot ${STAGE_TONE[s.id] ? `dot--${STAGE_TONE[s.id]}` : ''}`} style={{ marginRight: 6 }} />{s.label}</span>
              <span className="chip chip--white">{list.filter((t) => t.stage === s.id).length}</span>
            </div>
            {list.filter((t) => t.stage === s.id).map((t) => <TurnoverCard key={t.id} t={t} selected={selected?.id === t.id} onSelect={setSelectedId} />)}
            {list.filter((t) => t.stage === s.id).length === 0 && <div className="empty">{live ? 'Nothing here.' : '—'}</div>}
          </div>
        ))}
      </div>

      {selected && (
        <div className="grid-split">
          <Panel tone="white" title={`${selected.guest} · ${PROPS[selected.localId]?.name ?? 'Home'}`} sub={`Checkout ${selected.isToday ? 'today' : fmtDay(selected.date)}${fmtT(selected.checkOut, selected.localId) ? ` at ${fmtT(selected.checkOut, selected.localId)} ${PROPS[selected.localId]?.short === 'A22' ? 'Bethel time' : 'Sedona time'}` : ''}${selected.next ? ` · next guest ${selected.next.sameDay ? 'arrives the same day' : `arrives ${fmtDay(selected.next.arrival)}`}` : ''}`} action={<span className={`chip chip--${STAGE_TONE[selected.stage] || 'white'}`}>{TURNOVER_STAGES.find((s) => s.id === selected.stage)?.label}</span>}>
            <div className="eyebrow" style={{ marginBottom: '0.4rem' }}>Stage</div>
            <div className="hstack" style={{ flexWrap: 'wrap' }}>
              {TURNOVER_STAGES.map((s) => (
                <button type="button" key={s.id} className={`chip chip--lg ${selected.stage === s.id ? 'chip--ink' : 'chip--white'}`} onClick={() => setTurnoverStage(selected.id, s.id, me?.id)}>
                  {s.label}{selected.stamps?.[s.id] && <span className="muted" style={{ marginLeft: 4, fontSize: '0.66rem' }}>{new Date(selected.stamps[s.id]).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>}
                </button>
              ))}
            </div>
            <div className="eyebrow" style={{ margin: '0.9rem 0 0.3rem' }}>Inspection, {totalItems} items in {INSPECTION_SECTIONS.length} sections</div>
            <ul className="trn-sections">
              {INSPECTION_SECTIONS.map((sec) => (
                <li key={sec.id} className="trn-section">
                  <span className={`row__icon ${selected.stage === 'passed' ? 'row__icon--green' : ''}`} style={{ width: 30, height: 30 }}><Icon name={selected.stage === 'passed' ? 'check' : 'clock'} size={14} strokeWidth={2.4} /></span>
                  <span className="row__main"><span className="row__title">{sec.label}</span><span className="row__meta">{sec.items} items</span></span>
                </li>
              ))}
            </ul>
            <div className="eyebrow" style={{ margin: '0.9rem 0 0.3rem' }}>Note for this turnover</div>
            <div className="hstack">
              <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={selected.note || 'Cleaner confirmed, keys with Maria, hot tub to check'} onKeyDown={(e) => { if (e.key === 'Enter') { setTurnoverNote(selected.id, note); setNote(''); } }} />
              <button type="button" className="btn btn--light btn--sm" onClick={() => { setTurnoverNote(selected.id, note); setNote(''); }} disabled={!note.trim() && !selected.note}>Save</button>
            </div>
            <div className="trn-foot">
              <span className="muted" style={{ fontSize: '0.72rem' }}>{STAGE_IDS.indexOf(selected.stage) < 3 ? 'Sign off only after the inspection photos are in Slack.' : `Signed off${selected.stamps?.passed ? ` ${new Date(selected.stamps.passed).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}.`}</span>
              {selected.stage !== 'passed' && <button type="button" className="btn btn--sm" onClick={() => setTurnoverStage(selected.id, STAGE_IDS[Math.min(3, STAGE_IDS.indexOf(selected.stage) + 1)], me?.id)}>{selected.stage === 'inspection' ? 'Sign off, guest ready' : `Move to ${TURNOVER_STAGES[STAGE_IDS.indexOf(selected.stage) + 1].label.toLowerCase()}`}</button>}
            </div>
          </Panel>

          <Panel tone="beige" title="Coming up" sub="Departures in the next 10 days, from Hospitable">
            <ul className="rows">
              {list.filter((t) => !t.isPast).map((t) => (
                <li key={t.id}>
                  <button type="button" className={`row ${selected.id === t.id ? 'is-selected' : ''}`} onClick={() => setSelectedId(t.id)}>
                    <span className={`row__icon row__icon--${PROPS[t.localId]?.tone ?? ''}`}><Icon name="broom" size={14} /></span>
                    <span className="row__main"><span className="row__title">{t.isToday ? 'Today' : fmtDay(t.date)} · {PROPS[t.localId]?.short ?? 'Home'}</span><span className="row__meta">{t.guest} out{t.next ? ` · ${t.next.guest} in ${t.next.sameDay ? 'same day' : fmtDay(t.next.arrival)}` : ''}</span></span>
                    <span className="row__side"><span className={`chip chip--${STAGE_TONE[t.stage] || 'white'}`}>{TURNOVER_STAGES.find((s) => s.id === t.stage)?.label}</span></span>
                  </button>
                </li>
              ))}
              {live && list.filter((t) => !t.isPast).length === 0 && <li className="muted" style={{ fontSize: '0.76rem' }}>No departures in the next 10 days.</li>}
            </ul>
          </Panel>
        </div>
      )}
      {live && list.length === 0 && <div className="empty">No departures between two days ago and ten days out. Nothing to turn over.</div>}
    </div>
  );
}

export default Turnovers;
