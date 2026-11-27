import { useMemo, useState } from 'react';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import { formatCurrency } from '../../utils/formatCurrency';
import { fmtDate, isToday } from '../../utils/dates';
import { useHospitable } from '../../services/hospitable';
import LiveBookings from '../../components/pms/LiveBookings/LiveBookings';
import {
  RESERVATIONS, RES_STATUS, SCREENING, VERIFICATION, CODE, CHANNELS, PROPS, TODAY_BOARD,
} from '../../data/ops';
import './Reservations.css';

function Chip({ map, id }) {
  const m = map[id];
  if (!m) return null;
  return <span className={`chip ${m.tone ? `chip--${m.tone}` : ''}`}>{m.label}</span>;
}

function nights(r) {
  return Math.round((r.checkOut - r.checkIn) / 86400000);
}

/* ---------- Drawer ---------- */

const GATE = [
  { id: 'id', label: 'Government ID matches the booking name, age 25+' },
  { id: 'age', label: 'Primary guest is 25 or older' },
  { id: 'agreement', label: 'Rental agreement signed' },
  { id: 'portal', label: 'Happy Guest portal complete' },
];

function ReservationDrawer({ r, onClose }) {
  const [sent, setSent] = useState(false);
  const [released, setReleased] = useState(r.code === 'sent');
  const gate = r.gate ?? null;
  const gateComplete = gate ? GATE.every((g) => gate[g.id]) : r.verification === 'na';
  const canRelease = gateComplete && r.screening === 'clear' && !released;

  return (
    <>
      <button type="button" className="drawer-scrim" aria-label="Close" onClick={onClose} />
      <aside className="drawer" aria-label="Reservation details">
        <div className="drawer__head">
          <div>
            <div className="hstack" style={{ marginBottom: '0.4rem' }}>
              <span className="chip chip--white">{r.id}</span>
              <Chip map={CHANNELS} id={r.channel} />
              <Chip map={RES_STATUS} id={r.status} />
            </div>
            <h2 className="drawer__title">{r.guest}</h2>
            <div className="muted" style={{ fontSize: '0.76rem' }}>
              {PROPS[r.property].name} · {fmtDate(r.checkIn)} – {fmtDate(r.checkOut)} · {nights(r)} nights · {r.guests} guests
            </div>
          </div>
          <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>

        <div className="drawer__body">
          <dl className="facts">
            <dt>Email</dt><dd>{r.email}</dd>
            <dt>Booked</dt><dd>{r.bookedAt}</dd>
            <dt>Previous stays</dt><dd>{r.stays}</dd>
            <dt>Gross / fees / net</dt><dd>{formatCurrency(r.gross)} / {formatCurrency(r.fees)} / <strong>{formatCurrency(r.net)}</strong></dd>
            <dt>Messages</dt><dd><a href="#hospitable" className="link">Open in Hospitable</a></dd>
          </dl>

          <Panel tone={r.screening === 'clear' ? 'green' : r.screening === 'escalated' ? 'pink' : 'yellow'} title="Screening checklist" action={<Chip map={SCREENING} id={r.screening} />}>
            <div className="eyebrow" style={{ color: 'var(--cc-text-2)', marginBottom: '0.3rem' }}>Computed flags</div>
            {r.flags.length === 0 ? (
              <div style={{ fontSize: '0.8rem' }}>No flags. Standard questions answered.</div>
            ) : (
              <ul className="res-flags">
                {r.flags.map((f) => <li key={f}><Icon name="flag" size={12} /> {f}</li>)}
              </ul>
            )}
            {r.answers.length > 0 && (
              <>
                <div className="eyebrow" style={{ color: 'var(--cc-text-2)', margin: '0.7rem 0 0.3rem' }}>Templated questions</div>
                <ul className="res-qa">
                  {r.answers.map((qa) => (
                    <li key={qa.q}><strong>{qa.q}</strong><span>{qa.a}</span></li>
                  ))}
                </ul>
              </>
            )}
            {r.screening === 'escalated' && <div className="chip chip--white" style={{ marginTop: '0.6rem' }}>Mandatory escalation: visitors + event language. Waiting on Sean.</div>}
          </Panel>

          {gate ? (
            <Panel tone="white" title="Direct-booking gate" sub="All four must pass before the code is released" action={<Chip map={VERIFICATION} id={r.verification} />}>
              {GATE.map((g) => (
                <div key={g.id} className={`check check--static ${gate[g.id] ? 'is-on' : ''}`}>
                  <span className="check__box">{gate[g.id] && <Icon name="check" size={11} strokeWidth={3} />}</span>
                  <span className="check__label">{g.label}</span>
                </div>
              ))}
            </Panel>
          ) : (
            <Panel tone="white" title="Verification" action={<Chip map={VERIFICATION} id={r.verification} />}>
              <div style={{ fontSize: '0.8rem' }}>Identity verified by {CHANNELS[r.channel].label}. No direct-booking gate applies.</div>
            </Panel>
          )}

          {r.notes && (
            <div>
              <div className="eyebrow" style={{ marginBottom: '0.3rem' }}>Notes</div>
              <div style={{ fontSize: '0.82rem' }}>{r.notes}</div>
            </div>
          )}
        </div>

        <div className="drawer__foot">
          <button type="button" className="btn btn--light" onClick={() => setSent(true)} disabled={sent}>{sent ? 'Questions sent' : 'Send questions'}</button>
          <button type="button" className="btn" disabled={!canRelease} title={!canRelease ? 'Blocked until screening is clear and verification is complete' : undefined} onClick={() => setReleased(true)}>
            {released ? 'Code released' : 'Release code'}
          </button>
        </div>
      </aside>
    </>
  );
}

/* ---------- Page ---------- */

function Reservations() {
  const h = useHospitable();
  const [property, setProperty] = useState('all');
  const [channel, setChannel] = useState('all');
  const [status, setStatus] = useState('all');
  const [openId, setOpenId] = useState(null);

  const rows = useMemo(
    () => RESERVATIONS.filter((r) => (property === 'all' || r.property === property) && (channel === 'all' || r.channel === channel) && (status === 'all' || r.status === status)),
    [property, channel, status]
  );

  const liveProps = h.data?.properties ?? [];
  const liveOn = h.status === 'live';
  const arrivals = liveOn ? liveProps.filter((p) => p.arrivingToday).length : RESERVATIONS.filter((r) => isToday(r.checkIn) || (r.checkIn > new Date() && r.checkIn - new Date() < 86400000)).length;
  const departures = liveOn ? liveProps.filter((p) => p.departingToday).length : RESERVATIONS.filter((r) => r.status === 'departing').length;
  const occupiedTonight = liveProps.filter((p) => p.live?.tone === 'green').length;
  const arrivalGuests = liveOn ? liveProps.reduce((s, p) => s + (p.arrivingToday?.guests ?? 0), 0) : (TODAY_BOARD.arrivals[0]?.guests ?? 0);
  const screeningPending = RESERVATIONS.filter((r) => r.screening !== 'clear').length;
  const blocked = RESERVATIONS.filter((r) => r.verification === 'blocked' || r.verification === 'partial').length;
  const open = RESERVATIONS.find((r) => r.id === openId);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Reservations</h1>
          <p className="page-head__lede">Every booking from Hospitable with the screening, verification and code gates the SOPs require before a guest gets in.</p>
        </div>
        <div className="page-head__tools">
          <button type="button" className="btn btn--light" onClick={() => h.reload()} disabled={h.status === 'loading'}><Icon name="refresh" size={14} /> {h.status === 'loading' ? 'Syncing…' : 'Sync Hospitable'}</button>
          <button type="button" className="btn"><Icon name="plus" size={14} strokeWidth={2.4} /> Direct booking</button>
        </div>
      </div>

      <div className="grid-4">
        <Panel tone="yellow" shape="cross"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Arrivals today</div><div className="stat__value">{arrivals}</div><div className="panel__sub">{arrivalGuests} guests{liveOn ? ' · from Hospitable' : ' · 4:00 PM'}</div></Panel>
        <Panel tone="pink" shape="heart"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Departures today</div><div className="stat__value">{departures}</div><div className="panel__sub">{liveOn ? `${occupiedTonight} home${occupiedTonight === 1 ? '' : 's'} occupied tonight` : 'Confirmed, cleaner notified'}</div></Panel>
        <Panel tone="blue" shape="star"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Screening pending</div><div className="stat__value">{screeningPending}</div><div className="panel__sub">1 escalated to Sean</div></Panel>
        <Panel tone="coral" shape="triangle"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Verification blocked</div><div className="stat__value">{blocked}</div><div className="panel__sub">Codes held until the gate passes</div></Panel>
      </div>

      <LiveBookings h={h} />

      <div className="grid-split grid-split--wide">
        <Panel tone="white" title="Today board" sub="Readiness gates for every arrival and departure (sample workflow until screening is wired)">
          <div className="res-today">
            {TODAY_BOARD.arrivals.map((a) => (
              <div key={a.id} className="row row--static">
                <span className="row__icon row__icon--yellow"><Icon name="logIn" size={15} /></span>
                <span className="row__main">
                  <span className="row__title">Arrival · {a.guest}, {a.guests} guests, {a.time}</span>
                  <span className="row__meta">{PROPS[a.property].name} · {a.turnover}</span>
                </span>
                <span className="row__side"><span className={`chip ${a.ready ? 'chip--green' : 'chip--coral'}`}>{a.ready ? 'Ready' : a.gate}</span></span>
              </div>
            ))}
            {TODAY_BOARD.departures.map((a) => (
              <div key={a.id} className="row row--static">
                <span className="row__icon row__icon--pink"><Icon name="logOutDoor" size={15} /></span>
                <span className="row__main">
                  <span className="row__title">Departure · {a.guest}, {a.guests} guests, {a.time}</span>
                  <span className="row__meta">{PROPS[a.property].name} · {a.cleaner}</span>
                </span>
                <span className="row__side"><span className={`chip ${a.confirmed ? 'chip--green' : 'chip--yellow'}`}>{a.confirmed ? 'Confirmed' : 'Reminder sent'}</span></span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel tone="beige" title="Gates, in order" sub="Nothing skips a step">
          <ol className="res-gates">
            <li><strong>Turnover passed.</strong> Inspection signed off by Macie.</li>
            <li><strong>Screening clear.</strong> Flags answered, escalations decided.</li>
            <li><strong>Verification complete.</strong> Direct bookings: ID and age 25+, agreement, Happy Guest.</li>
            <li><strong>Code released.</strong> Pre-arrival message with the code at 9 AM on arrival day.</li>
          </ol>
        </Panel>
      </div>

      <Panel tone="white" flush>
        <div className="res-table-head">
          <div className="filters">
            <select className="input select" value={property} onChange={(e) => setProperty(e.target.value)} aria-label="Property">
              <option value="all">All homes</option>
              {Object.values(PROPS).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select className="input select" value={channel} onChange={(e) => setChannel(e.target.value)} aria-label="Channel">
              <option value="all">All channels</option>
              {Object.values(CHANNELS).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
            <select className="input select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
              <option value="all">All statuses</option>
              {Object.entries(RES_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          <span className="muted" style={{ fontSize: '0.74rem' }}>{rows.length} reservations</span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Guest</th><th>Channel</th><th>Property</th><th>Dates</th><th className="num">Guests</th><th>Screening</th><th>Verification</th><th>Code</th><th className="num">Net</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="is-clickable" onClick={() => setOpenId(r.id)}>
                  <td>{r.guest}<span className="sub">{r.id}</span></td>
                  <td><Chip map={CHANNELS} id={r.channel} /></td>
                  <td><span className={`chip chip--${PROPS[r.property].tone}`}>{PROPS[r.property].short}</span></td>
                  <td>{fmtDate(r.checkIn)} – {fmtDate(r.checkOut)}<span className="sub">{nights(r)} nights · <Chip map={RES_STATUS} id={r.status} /></span></td>
                  <td className="num">{r.guests}</td>
                  <td><Chip map={SCREENING} id={r.screening} /></td>
                  <td><Chip map={VERIFICATION} id={r.verification} /></td>
                  <td><Chip map={CODE} id={r.code} /></td>
                  <td className="num">{formatCurrency(r.net)}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={9}><div className="empty">No reservations match these filters.</div></td></tr>}
            </tbody>
          </table>
        </div>
      </Panel>

      {open && <ReservationDrawer r={open} onClose={() => setOpenId(null)} />}
    </div>
  );
}

export default Reservations;
