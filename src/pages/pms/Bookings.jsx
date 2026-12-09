import { Link } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import LiveBookings from '../../components/pms/LiveBookings/LiveBookings';
import { useHospitable, useHomesLive, useOpenDates } from '../../services/hospitable';
import { PROPS } from '../../data/social';
import { PROPERTIES } from '../../data/pms';
import { money, fmtShort } from '../../utils/format';
import './Bookings.css';

const TONE = { a22: 'yellow', samaya: 'pink' };
const DAY = 86400000;
const isoIn = (days) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
const fmtGap = (s) => new Date(`${s}T12:00:00`).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });

/** Marketing's read-only view of the bookings: who is coming, what is still unsold, and where to aim the posts. */
function Bookings() {
  const h = useHospitable();
  const homes = useHomesLive();
  const openDates = useOpenDates(120);
  const today = isoIn(0);
  const live = (h.data?.reservations ?? []).filter((r) => r.accepted);
  const inHouse = live.filter((r) => r.arrival <= today && r.departure > today);
  const arriving7 = live.filter((r) => r.arrival >= today && r.arrival < isoIn(7));
  const next30 = live.filter((r) => r.arrival >= today && r.arrival < isoIn(30));
  const gaps = Object.entries(openDates.byHome)
    .flatMap(([id, g]) => g.gaps.map((gap) => ({ ...gap, home: id })))
    .filter((g) => g.nights >= 2)
    .sort((a, b) => a.start.localeCompare(b.start));
  const openNights90 = gaps.filter((g) => g.start < isoIn(90)).reduce((s, g) => s + g.nights, 0);
  const soon = gaps.filter((g) => g.soon).length;

  return (
    <div className="page bk">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Bookings</h1>
          <p className="page-head__lede">What Hospitable says is booked and what is still open, so posts and ads aim at the nights that need selling. Read-only here; screening and door codes live on the Operations side.</p>
        </div>
        <div className="page-head__tools">
          <button type="button" className="btn btn--light" onClick={() => h.reload()} disabled={h.status === 'loading'}><Icon name="refresh" size={14} /> {h.status === 'loading' ? 'Syncing…' : 'Sync Hospitable'}</button>
          <Link to="/pms/social?view=monthly" className="btn"><Icon name="calendar" size={14} /> Plan posts</Link>
        </div>
      </div>

      <div className="grid-4">
        <Panel tone="green" shape="heart"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>In the house now</div><div className="stat__value">{inHouse.reduce((s, r) => s + (r.guests ?? 0), 0)}</div><div className="panel__sub">{inHouse.length ? inHouse.map((r) => `${r.guest} at ${PROPS[r.localId]?.short ?? r.propertyName}`).join(' · ') : 'nobody tonight'}</div></Panel>
        <Panel tone="blue" shape="star"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Arriving in 7 days</div><div className="stat__value">{arriving7.length}</div><div className="panel__sub">{arriving7.length ? `${arriving7.reduce((s, r) => s + (r.guests ?? 0), 0)} guests` : 'no arrivals this week'}</div></Panel>
        <Panel tone="yellow" shape="cross"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Next 30 days</div><div className="stat__value">{next30.length}</div><div className="panel__sub">bookings · {money(next30.reduce((s, r) => s + (r.revenue ?? 0), 0))} revenue</div></Panel>
        <Panel tone="coral" shape="triangle"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Open nights, 90 days</div><div className="stat__value">{openNights90}</div><div className="panel__sub">{soon} gap{soon === 1 ? '' : 's'} starting within two weeks</div></Panel>
      </div>

      <div className="bk-homes">
        {PROPERTIES.map((p) => {
          const hl = homes.homes[p.id];
          return (
            <Panel key={p.id} tone={p.tone} className="bk-home">
              <div className="spread">
                <strong>{p.name}</strong>
                <span className="chip chip--white"><span className={`status__led status__led--${hl.live.tone}`} /> {hl.live.label}</span>
              </div>
              <div className="bk-home__stats">
                <div><span className="stat__value">{hl.occupancy30 == null ? '—' : `${Math.round(hl.occupancy30 * 100)}%`}</span><span className="stat__label">Next 30 days booked</span></div>
                <div><span className="stat__value">{hl.revenueMtd == null ? '—' : money(hl.revenueMtd)}</span><span className="stat__label">Rev. MTD</span></div>
                <div><span className="stat__value">{hl.next ? fmtShort(hl.next.checkIn) : '—'}</span><span className="stat__label">Next arrival{hl.next ? ` · ${hl.next.guests} guests` : ''}</span></div>
              </div>
              <div className="muted" style={{ fontSize: '0.72rem' }}>{hl.source === 'hospitable' ? hl.live.detail : hl.source === 'missing' ? 'Not in Hospitable yet. Add the listing there and it shows up here.' : hl.source === 'loading' ? 'Asking Hospitable…' : 'Hospitable is not connected: no numbers until it is.'}</div>
            </Panel>
          );
        })}
      </div>

      <div className="grid-split grid-split--wide">
        <LiveBookings h={h} compact />
        <Panel tone="white" title="Open dates to market" sub={openDates.status === 'live' ? 'Two nights or more with nobody in the house, next 120 days' : 'Needs Hospitable'}>
          {openDates.status === 'live' && gaps.length === 0 && <div className="muted" style={{ fontSize: '0.78rem' }}>Every night has guests. Nothing to push.</div>}
          <div className="bk-gaps">
            {gaps.map((g) => (
              <Link key={`${g.home}-${g.start}`} to={`/pms/social?date=${g.start}&view=monthly`} className="home-gap" title="Plan posts for these dates">
                <span className={`chip chip--${TONE[g.home] ?? 'white'}`}>{PROPS[g.home]?.short ?? g.home}</span>
                <span className="home-gap__dates">{fmtGap(g.start)}{g.nights > 1 ? ` – ${fmtGap(g.end)}` : ''}</span>
                <span className="home-gap__meta">{g.nights} night{g.nights === 1 ? '' : 's'}{g.weekend ? ' · weekend' : ''}</span>
                {g.soon && <span className="chip chip--coral">Soon</span>}
                <Icon name="chevronRight" size={13} />
              </Link>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

export default Bookings;
