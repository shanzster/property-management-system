import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PROPS } from '../../../data/ops';
import { useTeamPresence, onlineCount } from '../../../data/chatStore';
import { useHomesLive } from '../../../services/hospitable';
import { ROSTER, useCoverage, recordFor, stateOf } from '../../../data/coverageStore';
import { useSyncHealth } from '../../../data/store';
import { PH_ZONE, ZONE_OF, PLACE_OF, zoneLabel, zoneName, fmtTimeIn, dateStrIn, fmtDateIn } from '../../../utils/zones';
import './StatusStrip.css';

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** The homes' clocks, one per distinct zone (A22 and the brand share Eastern). */
const HOME_CLOCKS = [...new Map(Object.entries(ZONE_OF).filter(([id]) => id !== 'brand').map(([id, tz]) => [tz, { id, tz, place: PLACE_OF[id] }])).values()];

/** Live strip in the top bar: the team's clock, each home's clock, and one pill per home with its state right now. */
function StatusStrip() {
  const now = useNow();
  const team = useTeamPresence();
  const homes = useHomesLive();
  const coverage = useCoverage();
  const health = useSyncHealth();
  const dataLed = health.mode !== 'firebase' ? '' : health.status === 'live' ? 'status__led--green' : health.status === 'error' ? 'status__led--coral' : 'status__led--yellow';
  const dataLabel = health.mode !== 'firebase' ? 'This device only' : health.status === 'live' ? 'Saving live' : health.status === 'error' ? 'NOT SAVING' : 'Connecting';
  const onShift = ROSTER.filter((p) => stateOf(p, recordFor(coverage, p.id), now).state === 'on');
  const opsOn = onShift.filter((p) => p.tier === 'ops');
  const escOn = onShift.filter((p) => p.tier === 'escalation');
  const online = onlineCount(team);
  const active = team.filter((m) => m.state !== 'offline');
  const phTime = now.toLocaleTimeString('en-GB', { timeZone: PH_ZONE, hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const phDate = fmtDateIn(now, PH_ZONE);
  const phDay = dateStrIn(now, PH_ZONE);

  return (
    <div className="status" aria-label="Live status">
      <span className="status__clock" title="Philippine time, where the team works">
        <span className="status__live" aria-hidden="true" />
        <span className="status__zone">PH</span>
        <span className="status__time">{phTime}</span>
        <span className="status__date">{phDate}</span>
      </span>
      {HOME_CLOCKS.map(({ id, tz, place }) => {
        const otherDay = dateStrIn(now, tz) !== phDay;
        return (
          <span key={tz} className={`status__clock status__clock--${id}`} title={`${place} right now (${zoneName(tz)}). Posts for ${PROPS[id]?.name ?? place} go out on this clock.`}>
            <span className="status__zone">{place}</span>
            <span className="status__time">{fmtTimeIn(now, tz)}</span>
            <span className="status__date">{zoneLabel(tz)}{otherDay ? ` · ${fmtDateIn(now, tz, { weekday: 'short' })}` : ''}</span>
          </span>
        );
      })}
      {Object.values(PROPS).map((p) => {
        const h = homes.homes[p.id];
        const s = h?.live ?? { tone: 'muted', label: 'Not connected', detail: '' };
        return (
          <span key={p.id} className="status__home" title={`${p.name}: ${s.label}, ${s.detail} (${h?.source === 'hospitable' ? 'live from Hospitable' : h?.source === 'missing' ? 'not in Hospitable' : 'Hospitable not connected'})`}>
            <span className="status__code">{p.short}</span>
            <span className={`status__led status__led--${s.tone}`} aria-hidden="true" />
            <span className="status__label">{s.label}</span>
            <span className="status__detail">{s.detail}</span>
          </span>
        );
      })}
      <Link to="/shift" className="status__home status__team" title={`Shift coverage: ${opsOn.length ? opsOn.map((p) => p.name).join(' + ') : 'nobody'} on operations, ${escOn.length ? escOn.map((p) => p.name).join(' + ') : 'nobody'} on escalations. Opens the live widget.`}>
        <span className="status__code">SHIFT</span>
        <span className={`status__led ${opsOn.length ? 'status__led--green' : 'status__led--coral'}`} aria-hidden="true" />
        <span className="status__label">{opsOn.length ? opsOn.map((p) => p.name).join(' + ') : 'Nobody covering'}</span>
        <span className="status__detail">{escOn.length ? `Esc: ${escOn.map((p) => p.name).join(' + ')}` : 'No escalation'}</span>
      </Link>
      <Link to="/pms/settings" className="status__home status__team" title={health.mode !== 'firebase' ? 'Firebase is not configured: records live in this browser only.' : health.status === 'live' ? `Saving to Firestore (${health.note || 'live'})` : health.note}>
        <span className="status__code">DATA</span>
        <span className={`status__led ${dataLed}`} aria-hidden="true" />
        <span className="status__label">{dataLabel}</span>
        <span className="status__detail">{health.pending ? `${health.pending} waiting` : health.status === 'error' ? 'Fix the rules' : ''}</span>
      </Link>
      <Link to="/pms/chat" className="status__home status__team" title={active.length ? `${active.map((m) => `${m.name} (${m.state})`).join(', ')}` : 'Nobody else is signed in'}>
        <span className="status__code">TEAM</span>
        <span className={`status__led ${online ? 'status__led--green' : ''}`} aria-hidden="true" />
        <span className="status__label">{online} active</span>
        <span className="status__detail status__faces">{active.map((m) => <span key={m.id} className={`status__face status__face--${m.tone}`}>{m.initials}</span>)}</span>
      </Link>
    </div>
  );
}

export default StatusStrip;
