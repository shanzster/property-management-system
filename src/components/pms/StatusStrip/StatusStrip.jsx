import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PROPS } from '../../../data/ops';
import { stateFor } from '../../../data/live';
import { useTeamPresence, onlineCount } from '../../../data/chatStore';
import { useHomesLive } from '../../../services/hospitable';
import './StatusStrip.css';

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** Live strip in the top bar: clock, date and one pill per home with its state right now. */
function StatusStrip() {
  const now = useNow();
  const team = useTeamPresence();
  const homes = useHomesLive();
  const online = onlineCount(team);
  const active = team.filter((m) => m.state !== 'offline');
  const time = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const date = now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

  return (
    <div className="status" aria-label="Live status">
      <span className="status__clock" title="Local time">
        <span className="status__live" aria-hidden="true" />
        <span className="status__time">{time}</span>
        <span className="status__date">{date}</span>
      </span>
      {Object.values(PROPS).map((p) => {
        const h = homes.homes[p.id];
        const s = h?.live ?? stateFor(p.id);
        return (
          <span key={p.id} className="status__home" title={`${p.name}: ${s.label}, ${s.detail} (${h?.source === 'hospitable' ? 'live from Hospitable' : h?.source === 'missing' ? 'not in Hospitable' : 'sample'})`}>
            <span className="status__code">{p.short}</span>
            <span className={`status__led status__led--${s.tone}`} aria-hidden="true" />
            <span className="status__label">{s.label}</span>
            <span className="status__detail">{s.detail}</span>
          </span>
        );
      })}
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
