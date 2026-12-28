/**
 * /shift — the live shift widget. One link, no sign-in, works on a phone:
 * the Eastern clock, who is covering operations right now (Kim, Sean, both
 * or nobody) and who is on second call for escalations (Divya, Yash) with the
 * hours they can be reached. Kim and Sean clock in and out here; Divya and
 * Yash mark a window. Nothing about worked hours is shown: that is the
 * Timesheet. Every open copy of the page updates live through Firestore.
 *
 * `?embed=1` drops the header and footer so it can sit in an iframe.
 */
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import { useAuth } from '../../context/AuthContext';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { useNow } from '../../hooks/useNow';
import { TIERS, ROSTER, PERSON, byTier, ET_ZONE, PH_ZONE, HANDOVER, whereFor, useCoverage, useCoverageSync, recordFor, stateOf, shiftFor, clockIn, clockOut, setWindow, clearWindow, defaultWindow } from '../../data/coverageStore';
import { fmtTimeIn, fmtDateIn, dateStrIn, zoneLabel, zoneName } from '../../utils/zones';
import './pms-theme.css';
import './cc.css';
import './Shift.css';

const ME_KEY = 'nirvana:shift-me';

/**
 * "4:00 PM ET · 5:00 AM PH (Tue) · 2:30 AM IST": the Eastern time, the Philippine
 * clock, then the person's own clock when it is neither. A clock on another day
 * than ET carries its weekday.
 */
function pair(date, local = null) {
  const et = dateStrIn(date, ET_ZONE);
  const on = (tz) => `${fmtTimeIn(date, tz)} ${zoneLabel(tz)}${dateStrIn(date, tz) === et ? '' : ` (${fmtDateIn(date, tz, { weekday: 'short' })})`}`;
  const parts = [on(ET_ZONE), on(PH_ZONE)];
  if (local && local !== ET_ZONE && local !== PH_ZONE) parts.push(on(local));
  return parts.join(' · ');
}

function Clock({ now }) {
  const et = now.toLocaleTimeString('en-US', { timeZone: ET_ZONE, hour: 'numeric', minute: '2-digit', second: '2-digit' });
  const otherDay = dateStrIn(now, ET_ZONE) !== dateStrIn(now, PH_ZONE);
  return (
    <div className="shift-clock">
      <div className="shift-clock__main">
        <span className="shift-clock__live" aria-hidden="true" />
        <span className="shift-clock__time tabular">{et}</span>
        <span className="shift-clock__zone">{zoneLabel(ET_ZONE)}</span>
      </div>
      <div className="shift-clock__sub">
        <span>{fmtDateIn(now, ET_ZONE, { weekday: 'long', month: 'long', day: 'numeric' })} · Eastern time, Bethel</span>
        <span className="muted">{fmtTimeIn(now, PH_ZONE)} PH{otherDay ? ` (${fmtDateIn(now, PH_ZONE, { weekday: 'short' })})` : ''}</span>
      </div>
    </div>
  );
}

/** One line per tier: who is on, or that nobody is. */
function Summary({ people, records, now }) {
  const line = (tier) => {
    const on = people.filter((p) => p.tier === tier && stateOf(p, recordFor(records, p.id), now).state === 'on');
    if (!on.length) return { tone: 'coral', text: tier === 'ops' ? 'Nobody is covering' : 'Nobody on call' };
    if (tier === 'ops') return { tone: 'green', text: on.map((p) => p.name).join(' + ') };
    return { tone: 'green', text: on.map((p) => `${p.name} until ${fmtTimeIn(stateOf(p, recordFor(records, p.id), now).end, ET_ZONE)} ET`).join(' · ') };
  };
  return (
    <div className="shift-sum">
      {Object.values(TIERS).map((t) => {
        const s = line(t.id);
        return (
          <div key={t.id} className={`shift-sum__row shift-sum__row--${s.tone}`}>
            <span className={`shift-led shift-led--${s.tone}`} aria-hidden="true" />
            <span className="shift-sum__tier">{t.label}</span>
            <strong className="shift-sum__who">{s.text}</strong>
          </div>
        );
      })}
    </div>
  );
}

function WindowForm({ person, me, onDone }) {
  const [zone, setZone] = useState(ET_ZONE);
  const [w, setW] = useState(() => defaultWindow(ET_ZONE));
  const [note, setNote] = useState('');
  const switchZone = (tz) => { setZone(tz); setW((cur) => ({ ...cur, zone: tz })); };
  const quick = (hours) => { const d = defaultWindow(zone); const end = new Date(Date.now() + hours * 36e5); setW({ ...d, until: fmtHM(end, zone) }); };
  const submit = (e) => {
    e.preventDefault();
    if (!w.from || !w.until) return;
    setWindow(person.id, { from: w.from, until: w.until, zone, note }, me ?? person.id);
    onDone?.();
  };
  return (
    <form className="shift-form" onSubmit={submit}>
      <div className="shift-form__row">
        <label className="shift-form__field">
          <span className="eyebrow">From</span>
          <input className="input" type="time" step="900" value={w.from} onChange={(e) => setW({ ...w, from: e.target.value })} required />
        </label>
        <label className="shift-form__field">
          <span className="eyebrow">Until</span>
          <input className="input" type="time" step="900" value={w.until} onChange={(e) => setW({ ...w, until: e.target.value })} required />
        </label>
        <div className="seg seg--white shift-form__zone" role="group" aria-label="Clock">
          {[ET_ZONE, PH_ZONE].map((tz) => (
            <button type="button" key={tz} className={`seg__btn ${zone === tz ? 'is-active' : ''}`} onClick={() => switchZone(tz)}>{zoneLabel(tz)}</button>
          ))}
        </div>
      </div>
      <div className="shift-form__quick">
        <span className="muted">Quick:</span>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => quick(1)}>Next hour</button>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => quick(3)}>Next 3 hours</button>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => quick(8)}>Next 8 hours</button>
      </div>
      <input className="input" placeholder="Note (optional): call, not text" value={note} onChange={(e) => setNote(e.target.value)} maxLength={80} />
      <div className="shift-form__actions">
        <button type="submit" className="btn btn--yellow"><Icon name="checkCircle" size={14} strokeWidth={2.2} /> Mark available</button>
        <button type="button" className="btn btn--ghost btn--sm" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}
const fmtHM = (date, tz) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' }).format(date);

function PersonCard({ person, rec, now, me }) {
  const mine = me === person.id;
  const s = stateOf(person, rec, now);
  const [editing, setEditing] = useState(false);
  const by = rec.by && rec.by !== person.id ? PERSON[rec.by]?.name : null;

  const sop = s.source === 'sop';
  const where = whereFor(person, now);
  const tz = where.zone;
  const shift = person.tier === 'ops' ? shiftFor(person, now) : null;
  const missing = shift?.state === 'on' && s.state !== 'on'; // the SOP shift has started and nobody clocked in

  let status;
  if (person.tier === 'ops') {
    status = s.state === 'on' ? <>Covering{s.since && <> · since {pair(s.since, tz)}</>}</> : missing ? 'Shift started, not clocked in' : 'Off';
  } else if (s.state === 'on') {
    status = <>On call until {pair(s.end, tz)}{sop && s.reason && <span className="muted"> · {s.reason}</span>}</>;
  } else if (s.state === 'soon') {
    status = <>On call from {pair(s.start, tz)} to {fmtTimeIn(s.end, ET_ZONE)} ET</>;
  } else if (s.start) {
    status = <>Off · next {fmtDateIn(s.start, ET_ZONE, { weekday: 'short' })} {fmtTimeIn(s.start, ET_ZONE)} ET{HANDOVER.blackouts.has(dateStrIn(now, ET_ZONE)) && person.id === 'yash' ? ' · flying' : ''}</>;
  } else {
    status = 'Not on call';
  }
  const plan = shift && (shift.state === 'off' && !shift.start
    ? null
    : shift.state === 'on' || dateStrIn(shift.start, ET_ZONE) === dateStrIn(now, ET_ZONE)
      ? <>Shift today {fmtTimeIn(shift.start, ET_ZONE)} to {fmtTimeIn(shift.end, ET_ZONE)} ET · {fmtTimeIn(shift.start, PH_ZONE)} to {fmtTimeIn(shift.end, PH_ZONE)} PH</>
      : <>Off today · next shift {fmtDateIn(shift.start, ET_ZONE, { weekday: 'short' })} {fmtTimeIn(shift.start, ET_ZONE)} ET</>);

  return (
    <li className={`shift-person shift-person--${s.state} ${mine ? 'is-me' : ''}`}>
      <div className="shift-person__row">
        <span className={`avatar avatar--${person.tone}`}>{person.initials}</span>
        <div className="shift-person__text">
          <div className="shift-person__name">
            {person.name}{mine && <span className="shift-person__you">you</span>}
            <span className="shift-person__where" title={`${person.name} is in ${where.place}: ${zoneName(tz)}`}>
              <Icon name="globe" size={11} /> {where.place} · <span className="tabular">{fmtTimeIn(now, tz)}</span> {zoneLabel(tz)}
            </span>
          </div>
          <div className={`shift-person__status ${s.state === 'off' ? 'muted' : ''}`}>
            <span className={`shift-led shift-led--${s.state === 'on' ? 'green' : s.state === 'soon' || missing ? 'yellow' : 'off'}`} aria-hidden="true" />
            {status}
          </div>
          {plan && <div className="shift-person__plan muted">{plan} · {HANDOVER.title}</div>}
          {person.tier === 'escalation' && sop && s.state !== 'off' && <div className="shift-person__plan muted">Per the {HANDOVER.title}. Set hours to override.</div>}
          {rec.note && s.state !== 'off' && <div className="shift-person__note muted">“{rec.note}”</div>}
          {by && rec.updatedAt && <div className="shift-person__by muted">Set by {by} · {fmtTimeIn(rec.updatedAt, ET_ZONE)} ET</div>}
        </div>
        <div className="shift-person__act">
          {person.tier === 'ops' ? (
            s.state === 'on'
              ? <button type="button" className={`btn ${mine ? '' : 'btn--light'} btn--sm`} onClick={() => clockOut(person.id, me ?? person.id)}><Icon name="logOutDoor" size={13} strokeWidth={2.2} /> {mine ? 'Clock out' : `Clock ${person.name} out`}</button>
              : <button type="button" className={`btn ${mine ? 'btn--yellow' : 'btn--light'} btn--sm`} onClick={() => clockIn(person.id, me ?? person.id)}><Icon name="logIn" size={13} strokeWidth={2.2} /> {mine ? 'Clock in' : `Clock ${person.name} in`}</button>
          ) : editing ? null : s.state === 'off' || sop ? (
            <button type="button" className={`btn ${mine && s.state === 'off' ? 'btn--yellow' : 'btn--light'} btn--sm`} onClick={() => setEditing(true)}><Icon name="clock" size={13} strokeWidth={2.2} /> {sop && s.state !== 'off' ? 'Override' : mine ? 'Set my hours' : `Set ${person.name}'s hours`}</button>
          ) : (
            <div className="shift-person__btns">
              <button type="button" className="btn btn--light btn--sm" onClick={() => setEditing(true)}><Icon name="edit" size={13} strokeWidth={2.2} /> Change</button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => clearWindow(person.id, me ?? person.id)}>Clear</button>
            </div>
          )}
        </div>
      </div>
      {editing && <WindowForm person={person} me={me} onDone={() => setEditing(false)} />}
    </li>
  );
}

function Shift() {
  const [params] = useSearchParams();
  const embed = params.get('embed') === '1';
  const { user } = useAuth();
  const now = useNow(1000);
  const records = useCoverage();
  const sync = useCoverageSync();
  const [meId, setMeId] = useLocalStorage(ME_KEY, null);
  const me = meId && PERSON[meId] ? meId : null;

  // Signed into the PMS as someone on the roster: that is who you are here, unless you already picked.
  useEffect(() => {
    if (!me && user?.username && PERSON[user.username]) setMeId(user.username);
  }, [me, user, setMeId]);

  useEffect(() => {
    const prev = document.title;
    document.title = 'Shift coverage · Nirvana Stays';
    return () => { document.title = prev; };
  }, []);

  const tiers = useMemo(() => Object.values(TIERS), []);

  return (
    <div className={`pms-theme shift-page ${embed ? 'shift-page--embed' : ''}`}>
      {!embed && (
        <header className="shift-page__top">
          <img className="shift-page__mark" src="/nirvanastays-mark.svg" alt="" />
          <span className="shift-page__brand"><strong>nirvana</strong><span className="muted">Shift coverage</span></span>
          <span className={`shift-page__sync muted ${sync.status === 'error' ? 'is-error' : ''}`} title={sync.note || (sync.mode === 'firebase' ? 'Live for everyone with the link' : 'This browser only')}>
            <span className={`shift-led ${sync.status === 'live' ? 'shift-led--green' : sync.status === 'error' ? 'shift-led--coral' : 'shift-led--yellow'}`} aria-hidden="true" />
            {sync.mode === 'firebase' ? (sync.status === 'live' ? 'Live' : sync.status === 'error' ? 'Offline' : 'Connecting') : 'Local only'}
          </span>
        </header>
      )}
      <main className="shift-page__main">
        <Clock now={now} />
        <Summary people={ROSTER} records={records} now={now} />

        <div className="shift-me">
          <span className="shift-me__ask">{me ? <>You are <strong>{PERSON[me].name}</strong></> : 'Who are you?'}</span>
          <div className="shift-me__picks">
            {ROSTER.map((p) => (
              <button type="button" key={p.id} className={`shift-me__pick ${me === p.id ? 'is-active' : ''}`} onClick={() => setMeId(me === p.id ? null : p.id)} aria-pressed={me === p.id}>
                <span className={`avatar avatar--sm avatar--${p.tone}`}>{p.initials}</span> {p.name}
              </button>
            ))}
          </div>
        </div>

        <div className="shift-tiers">
          {tiers.map((t) => (
            <section key={t.id} className="shift-tier">
              <header className="shift-tier__head">
                <div>
                  <span className="eyebrow">{t.sub}</span>
                  <h2 className="shift-tier__title">{t.label}</h2>
                </div>
                <span className="shift-tier__hint muted">{t.hint}</span>
              </header>
              <ul className="shift-tier__list">
                {byTier(t.id).map((p) => <PersonCard key={p.id} person={p} rec={recordFor(records, p.id)} now={now} me={me} />)}
              </ul>
            </section>
          ))}
        </div>
      </main>
      {!embed && (
        <footer className="shift-page__foot muted">
          Escalation hours follow the {HANDOVER.title} (Dec 27 to Jan 24): Yash 8:30 PM to 12:30 PM ET, Divya 12:30 PM to 8:30 PM ET, Divya all day on flight days (Dec 27 to 29, Jan 23 to 24). Kim 8 AM to 5 PM ET Sun to Fri, Sean 4 PM to midnight ET Wed to Mon.
          <br />Nirvana Stays · this link needs no sign-in · hours worked are on the Timesheet, not here.
        </footer>
      )}
    </div>
  );
}

export default Shift;
