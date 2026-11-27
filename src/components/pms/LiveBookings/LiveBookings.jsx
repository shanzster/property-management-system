/**
 * The real bookings from Hospitable, as a table: in stay and upcoming first,
 * then (on request) the recent past and cancellations. Used by Reservations
 * (Operations) and Bookings (Marketing, compact: no revenue column).
 */
import { useState } from 'react';
import Panel from '../Panel/Panel';
import { formatCurrency } from '../../../utils/formatCurrency';
import { PROPS } from '../../../data/ops';
import './LiveBookings.css';

const PLATFORM_TONE = { airbnb: 'coral', vrbo: 'blue', booking: 'blue', direct: 'green', homeaway: 'blue' };
const LOCAL_TONE = { a22: 'yellow', samaya: 'pink' };

function liveStatus(r, today) {
  if (!r.accepted) return { label: r.status === 'cancelled' ? 'Cancelled' : r.status === 'not accepted' ? 'Not accepted' : r.status, tone: '' };
  if (r.arrival <= today && r.departure > today) return { label: 'In stay', tone: 'green' };
  if (r.arrival === today) return { label: 'Arriving today', tone: 'blue' };
  if (r.departure === today) return { label: 'Departing today', tone: 'yellow' };
  if (r.arrival > today) return { label: 'Upcoming', tone: 'blue' };
  return { label: 'Departed', tone: '' };
}

const fmtDay = (s) => (s ? new Date(`${s}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '—');

function LiveBookings({ h, compact = false }) {
  const [showPast, setShowPast] = useState(false);
  const [showCancelled, setShowCancelled] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const all = h.data?.reservations ?? [];
  const rows = all
    .filter((r) => (showCancelled || r.accepted) && (showPast || (r.departure ?? '') >= today))
    .sort((a, b) => (a.arrival ?? '').localeCompare(b.arrival ?? ''));
  const stamp = h.fetchedAt ? h.fetchedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null;
  return (
    <Panel
      tone="white"
      flush
      className="lb"
      title="Live from Hospitable"
      sub={h.status === 'live' ? `${all.filter((r) => r.accepted).length} accepted bookings in the window · fetched ${stamp}${h.note ? ` · ${h.note}` : ''}` : h.status === 'loading' ? 'Fetching…' : h.note}
      action={
        <div className="hstack">
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setShowPast((v) => !v)}>{showPast ? 'Hide past' : 'Show past'}</button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setShowCancelled((v) => !v)}>{showCancelled ? 'Hide cancelled' : 'Show cancelled'}</button>
          <span className={`chip ${h.status === 'live' ? 'chip--green' : h.status === 'off' ? 'chip--white' : 'chip--yellow'}`}><span className={`dot ${h.status === 'live' ? 'dot--live' : ''}`} /> {h.status === 'live' ? 'Connected' : h.status === 'off' ? 'Not connected' : h.status === 'loading' ? 'Loading' : 'Offline'}</span>
        </div>
      }
    >
      {h.status !== 'live' && <div className="empty" style={{ padding: '1.2rem' }}>{h.status === 'off' ? 'Put a Hospitable personal access token in .env as HOSPITABLE_TOKEN and restart npm run api.' : h.note || 'Waiting for Hospitable…'}</div>}
      {h.status === 'live' && (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Guest</th><th>Channel</th><th>Home</th><th>Dates</th><th className="num">Nights</th><th className="num">Guests</th><th>Status</th>{!compact && <th className="num">Revenue</th>}</tr></thead>
            <tbody>
              {rows.map((r) => {
                const st = liveStatus(r, today);
                return (
                  <tr key={r.id}>
                    <td>{r.guest}<span className="sub">{r.code}</span></td>
                    <td><span className={`chip ${PLATFORM_TONE[r.platform] ? `chip--${PLATFORM_TONE[r.platform]}` : 'chip--white'}`}>{r.platform}</span></td>
                    <td>{r.localId && PROPS[r.localId] ? <span className={`chip chip--${LOCAL_TONE[r.localId] ?? 'white'}`}>{PROPS[r.localId].short}</span> : <span className="chip chip--white">{r.propertyName ?? '—'}</span>}</td>
                    <td>{fmtDay(r.arrival)} – {fmtDay(r.departure)}</td>
                    <td className="num">{r.nights ?? '—'}</td>
                    <td className="num">{r.guests ?? '—'}</td>
                    <td><span className={`chip ${st.tone ? `chip--${st.tone}` : 'chip--white'}`}>{st.label}</span></td>
                    {!compact && <td className="num">{r.revenue == null ? '—' : formatCurrency(r.revenue)}</td>}
                  </tr>
                );
              })}
              {rows.length === 0 && <tr><td colSpan={compact ? 7 : 8}><div className="empty">Nothing in this window.</div></td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

export default LiveBookings;
