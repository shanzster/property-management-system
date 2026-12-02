import { Link } from 'react-router-dom';
import Icon from '../Icon/Icon';
import Panel from '../Panel/Panel';
import { useShifts, openShiftFor, clockIn, clockOut, pauseShift, resumeShift, openBreak, breakMs, shiftHours, fmtElapsed, fmtHours, hoursBetween, isLongShift, phDayStart } from '../../../data/timeStore';
import { useNow } from '../../../hooks/useNow';
import { postSystem } from '../../../data/chatStore';
import { PH_ZONE, fmtTimeIn } from '../../../utils/zones';
import './ShiftCard.css';

/**
 * Time in / time out for the signed-in person. Compact on the role homes,
 * the full panel on the Timesheet page. `member` is the team record.
 */
function ShiftCard({ member, compact = false, onChange }) {
  const list = useShifts();
  const open = openShiftFor(list, member.id);
  const now = useNow(open ? 1000 : 30000);
  const dayStart = phDayStart(now);
  const todayHours = hoursBetween(list.filter((s) => s.person === member.id), dayStart, now, now);
  const long = open && isLongShift(open, now);
  const brk = open ? openBreak(open) : null;
  const breaks = open?.breaks ?? [];
  const breakTotal = open ? breakMs(open, now) : 0;

  const timeIn = () => {
    const s = clockIn(member.id);
    if (!s) return;
    postSystem('general', `${member.name} timed in · ${fmtTimeIn(s.inAt, PH_ZONE)} PH`, member);
    onChange?.('in', s);
  };
  const timeOut = () => {
    if (!open) return;
    const s = clockOut(open.id);
    if (!s) return;
    postSystem('general', `${member.name} timed out · ${fmtTimeIn(s.outAt, PH_ZONE)} PH · ${fmtHours((s.outAt - s.inAt) / 3600000)} today`, member);
    onChange?.('out', s);
  };
  const pause = () => {
    if (!open) return;
    const s = pauseShift(open.id);
    if (!s) return;
    postSystem('general', `${member.name} is on a break · ${fmtTimeIn(new Date(), PH_ZONE)} PH`, member);
    onChange?.('pause', s);
  };
  const resume = () => {
    if (!open) return;
    const s = resumeShift(open.id);
    if (!s) return;
    const last = s.breaks[s.breaks.length - 1];
    postSystem('general', `${member.name} is back · ${fmtHours((last.endAt - last.startAt) / 3600000)} break`, member);
    onChange?.('resume', s);
  };

  return (
    <Panel tone={brk ? 'yellow' : open ? 'green' : member.tone === 'beige' ? 'white' : member.tone} shape={open ? 'star' : 'cross'} className={`shift ${compact ? 'shift--compact' : ''} ${open ? 'is-on' : ''} ${brk ? 'is-paused' : ''}`}>
      <div className="shift__top">
        <span className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>{brk ? 'On a break' : open ? 'On shift' : 'Off shift'}</span>
        <span className={`dot ${brk ? 'dot--yellow' : open ? 'dot--green dot--live' : ''}`} />
      </div>
      <div className="shift__clock tabular">{brk ? fmtElapsed(now - brk.startAt) : open ? fmtElapsed(shiftHours(open, now) * 3600000) : fmtHours(todayHours)}</div>
      <div className="shift__meta">
        {brk ? <>Paused at {fmtTimeIn(brk.startAt, PH_ZONE)} PH · {fmtHours(shiftHours(open, now))} worked this shift</> : open ? <>Since {fmtTimeIn(open.inAt, PH_ZONE)} PH · {fmtHours(todayHours)} today{breakTotal > 0 && <> · {fmtHours(breakTotal / 3600000)} on breaks</>}</> : todayHours > 0 ? 'worked today · timed out' : `Not timed in yet · ${fmtTimeIn(now, PH_ZONE)} PH`}
      </div>
      {open && breaks.length > 0 && !compact && (
        <ul className="shift__breaks">
          {breaks.map((b) => <li key={b.id}><Icon name="clock" size={11} /> {fmtTimeIn(b.startAt, PH_ZONE)}{b.endAt ? <> to {fmtTimeIn(b.endAt, PH_ZONE)} · {fmtHours((b.endAt - b.startAt) / 3600000)}</> : ' · running'}</li>)}
        </ul>
      )}
      {long && <div className="shift__warn">This shift has run over 14 hours. Forgot to time out? Fix the time on the Timesheet page.</div>}
      <div className="shift__actions">
        {open && (brk
          ? <button type="button" className="btn btn--block" onClick={resume}><Icon name="logIn" size={14} strokeWidth={2.2} /> Back from break</button>
          : <button type="button" className="btn btn--light btn--block" onClick={pause}><Icon name="clock" size={14} strokeWidth={2.2} /> Take a break</button>)}
        {open
          ? <button type="button" className={`btn btn--block ${brk ? 'btn--light' : ''}`} onClick={timeOut}><Icon name="logOutDoor" size={14} strokeWidth={2.2} /> Time out</button>
          : <button type="button" className="btn btn--yellow btn--block" onClick={timeIn}><Icon name="logIn" size={14} strokeWidth={2.2} /> Time in</button>}
        {compact && <Link to="/pms/time" className="btn btn--light btn--sm btn--block">Timesheet</Link>}
      </div>
    </Panel>
  );
}

export default ShiftCard;
