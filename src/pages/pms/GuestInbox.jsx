/**
 * Guest inbox: Kim's Hospitable conversations, shaped like a messenger.
 * Chat heads across the top (who is waiting, who is in the house), the list on
 * the left, the thread on the right as bubbles grouped by sender with day
 * dividers. A guest message that is still unanswered glows coral; a message
 * that lands while the thread is open pops in and, if Kim has scrolled up, a
 * "New from Tori" pill waits at the bottom instead of yanking the view down.
 * Replies go back through Hospitable to Airbnb, Vrbo or the direct guest.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import { useAuth } from '../../context/AuthContext';
import { memberFor } from '../../data/team';
import { PROPS } from '../../data/ops';
import { useGuestInbox, fetchThread, sendGuestMessage } from '../../services/guestInbox';
import { draftReply, summarizeThread } from '../../services/guestAssist';
import { useClaudeState } from '../../data/claudeStore';
import { useQuickReplies, addQuickReply, removeQuickReply, seedQuickReplies, fill, DEFAULTS as QUICK_DEFAULTS, PHASES as QUICK_PHASES } from '../../data/quickReplyStore';
import { TOPICS, conversationTopic, needsReply, isLate, LATE_HOURS } from '../../utils/guestTopics';
import { useNow } from '../../hooks/useNow';
import { usePhone } from '../../hooks/usePhone';
import { fmtTimeIn, fmtDateIn, dateStrIn, zoneOf, PH_ZONE } from '../../utils/zones';
import { ago } from '../../utils/format';
import './GuestInbox.css';

const PLATFORM = { airbnb: { label: 'Airbnb', tone: 'coral' }, vrbo: { label: 'Vrbo', tone: 'blue' }, booking: { label: 'Booking.com', tone: 'blue' }, direct: { label: 'Direct', tone: 'green' }, manual: { label: 'Direct', tone: 'green' } };
const PHASE = { 'in-stay': { label: 'In the house', tone: 'green' }, upcoming: { label: 'Arriving', tone: 'yellow' }, past: { label: 'Checked out', tone: 'white' } };
const EMOJI = ['👋', '😊', '🙏', '👍', '❤️', '🎉', '☕', '🏔️'];
const fmtDay = (s) => (s ? new Date(`${s}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '');
const fmtDayLong = (s) => (s ? new Date(`${s}T12:00:00`).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) : '');
/** Hospitable gives "16:00" on a property and "2027-02-12T16:00:00-05:00" on a stay; both become "16:00". */
const clockPart = (v) => { const m = /(?:^|T)(\d{2}):(\d{2})/.exec(v ?? ''); return m ? `${m[1]}:${m[2]}` : null; };
const fmtClock = (v) => { const hm = clockPart(v); if (!hm) return ''; const h = Number(hm.slice(0, 2)); return `${h % 12 || 12}:${hm.slice(3)} ${h < 12 ? 'AM' : 'PM'}`; };
/** The same moment on the PH clock. A full timestamp is exact; a bare "16:00" is read in the home's zone. */
const phClock = (dateStr, v, tz) => {
  if (!v) return '';
  if (/T.*[+-]\d{2}:?\d{2}$/.test(v) || /Z$/.test(v)) return `${fmtTimeIn(new Date(v), PH_ZONE)} PH`;
  const hm = clockPart(v);
  if (!dateStr || !hm) return '';
  const guess = new Date(`${dateStr}T${hm}:00Z`);
  const local = new Date(guess.toLocaleString('en-US', { timeZone: tz }));
  const at = new Date(guess.getTime() + (guess.getTime() - local.getTime()));
  return `${fmtTimeIn(at, PH_ZONE)} PH`;
};
function TopicChip({ id, small }) {
  const t = TOPICS[id];
  if (!t || id === 'question') return null;
  return <span className={`chip chip--${t.tone}`} style={small ? { fontSize: '0.58rem', height: 15, lineHeight: '15px', padding: '0 0.35rem' } : undefined}>{t.label}</span>;
}
const firstName = (name = '') => name.split(/\s+/)[0] || 'the guest';
const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || 'G';
const waitLabel = (iso, now) => {
  const m = Math.max(0, Math.round((now - new Date(iso)) / 60000));
  return m < 1 ? 'just now' : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 1440)}d`;
};
/** Guest messages after the last host reply: the ones still waiting for Kim. */
const unansweredIds = (messages) => {
  const out = new Set();
  for (let i = messages.length - 1; i >= 0 && messages[i].from === 'guest'; i -= 1) out.add(messages[i].id);
  return out;
};

function Face({ c, size = 44 }) {
  return c.avatar
    ? <img className="gi-face" src={c.avatar} alt="" referrerPolicy="no-referrer" style={{ width: size, height: size }} />
    : <span className="gi-face gi-face--text" style={{ width: size, height: size, fontSize: size * 0.34 }}>{initials(c.guest)}</span>;
}

/* ---------- Chat heads ---------- */

function ChatHeads({ list, selectedId, onSelect, now }) {
  if (list.length === 0) return null;
  return (
    <div className="gi-heads" role="tablist" aria-label="Guests">
      {list.map((c) => {
        const needs = needsReply(c);
        const waiting = needs ? unansweredIds(c.messages ?? []).size : 0;
        return (
          <button type="button" key={c.id} role="tab" aria-selected={c.id === selectedId} className={`gi-head ${c.id === selectedId ? 'is-selected' : ''} ${needs ? 'is-waiting' : ''}`} onClick={() => onSelect(c.id)} title={needs ? `${c.guest} · waiting ${waitLabel(c.waitingSince, now)}` : c.guest}>
            <span className="gi-head__ring">
              <Face c={c} size={48} />
              {waiting > 0 && <span className="gi-head__badge">{waiting}</span>}
              {c.phase === 'in-stay' && <span className="gi-head__live" title="In the house" />}
            </span>
            <span className="gi-head__name">{firstName(c.guest)}</span>
            <span className="gi-head__sub">{needs ? waitLabel(c.waitingSince, now) : PROPS[c.localId]?.short ?? ''}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------- One row in the list ---------- */

function ConversationRow({ c, selected, onSelect, now }) {
  const p = PROPS[c.localId];
  const plat = PLATFORM[c.platform] ?? { label: c.platform ?? 'Direct', tone: 'white' };
  const topic = conversationTopic(c);
  const needs = needsReply(c);
  return (
    <button type="button" className={`gi-row ${selected ? 'is-selected' : ''} ${needs ? 'is-waiting' : ''} ${isLate(c, now) ? 'is-late' : ''}`} onClick={() => onSelect(c.id)}>
      <span className="gi-row__face"><Face c={c} size={40} />{c.phase === 'in-stay' && <span className="gi-head__live" />}</span>
      <span className="gi-row__main">
        <span className="gi-row__top">
          <span className="gi-row__name">{c.guest}</span>
          <span className="gi-row__time">{c.last?.at ? ago(new Date(c.last.at)) : ''}</span>
        </span>
        <span className="gi-row__snippet">{c.error ? <span className="muted">Could not load this thread</span> : c.last ? <>{c.last.from === 'host' ? <span className="muted">You: </span> : null}{c.last.body || (c.last.attachments?.length ? '📷 Photo' : '')}</> : <span className="muted">No messages yet</span>}</span>
        <span className="gi-row__meta">
          {p && <span className={`chip chip--${p.tone}`}>{p.short}</span>}
          <span className={`chip chip--${plat.tone}`}>{plat.label}</span>
          {c.unanswered && <TopicChip id={topic} small />}
          <span>{fmtDay(c.arrival)} – {fmtDay(c.departure)}</span>
        </span>
      </span>
      {needs && <span className="gi-row__dot" title={`Waiting ${waitLabel(c.waitingSince, now)}`} />}
    </button>
  );
}

/* ---------- The thread ---------- */

function dayLabel(date, tz, now) {
  const d = dateStrIn(date, tz);
  if (d === dateStrIn(now, tz)) return 'Today';
  if (d === dateStrIn(new Date(now.getTime() - 86400000), tz)) return 'Yesterday';
  return fmtDateIn(date, tz, { weekday: 'long', month: 'short', day: 'numeric' });
}

function Message({ m, c, first, last, waiting, fresh }) {
  const host = m.from === 'host';
  const tz = zoneOf(c.localId ?? 'a22');
  const at = new Date(m.at);
  return (
    <div className={`gi-msg ${host ? 'gi-msg--host' : ''} ${first ? 'is-first' : ''} ${last ? 'is-last' : ''} ${waiting ? 'is-waiting' : ''} ${fresh ? 'is-fresh' : ''}`}>
      {!host && <span className="gi-msg__side">{last ? <Face c={{ ...c, avatar: m.avatar ?? c.avatar }} size={28} /> : null}</span>}
      <div className="gi-msg__bubble" title={`${fmtDateIn(at, tz)} · ${fmtTimeIn(at, tz)} local · ${fmtTimeIn(at, PH_ZONE)} PH`}>
        {first && host && <div className="gi-msg__who">{m.automated ? 'Hospitable · automated' : m.source === 'api' ? `${m.name} · from the PMS` : m.name}</div>}
        {m.body && <div className="gi-msg__body">{m.body}</div>}
        {m.attachments?.length > 0 && (
          <div className="gi-msg__atts">{m.attachments.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Attachment" referrerPolicy="no-referrer" /></a>)}</div>
        )}
        {last && <div className="gi-msg__time">{fmtTimeIn(at, tz)} local{host && m.source === 'api' ? ' · sent from the PMS' : ''}</div>}
      </div>
    </div>
  );
}

/* ---------- The stay, on one card: what you reach for while replying ---------- */

function StayCard({ c, r, tz }) {
  const plat = PLATFORM[c.platform] ?? { label: c.platform ?? 'Direct', tone: 'white' };
  const checkin = r?.checkIn ?? c.checkIn;
  const checkout = r?.checkOut ?? c.checkOut;
  const people = r ? [r.adults != null ? `${r.adults} adult${r.adults === 1 ? '' : 's'}` : null, r.children ? `${r.children} child${r.children === 1 ? '' : 'ren'}` : null].filter(Boolean).join(', ') : null;
  const facts = [
    ['Arrives', `${fmtDayLong(c.arrival)}${checkin ? ` · ${fmtClock(checkin)} local` : ''}`, checkin ? phClock(c.arrival, checkin, tz) : ''],
    ['Leaves', `${fmtDayLong(c.departure)}${checkout ? ` · ${fmtClock(checkout)} local` : ''}`, checkout ? phClock(c.departure, checkout, tz) : ''],
    ['Guests', `${c.guests ?? r?.guests ?? '?'}${people ? ` (${people})` : ''}`, ''],
    ['Pets', r ? (r.pets ? `${r.pets} dog${r.pets === 1 ? '' : 's'} on the booking` : 'None on the booking') : '', ''],
    ['Booked on', `${plat.label} · ${c.code}${r?.status && r.status !== 'accepted' ? ` · ${r.status}` : ''}`, ''],
    ['History', r ? (r.otherStays > 0 ? `Stayed with us before (${r.otherStays} other stay${r.otherStays === 1 ? '' : 's'} on file)` : 'First stay on file') : '', ''],
  ].filter(([, v]) => v);
  return (
    <dl className="gi-stay">
      {facts.map(([k, v, ph]) => (
        <div key={k} className="gi-stay__row"><dt>{k}</dt><dd>{v}{ph ? <span className="muted"> · {ph}</span> : null}</dd></div>
      ))}
    </dl>
  );
}

/* ---------- Quick replies: a shared library by stay phase, editable in place ---------- */

function QuickReplies({ phase, ctx, onPick, me }) {
  const stored = useQuickReplies();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const list = (stored.length ? stored : QUICK_DEFAULTS.map((d, i) => ({ ...d, id: `d${i}` }))).filter((q) => q.phase === (QUICK_PHASES[phase] ? phase : 'in-stay'));
  const startEdit = () => { if (!stored.length) seedQuickReplies(me?.id ?? null); setEditing(true); };
  const add = () => { if (text.trim()) { addQuickReply({ phase: QUICK_PHASES[phase] ? phase : 'in-stay', text, by: me?.id ?? null }); setText(''); } };
  return (
    <div className="gi-quick">
      {list.map((q) => (
        <span key={q.id} className="gi-quick__item">
          <button type="button" className="gi-quick__chip" onClick={() => onPick(fill(q.text, ctx))} title={fill(q.text, ctx)}>{(() => { const f = fill(q.text, ctx); return f.length > 44 ? `${f.slice(0, 44).trimEnd()}…` : f; })()}</button>
          {editing && stored.length > 0 && <button type="button" className="gi-quick__x" aria-label="Remove" onClick={() => removeQuickReply(q.id)}><Icon name="x" size={10} strokeWidth={3} /></button>}
        </span>
      ))}
      {editing ? (
        <span className="gi-quick__item">
          <input className="input gi-quick__new" value={text} onChange={(e) => setText(e.target.value)} placeholder={`New line for "${QUICK_PHASES[phase] ?? 'In the house'}" · {first} {arrival} {checkin}…`} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
          <button type="button" className="btn btn--sm" onClick={add} disabled={!text.trim()}>Add</button>
          <button type="button" className="btn btn--light btn--sm" onClick={() => setEditing(false)}>Done</button>
        </span>
      ) : (
        <button type="button" className="gi-quick__chip gi-quick__chip--ghost" onClick={startEdit} title="Add or remove quick replies"><Icon name="edit" size={10} /> Edit</button>
      )}
    </div>
  );
}

function Thread({ c, me, now, onSent, phone = false, onBack = null }) {
  const [messages, setMessages] = useState(c.messages ?? []);
  const [scheduled, setScheduled] = useState([]);
  const [reservation, setReservation] = useState(null);
  const [showStay, setShowStay] = useState(!phone);
  const [drafting, setDrafting] = useState(false);
  const [draftNote, setDraftNote] = useState(null); // { sop, escalate } after a draft
  const [summary, setSummary] = useState(null); // { asked, promised, open } | { busy } | { error }
  const claude = useClaudeState();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [pending, setPending] = useState(0); // guest messages that arrived while scrolled up
  const [fresh, setFresh] = useState(() => new Set());
  const scrollRef = useRef(null);
  const boxRef = useRef(null);
  const atBottom = useRef(true);
  const p = PROPS[c.localId];
  const plat = PLATFORM[c.platform] ?? { label: c.platform ?? 'Direct', tone: 'white' };
  const tz = zoneOf(c.localId ?? 'a22');

  const toBottom = useCallback((smooth = false) => requestAnimationFrame(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    atBottom.current = true;
    setPending(0);
  }), []);

  // Fold new messages in without touching what is already there, so the scroll position holds.
  const merge = useCallback((incoming, { own = false } = {}) => {
    setMessages((prev) => {
      const have = new Set(prev.map((m) => m.id));
      const added = incoming.filter((m) => !have.has(m.id));
      if (added.length === 0 && incoming.length === prev.length) return prev;
      const guestNew = added.filter((m) => m.from === 'guest');
      if (guestNew.length) {
        setFresh((s) => { const n = new Set(s); guestNew.forEach((m) => n.add(m.id)); return n; });
        setTimeout(() => setFresh((s) => { const n = new Set(s); guestNew.forEach((m) => n.delete(m.id)); return n; }), 4000);
      }
      if (own || atBottom.current) toBottom(prev.length > 0);
      else if (guestNew.length) setPending((n) => n + guestNew.length);
      return incoming;
    });
  }, [toBottom]);

  // A new conversation: start at the bottom.
  useEffect(() => {
    setMessages(c.messages ?? []); setScheduled([]); setReservation(null); setText(''); setError(''); setPending(0); setDraftNote(null); setSummary(null);
    atBottom.current = true;
    toBottom(false);
    let alive = true;
    fetchThread(c.id).then((t) => { if (alive) { merge(t.messages); setScheduled(t.scheduled ?? []); setReservation(t.reservation ?? null); } }).catch(() => {});
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id]);
  // The minute poll refreshed the list: merge, do not reset.
  useEffect(() => { if (c.messages?.length) merge(c.messages); }, [c.messages, merge]);
  useEffect(() => { if (scheduled.length && atBottom.current) toBottom(false); }, [scheduled, toBottom]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (atBottom.current) setPending(0);
  };

  const send = async () => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true); setError('');
    try {
      const r = await sendGuestMessage(c.id, body);
      merge(r.messages, { own: true });
      setText('');
      setToast('Sent through Hospitable');
      setTimeout(() => setToast(''), 2500);
      onSent?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const insert = (s) => {
    setText((t) => (t && !t.endsWith(' ') && !t.endsWith('\n') ? `${t} ${s}` : `${t}${s}`));
    boxRef.current?.focus();
  };
  const stayFacts = () => ({
    guest: c.guest, first: firstName(c.guest), home: p?.name ?? c.localId, homeId: c.localId, platform: plat.label, phase: c.phase, code: c.code,
    arrival: c.arrival, departure: c.departure, checkIn: reservation?.checkIn ?? c.checkIn ?? null, checkOut: reservation?.checkOut ?? c.checkOut ?? null,
    nights: c.nights, guests: c.guests, adults: reservation?.adults ?? null, children: reservation?.children ?? null, pets: reservation?.pets ?? null, otherStays: reservation?.otherStays ?? null,
    status: reservation?.status ?? c.status ?? null,
  });
  const recent = () => messages.slice(-10).map((m) => ({ from: m.from, name: m.name, at: m.at, text: (m.body || (m.attachments?.length ? '[photo]' : '')).slice(0, 1200) }));
  // Claude drafts a reply from the SOP. It only fills the box: Send is still yours.
  const draft = async () => {
    setDrafting(true); setError(''); setDraftNote(null);
    try {
      const r = await draftReply({ stay: stayFacts(), messages: recent(), topic: conversationTopic(c), signedBy: me?.name ?? null });
      if (r?.draft) setText(r.draft);
      setDraftNote({ sop: r?.sop ?? null, escalate: r?.escalate ?? null });
      boxRef.current?.focus();
    } catch (err) {
      setError(err.message);
    } finally {
      setDrafting(false);
    }
  };
  const summarize = async () => {
    setSummary({ busy: true });
    try {
      setSummary(await summarizeThread({ stay: stayFacts(), messages: messages.slice(-40).map((m) => ({ from: m.from, name: m.name, at: m.at, text: (m.body || '[photo]').slice(0, 800) })) }));
    } catch (err) {
      setSummary({ error: err.message });
    }
  };
  const copySummary = async () => {
    if (!summary?.asked) return;
    try { await navigator.clipboard.writeText(`${c.guest} (${c.code}, ${p?.name ?? ''})\nAsked: ${summary.asked}\nPromised: ${summary.promised}\nOpen: ${summary.open}`); setToast('Summary copied'); setTimeout(() => setToast(''), 2000); } catch { /* clipboard not allowed */ }
  };
  const topic = conversationTopic(c);
  const quickCtx = { first: firstName(c.guest), home: p?.name, arrival: fmtDayLong(c.arrival), departure: fmtDayLong(c.departure), checkin: fmtClock(reservation?.checkIn ?? c.checkIn), checkout: fmtClock(reservation?.checkOut ?? c.checkOut) };

  const waiting = useMemo(() => (c.unanswered ? unansweredIds(messages) : new Set()), [c.unanswered, messages]);
  const rows = useMemo(() => {
    const out = [];
    let prev = null;
    messages.forEach((m, i) => {
      const next = messages[i + 1];
      const at = new Date(m.at);
      if (!prev || dateStrIn(new Date(prev.at), tz) !== dateStrIn(at, tz)) out.push({ kind: 'day', key: `d-${m.id}`, label: dayLabel(at, tz, now) });
      const sameAsPrev = prev && prev.from === m.from && prev.name === m.name && at - new Date(prev.at) < 5 * 60000 && dateStrIn(new Date(prev.at), tz) === dateStrIn(at, tz);
      const sameAsNext = next && next.from === m.from && next.name === m.name && new Date(next.at) - at < 5 * 60000;
      if (waiting.has(m.id) && !(prev && waiting.has(prev.id))) out.push({ kind: 'wait', key: `w-${m.id}` });
      out.push({ kind: 'msg', key: m.id, m, first: !sameAsPrev, last: !sameAsNext });
      prev = m;
    });
    return out;
  }, [messages, tz, now, waiting]);

  return (
    <div className={`gi-thread ${phone ? 'gi-thread--phone' : ''}`}>
      <div className="gi-thread__head">
        {onBack && <button type="button" className="btn btn--icon btn--light btn--sm gi-back" aria-label="Back to the list" onClick={onBack}><Icon name="chevronLeft" size={16} strokeWidth={2.6} /></button>}
        <Face c={c} size={phone ? 34 : 40} />
        <div className="gi-thread__title">
          <div className="gi-thread__name">{c.guest} <span className="muted gi-thread__code">{c.code}</span></div>
          <div className="gi-thread__facts">
            {p && <span className={`chip chip--${p.tone}`}>{p.name}</span>}
            <span className={`chip chip--${plat.tone}`}>{plat.label}</span>
            <span className={`chip chip--${PHASE[c.phase]?.tone ?? 'white'}`}>{PHASE[c.phase]?.label ?? c.phase}</span>
            {c.unanswered && <TopicChip id={topic} />}
            <span className="muted">{fmtDay(c.arrival)} – {fmtDay(c.departure)} · {c.nights ?? '?'} nights · {c.guests ?? '?'} guests</span>
          </div>
        </div>
        <div className="hstack gi-thread__tools">
          <button type="button" className={`btn btn--sm ${showStay ? '' : 'btn--light'}`} onClick={() => setShowStay((v) => !v)} title="The stay: dates, clocks, guests, pets"><Icon name="bed" size={13} />{phone ? '' : ' Stay'}</button>
          <button type="button" className="btn btn--light btn--sm" onClick={summarize} disabled={summary?.busy || claude.state === 'off' || messages.length === 0} title={claude.state === 'off' ? 'Claude is offline' : 'Three lines for a handover: asked, promised, open'}><Icon name="sparkle" size={13} />{phone ? '' : summary?.busy ? ' Summing up…' : ' Summary'}</button>
          {!phone && <Link to="/pms/incidents?new=1" className="btn btn--light btn--sm"><Icon name="alert" size={13} /> Log incident</Link>}
        </div>
      </div>
      {showStay && <StayCard c={c} r={reservation} tz={tz} />}
      {summary && !summary.busy && (
        <div className="gi-summary">
          {summary.error ? <span className="gi-error">{summary.error}</span> : (
            <>
              <div><strong>Asked</strong> {summary.asked}</div>
              <div><strong>Promised</strong> {summary.promised}</div>
              <div><strong>Open</strong> {summary.open}</div>
              <div className="hstack" style={{ gap: '0.3rem' }}><button type="button" className="btn btn--light btn--sm" onClick={copySummary}><Icon name="copy" size={11} /> Copy</button><button type="button" className="btn btn--ghost btn--sm" onClick={() => setSummary(null)}>Close</button></div>
            </>
          )}
        </div>
      )}

      <div className="gi-thread__scrollwrap">
        <div className="gi-thread__scroll" ref={scrollRef} onScroll={onScroll}>
          {messages.length === 0 && <div className="empty">No messages on this booking yet. Say hi 👋</div>}
          {rows.map((r) => {
            if (r.kind === 'day') return <div key={r.key} className="gi-day"><span>{r.label}</span></div>;
            if (r.kind === 'wait') return <div key={r.key} className={`gi-wait ${topic === 'thanks' ? 'gi-wait--soft' : ''} ${isLate(c, now) ? 'gi-wait--late' : ''}`}><Icon name="clock" size={11} /> {topic === 'thanks' ? `A thank-you · reply optional · ${waitLabel(c.waitingSince, now)}` : isLate(c, now) ? `Waiting ${waitLabel(c.waitingSince, now)} · past ${LATE_HOURS} hours` : `Waiting for your reply · ${waitLabel(c.waitingSince, now)}`}</div>;
            return <Message key={r.key} m={r.m} c={c} first={r.first} last={r.last} waiting={waiting.has(r.m.id)} fresh={fresh.has(r.m.id)} />;
          })}
          {scheduled.length > 0 && (
            <div className="gi-sched">
              <div className="eyebrow" style={{ marginBottom: '0.3rem' }}>Hospitable will send</div>
              {scheduled.map((s) => (
                <div key={s.id} className="gi-sched__row">
                  <Icon name="clock" size={12} />
                  <span><strong>{s.title}</strong>{s.at ? <span className="muted"> · {fmtDateIn(new Date(s.at), tz)} {fmtTimeIn(new Date(s.at), tz)} local</span> : null}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        {pending > 0 && (
          <button type="button" className="gi-newpill" onClick={() => toBottom(true)}>
            <Icon name="chevronDown" size={12} strokeWidth={2.6} /> {pending === 1 ? `New from ${firstName(c.guest)}` : `${pending} new from ${firstName(c.guest)}`}
          </button>
        )}
      </div>

      <div className="gi-compose">
        <QuickReplies phase={c.phase} ctx={quickCtx} onPick={insert} me={me} />
        {drafting && (
          <div className="gi-draftnote"><Icon name="sparkle" size={12} /> <span>Claude is reading the thread and the SOP on the laptop. Usually under a minute; the draft lands here by itself.</span></div>
        )}
        {draftNote && !drafting && (
          <div className={`gi-draftnote ${draftNote.escalate ? 'gi-draftnote--warn' : ''}`}>
            {draftNote.escalate
              ? <><Icon name="alert" size={12} /> <span><strong>Ask Yash first.</strong> {draftNote.escalate}</span></>
              : draftNote.sop
                ? <><Icon name="book" size={12} /> <span>From the SOP: <Link to={`/pms/ask?doc=${encodeURIComponent(draftNote.sop.docId)}&section=${encodeURIComponent(draftNote.sop.sectionId ?? '')}`}>{draftNote.sop.title} · {draftNote.sop.section}</Link>. Read it before you send.</span></>
                : <><Icon name="sparkle" size={12} /> <span>Drafted by Claude; the SOPs do not cover this one, so check the facts before you send.</span></>}
          </div>
        )}
        <div className="gi-compose__row">
          <button type="button" className="btn btn--light gi-draft" onClick={claude.state === 'off' ? () => setError('Claude is offline: the bridge on Sean\u2019s laptop is not running.') : !c.unanswered ? () => setError(`Nothing from ${firstName(c.guest)} is waiting for a reply, so there is nothing to draft.`) : draft} disabled={drafting || busy} title={claude.state === 'off' ? 'Claude is offline' : !c.unanswered ? 'Nothing waiting for a reply' : 'Claude drafts a reply from the SOP. You read it, change it, and press Send.'}>
            <Icon name="sparkle" size={13} /> {drafting ? 'Drafting…' : 'Draft'}
          </button>
          <textarea ref={boxRef} className="input gi-compose__box" rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder={`Message ${firstName(c.guest)}…`} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} disabled={busy} />
          <button type="button" className="btn gi-send" onClick={send} disabled={!text.trim() || busy} aria-label="Send"><Icon name="send" size={15} /></button>
        </div>
        <div className="gi-compose__foot">
          <div className="gi-emoji">{EMOJI.map((e) => <button type="button" key={e} className="gi-emoji__btn" onClick={() => insert(e)} aria-label={`Add ${e}`}>{e}</button>)}</div>
          {error && <span className="gi-error">{error}</span>}
          {toast && <span className="chip chip--green gi-toast"><Icon name="check" size={11} strokeWidth={3} /> {toast}</span>}
          {!error && !toast && <span className="muted gi-compose__hint">Nothing goes out until you press Send · Enter sends · Shift+Enter new line · to {firstName(c.guest)} on {plat.label}{me?.name ? `, signed off by ${me.name}` : ''}</span>}
        </div>
      </div>
    </div>
  );
}

/* ---------- Page ---------- */

function GuestInbox() {
  const { user } = useAuth();
  const me = memberFor(user);
  const inbox = useGuestInbox(true);
  const now = useNow(30000);
  const phone = usePhone();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [selectedId, setSelectedId] = useState(params.get('stay'));
  const [open, setOpen] = useState(Boolean(params.get('stay'))); // phone: the thread is open over the list
  const pick = (id) => { setSelectedId(id); setOpen(true); };
  useEffect(() => { if (params.get('stay')) setParams({}, { replace: true }); }, [params, setParams]);

  const list = useMemo(() => inbox.conversations.filter((c) => {
    if (filter === 'waiting' && !needsReply(c)) return false;
    if (filter !== 'all' && filter !== 'waiting' && c.phase !== filter) return false;
    if (q && !`${c.guest} ${c.code}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  }), [inbox.conversations, filter, q]);
  // Heads: who is waiting, then who is in the house, then who is arriving; checked-out guests stay in the list only.
  const heads = useMemo(() => inbox.conversations.filter((c) => needsReply(c) || c.phase !== 'past').slice(0, 14), [inbox.conversations]);
  const selected = inbox.conversations.find((c) => c.id === selectedId) ?? (phone ? null : list[0] ?? null);
  const threadOpen = phone ? open && selected : Boolean(selected);
  const live = inbox.status === 'live';
  const counts = { all: inbox.conversations.length, waiting: inbox.unanswered, 'in-stay': inbox.conversations.filter((c) => c.phase === 'in-stay').length, upcoming: inbox.conversations.filter((c) => c.phase === 'upcoming').length, past: inbox.conversations.filter((c) => c.phase === 'past').length };

  return (
    <div className="page gi-page">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Guest inbox</h1>
          <p className="page-head__lede">{inbox.unanswered ? `${inbox.unanswered} guest${inbox.unanswered === 1 ? ' is' : 's are'} waiting for you.` : live ? 'Everyone has been answered. Nice.' : 'Your guests from Hospitable, as a chat.'} Replies go back through Hospitable to Airbnb, Vrbo or the direct guest.</p>
        </div>
        <div className="page-head__tools">
          <span className={`chip ${live ? 'chip--green' : inbox.status === 'off' ? 'chip--white' : 'chip--yellow'}`}><span className={`dot ${live ? 'dot--green dot--live' : ''}`} style={{ marginRight: 4 }} />{live ? `Hospitable · ${inbox.fetchedAt?.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : inbox.status === 'off' ? 'Not connected' : inbox.status === 'loading' ? 'Loading threads…' : 'Not answering'}</span>
          <button type="button" className="btn btn--icon btn--light" aria-label="Refresh" onClick={() => inbox.reload()}><Icon name="refresh" size={15} /></button>
        </div>
      </div>

      {inbox.status === 'off' && <Panel tone="yellow"><strong>Hospitable is not connected.</strong> <span className="muted">{inbox.note}</span></Panel>}
      {inbox.status === 'error' && <Panel tone="coral"><strong>Could not load the inbox.</strong> <span className="muted">{inbox.note}</span></Panel>}

      <ChatHeads list={heads} selectedId={selected?.id} onSelect={pick} now={now} />

      <div className={`gi ${phone && threadOpen ? 'gi--thread-open' : ''}`}>
        <aside className="gi-list">
          <div className="gi-list__tools">
            <div className="seg" style={{ flexWrap: 'wrap' }}>
              {[['all', 'All'], ['waiting', 'Needs reply'], ['in-stay', 'In stay'], ['upcoming', 'Arriving'], ['past', 'Past']].map(([k, l]) => (
                <button type="button" key={k} className={`seg__btn ${filter === k ? 'is-active' : ''}`} onClick={() => setFilter(k)}>{l}{counts[k] ? <span className={`gi-count ${k === 'waiting' && counts[k] ? 'gi-count--coral' : ''}`}>{counts[k]}</span> : null}</button>
              ))}
            </div>
            <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a guest or booking code" />
          </div>
          <div className="gi-list__scroll">
            {inbox.status === 'loading' && <div className="empty">Loading every thread from Hospitable…</div>}
            {live && list.length === 0 && <div className="empty">{inbox.conversations.length === 0 ? 'No stays with messages around today.' : 'Nothing matches.'}</div>}
            {list.map((c) => <ConversationRow key={c.id} c={c} selected={selected?.id === c.id} onSelect={pick} now={now} />)}
          </div>
        </aside>
        {(!phone || threadOpen) && (
          <section className="gi-main">
            {selected ? <Thread c={selected} me={me} now={now} onSent={() => inbox.reload()} phone={phone} onBack={phone ? () => setOpen(false) : null} /> : <div className="empty gi-main__empty">{live ? 'Pick a guest to start chatting.' : 'Waiting for Hospitable.'}</div>}
          </section>
        )}
      </div>
    </div>
  );
}

export default GuestInbox;
