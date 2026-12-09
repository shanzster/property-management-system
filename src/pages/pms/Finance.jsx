import { Link } from 'react-router-dom';
import Panel from '../../components/pms/Panel/Panel';
import Icon from '../../components/pms/Icon/Icon';
import { useHospitable, useHomesLive } from '../../services/hospitable';
import { PROPERTIES } from '../../data/pms';
import { PROPS } from '../../data/ops';
import { money, fmtShort } from '../../utils/format';
import './Finance.css';

const DAY = 86400000;
const isoIn = (days) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
const fmtDay = (s) => new Date(`${s}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' });

/**
 * The money side as the PMS can really see it: booked revenue from Hospitable,
 * read only. Bills, receipts, cards and PriceLabs pricing have no integration
 * yet, so those sections say so instead of showing placeholder numbers.
 */
function Finance() {
  const h = useHospitable();
  const homes = useHomesLive();
  const connected = h.status === 'live';
  const today = isoIn(0);
  const live = (h.data?.reservations ?? []).filter((r) => r.accepted);
  const upcoming = live.filter((r) => r.arrival >= today && r.arrival < isoIn(30)).sort((a, b) => a.arrival.localeCompare(b.arrival));
  const inHouse = live.filter((r) => r.arrival <= today && r.departure > today);
  const rows = Object.values(homes.homes);
  const sum = (key) => (rows.some((x) => x[key] != null) ? rows.reduce((s, x) => s + (x[key] ?? 0), 0) : null);
  const revenueMtd = sum('revenueMtd');
  const nights30 = sum('bookedNights30');
  const occVals = rows.map((x) => x.occupancy30).filter((v) => v != null);
  const occupancy = occVals.length ? occVals.reduce((s, v) => s + v, 0) / occVals.length : null;
  const next30Revenue = connected ? upcoming.reduce((s, r) => s + (r.revenue ?? 0), 0) : null;

  return (
    <div className="page fin">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Finance &amp; pricing</h1>
          <p className="page-head__lede">What Hospitable reports as booked, read only. Payouts, bills, receipts, the cards and PriceLabs are not connected yet, so those sections stay empty rather than showing numbers that are not real.</p>
        </div>
        <div className="page-head__tools">
          {connected ? <span className="chip chip--green"><span className="dot dot--live" /> Hospitable live</span> : <span className="chip chip--yellow">Hospitable not connected</span>}
          <button type="button" className="btn btn--light" onClick={() => h.reload()} disabled={h.status === 'loading'}><Icon name="refresh" size={14} /> {h.status === 'loading' ? 'Syncing…' : 'Sync'}</button>
        </div>
      </div>

      {!connected && h.status !== 'loading' && (
        <Panel tone="yellow" shape="cross">
          <div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>No revenue numbers yet</div>
          <div style={{ fontSize: '0.84rem', marginTop: 4 }}>{h.note || 'Hospitable is not answering.'}</div>
        </Panel>
      )}

      <div className="grid-4">
        <Panel tone="yellow" shape="cross"><div className="stat"><span className="stat__value">{revenueMtd != null ? money(revenueMtd) : '—'}</span><span className="stat__label">Booked revenue, month to date</span></div></Panel>
        <Panel tone="pink" shape="heart"><div className="stat"><span className="stat__value">{next30Revenue != null ? money(next30Revenue) : '—'}</span><span className="stat__label">Arriving in the next 30 days · {connected ? `${upcoming.length} booking${upcoming.length === 1 ? '' : 's'}` : 'no data'}</span></div></Panel>
        <Panel tone="green" shape="triangle"><div className="stat"><span className="stat__value">{occupancy != null ? `${Math.round(occupancy * 100)}%` : '—'}</span><span className="stat__label">Booked, next 30 days{nights30 != null ? ` · ${nights30} nights` : ''}</span></div></Panel>
        <Panel tone="blue" shape="star"><div className="stat"><span className="stat__value">{connected ? inHouse.reduce((s, r) => s + (r.guests ?? 0), 0) : '—'}</span><span className="stat__label">Guests in the houses tonight</span></div></Panel>
      </div>

      <div className="fin-top">
        {PROPERTIES.map((p) => {
          const hl = homes.homes[p.id];
          return (
            <Panel key={p.id} tone={p.tone} className="fin-card">
              <div className="spread">
                <strong>{p.name}</strong>
                <span className="chip chip--white"><span className={`status__led status__led--${hl?.live?.tone ?? 'muted'}`} /> {hl?.live?.label ?? '—'}</span>
              </div>
              <div className="stat-row" style={{ marginTop: '0.6rem' }}>
                <div className="stat"><span className="stat__value">{hl?.revenueMtd != null ? money(hl.revenueMtd) : '—'}</span><span className="stat__label">Rev. MTD</span></div>
                <div className="stat"><span className="stat__value">{hl?.occupancy30 != null ? `${Math.round(hl.occupancy30 * 100)}%` : '—'}</span><span className="stat__label">Booked 30d</span></div>
                <div className="stat"><span className="stat__value">{hl?.next ? fmtShort(hl.next.checkIn) : '—'}</span><span className="stat__label">Next arrival</span></div>
              </div>
              <div className="panel__sub" style={{ marginTop: '0.4rem' }}>{hl?.source === 'hospitable' ? 'From Hospitable' : hl?.live?.detail ?? ''}</div>
            </Panel>
          );
        })}
      </div>

      <Panel tone="white" title="Upcoming bookings" sub="Arrivals in the next 30 days, from Hospitable, with the host revenue on each">
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Guest</th><th>Home</th><th>Stay</th><th className="num">Nights</th><th>Platform</th><th className="num">Revenue</th></tr></thead>
            <tbody>
              {upcoming.map((r) => (
                <tr key={r.id}>
                  <td>{r.guest}{r.guests != null && <span className="sub">{r.guests} guests</span>}</td>
                  <td><span className={`chip chip--${PROPS[r.localId]?.tone ?? 'white'}`}>{PROPS[r.localId]?.short ?? r.propertyName ?? '—'}</span></td>
                  <td>{fmtDay(r.arrival)} – {fmtDay(r.departure)}</td>
                  <td className="num">{r.nights ?? '—'}</td>
                  <td className="muted">{r.platform ?? 'direct'}</td>
                  <td className="num">{r.revenue != null ? money(r.revenue) : '—'}</td>
                </tr>
              ))}
              {upcoming.length === 0 && <tr><td colSpan={6} className="empty">{connected ? 'No arrivals booked in the next 30 days.' : 'Nothing to show until Hospitable is connected.'}</td></tr>}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid-split">
        <Panel tone="beige" title="Not connected yet" sub="These stay empty until the integration lands">
          <ul className="rows">
            {[
              ['Baselane', 'Payouts, bills to pay, receipts and the spend log'],
              ['Amazon business cards', 'Spend per card and property'],
              ['PriceLabs', 'Pricing per home, anomalies and the weekly data pack'],
            ].map(([name, what]) => (
              <li key={name} className="row row--static">
                <span className="row__icon"><Icon name="dollar" size={15} /></span>
                <span className="row__main"><span className="row__title">{name}</span><span className="row__meta">{what}</span></span>
                <span className="chip chip--white">Not connected</span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel tone="white" title="Pricing changes" sub="Written approval before anything changes in PriceLabs">
          <p className="muted" style={{ margin: 0, fontSize: '0.8rem', lineHeight: 1.5 }}>Minimum and maximum prices, stay lengths, seasonal restrictions and date overrides need a CEO go-ahead. There is no form for those requests in the PMS yet, so none are listed here; when one exists they will appear in <Link to="/pms/approvals" className="link">Approvals</Link> like posts and emails do.</p>
        </Panel>
      </div>
    </div>
  );
}

export default Finance;
