import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import { useHospitable } from '../../services/hospitable';
import LiveBookings from '../../components/pms/LiveBookings/LiveBookings';
import { PROPS } from '../../data/ops';
import { fmtTimeIn, zoneOf } from '../../utils/zones';
import './Reservations.css';

/** Times on the home's own clock, not the browser's. */
const fmtT = (iso, localId) => (iso ? fmtTimeIn(new Date(iso), zoneOf(localId ?? 'a22')) : null);
const fmtDay = (s) => (s ? new Date(`${s}T12:00:00`).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) : '');

/** Every booking from Hospitable. Nothing on this page is made up: no token, no rows. */
function Reservations() {
  const h = useHospitable();
  const live = h.status === 'live';
  const props = h.data?.properties ?? [];
  const all = h.data?.reservations ?? [];
  const today = new Date().toISOString().slice(0, 10);
  const arrivals = props.filter((p) => p.arrivingToday);
  const departures = props.filter((p) => p.departingToday);
  const inStay = props.filter((p) => p.inStay);
  const upcoming = all.filter((r) => r.accepted && r.arrival > today).length;
  const requests = all.filter((r) => r.status === 'request' || r.subStatus === 'pending').length;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Reservations</h1>
          <p className="page-head__lede">Every booking from Hospitable: who is in, who is coming, who is leaving. Screening and the direct-booking gate still happen in Hospitable and Happy Guest; this is the one list.</p>
        </div>
        <div className="page-head__tools">
          <button type="button" className="btn btn--light" onClick={() => h.reload()} disabled={h.status === 'loading'}><Icon name="refresh" size={14} /> {h.status === 'loading' ? 'Syncing…' : 'Sync now'}</button>
        </div>
      </div>

      <div className="grid-4">
        <Panel tone="yellow" shape="cross"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Arrivals today</div><div className="stat__value">{live ? arrivals.length : '–'}</div><div className="panel__sub">{live && arrivals.length ? arrivals.map((p) => `${p.arrivingToday.guest} · ${PROPS[p.localId]?.short ?? p.name}`).join(', ') : live ? 'nobody arriving' : 'waiting for Hospitable'}</div></Panel>
        <Panel tone="pink" shape="heart"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Departures today</div><div className="stat__value">{live ? departures.length : '–'}</div><div className="panel__sub">{live && departures.length ? departures.map((p) => `${p.departingToday.guest} · ${PROPS[p.localId]?.short ?? p.name}`).join(', ') : live ? 'nobody leaving' : 'waiting for Hospitable'}</div></Panel>
        <Panel tone="green" shape="star"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>In stay tonight</div><div className="stat__value">{live ? inStay.length : '–'}</div><div className="panel__sub">{live && inStay.length ? inStay.map((p) => `${p.inStay.guest} until ${fmtDay(p.inStay.departure)}`).join(', ') : live ? 'both homes empty' : 'waiting for Hospitable'}</div></Panel>
        <Panel tone="blue" shape="triangle"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Upcoming</div><div className="stat__value">{live ? upcoming : '–'}</div><div className="panel__sub">{live ? `accepted bookings ahead${requests ? ` · ${requests} request${requests === 1 ? '' : 's'} waiting` : ''}` : 'waiting for Hospitable'}</div></Panel>
      </div>

      <LiveBookings h={h} />

      <div className="grid-split grid-split--wide">
        <Panel tone="white" title="Today" sub="Arrivals and departures, times on the home's own clock">
          {!live && <div className="empty">{h.status === 'off' ? 'Put HOSPITABLE_TOKEN in .env and restart the API.' : 'Waiting for Hospitable.'}</div>}
          {live && arrivals.length === 0 && departures.length === 0 && <div className="empty">A quiet day: nobody arrives or leaves today.</div>}
          <div className="res-today">
            {departures.map((p) => {
              const r = all.find((x) => x.id === p.departingToday.id);
              return (
                <div key={p.id} className="row row--static">
                  <span className="row__icon row__icon--pink"><Icon name="logOutDoor" size={15} /></span>
                  <span className="row__main">
                    <span className="row__title">Departure · {p.departingToday.guest}, {p.departingToday.guests ?? '?'} guests{fmtT(r?.checkOut, p.localId) ? `, ${fmtT(r.checkOut, p.localId)} local` : ''}</span>
                    <span className="row__meta">{PROPS[p.localId]?.name ?? p.name}{r?.code ? ` · ${r.code}` : ''}</span>
                  </span>
                </div>
              );
            })}
            {arrivals.map((p) => {
              const r = all.find((x) => x.id === p.arrivingToday.id);
              return (
                <div key={p.id} className="row row--static">
                  <span className="row__icon row__icon--yellow"><Icon name="logIn" size={15} /></span>
                  <span className="row__main">
                    <span className="row__title">Arrival · {p.arrivingToday.guest}, {p.arrivingToday.guests ?? '?'} guests{fmtT(r?.checkIn, p.localId) ? `, ${fmtT(r.checkIn, p.localId)} local` : ''}</span>
                    <span className="row__meta">{PROPS[p.localId]?.name ?? p.name}{r?.code ? ` · ${r.code}` : ''}{r?.platform ? ` · ${r.platform}` : ''}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </Panel>
        <Panel tone="beige" title="Gates, in order" sub="Nothing skips a step">
          <ol className="res-gates">
            <li><strong>Turnover passed.</strong> Inspection signed off on the Turnovers page.</li>
            <li><strong>Screening clear.</strong> Flags answered, escalations decided.</li>
            <li><strong>Verification complete.</strong> Direct bookings: ID and age 25+, agreement, Happy Guest.</li>
            <li><strong>Code released.</strong> Pre-arrival message with the code at 9 AM on arrival day.</li>
          </ol>
        </Panel>
      </div>
    </div>
  );
}

export default Reservations;
