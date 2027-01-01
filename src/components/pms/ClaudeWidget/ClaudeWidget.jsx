import { useClaudeState } from '../../../data/claudeStore';
import { ago } from '../../../utils/format';
import './ClaudeWidget.css';

/** Claude's starburst mark, drawn here so the widget needs no image. */
function ClaudeMark({ size = 30 }) {
  const rays = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    const r = i % 2 ? 11 : 13;
    return <line key={i} x1={16 + Math.cos(a) * 4} y1={16 + Math.sin(a) * 4} x2={16 + Math.cos(a) * r} y2={16 + Math.sin(a) * r} />;
  });
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round">
      {rays}
    </svg>
  );
}

/**
 * Dashboard tile: is Claude on? Green circle while the watcher on Sean's laptop is sending
 * heartbeats (npm run claude:wait), red when it has gone quiet. Reads Firestore, so it is
 * right on the hosted site and on a phone too.
 */
export default function ClaudeWidget() {
  const s = useClaudeState();
  const on = s.state !== 'off';
  const since = s.at && s.at.getTime() > 0 ? (s.ageS < 90 ? `${Math.round(s.ageS)}s ago` : `${ago(s.at)} ago`) : 'never';
  const detail = on ? (s.state === 'working' ? 'Busy with a task' : 'Listening on the laptop') : `Last seen ${since}`;
  return (
    <div className={`cw cw--${on ? 'on' : 'off'}`} title={on ? `Claude is on (heartbeat ${since}${s.host ? ` from ${s.host}` : ''})` : 'Claude Code is not running the bridge on Sean\u2019s laptop'}>
      <span className="cw__mark">
        <ClaudeMark />
        <span className="cw__dot" aria-hidden="true" />
      </span>
      <span className="cw__text">
        <span className="cw__name">Claude</span>
        <span className="cw__state">{on ? 'Online' : 'Offline'}</span>
        <span className="cw__detail">{detail}</span>
      </span>
    </div>
  );
}
