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
import { useNow } from '../../hooks/useNow';
import { fmtTimeIn, fmtDateIn, dateStrIn, zoneOf, PH_ZONE } from '../../utils/zones';
import { ago } from '../../utils/format';
import './GuestInbox.css';

const PLATFORM = { airbnb: { label: 'Airbnb', tone: 'coral' }, vrbo: { label: 'Vrbo', tone: 'blue' }, booking: { label: 'Booking.com', tone: 'blue' }, direct: { label: 'Direct', tone: 'green' }, manual: { label: 'Direct', tone: 'green' } };
const PHASE = { 'in-stay': { label: 'In the house', tone: 'green' }, upcoming: { label: 'Arriving', tone: 'yellow' }, past: { label: 'Checked out', tone: 'white' } };
const EMOJI = ['👋', '😊', '🙏', '👍', '❤️', '🎉', '☕', '🏔️'];
const QUICK = [
  'Thanks for the message! Checking on this now, back to you shortly.',
  'Glad to hear it! Enjoy your stay, and let us know if you need anything.',
  'So sorry about that, we are on it. I will update you as soon as I know more.',
  'Safe travels! Message us any time on the way.',
];
const fmtDay = (s) => (s ? new Date(`${s}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '');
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
        const waiting = c.unanswered ? unansweredIds(c.messages ?? []).size : 0;
        return (
          <button type="button" key={c.id} role="tab" aria-selected={c.id === selectedId} className={`gi-head ${c.id === selectedId ? 'is-selected' : ''} ${c.unanswered ? 'is-waiting' : ''}`} onClick={() => onSelect(c.id)} title={c.unanswered ? `${c.guest} · waiting ${waitLabel(c.waitingSince, now)}` : c.guest}>
            <span className="gi-head__ring">
              <Face c={c} size={48} />
              {waiting > 0 && <span className="gi-head__badge">{waiting}</span>}
              {c.phase === 'in-stay' && <span className="gi-head__live" title="In the house" />}
            </span>
            <span className="gi-head__name">{firstName(c.guest)}</span>
            <span className="gi-head__sub">{c.unanswered ? waitLabel(c.waitingSince, now) : PROPS[c.localId]?.short ?? ''}</span>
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
  return (
    <button type="button" className={`gi-row ${selected ? 'is-selected' : ''} ${c.unanswered ? 'is-waiting' : ''}`} onClick={() => onSelect(c.id)}>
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
          <span>{fmtDay(c.arrival)} – {fmtDay(c.departure)}</span>
        </span>
      </span>
      {c.unanswered && <span className="gi-row__dot" title={`Waiting ${waitLabel(c.waitingSince, now)}`} />}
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

function Thread({ c, me, now, onSent }) {
  const [messages, setMessages] = useState(c.messages ?? []);
  const [scheduled, setScheduled] = useState([]);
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
    setMessages(c.messages ?? []); setScheduled([]); setText(''); setError(''); setPending(0);
    atBottom.current = true;
    toBottom(false);
    let alive = true;
    fetchThread(c.id).then((t) => { if (alive) { merge(t.messages); setScheduled(t.scheduled ?? []); } }).catch(() => {});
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
    <div className="gi-thread">
      <div className="gi-thread__head">
        <Face c={c} size={40} />
        <div className="gi-thread__title">
          <div className="gi-thread__name">{c.guest} <span className="muted gi-thread__code">{c.code}</span></div>
          <div className="gi-thread__facts">
            {p && <span className={`chip chip--${p.tone}`}>{p.name}</span>}
            <span className={`chip chip--${plat.tone}`}>{plat.label}</span>
            <span className={`chip chip--${PHASE[c.phase]?.tone ?? 'white'}`}>{PHASE[c.phase]?.label ?? c.phase}</span>
            <span className="muted">{fmtDay(c.arrival)} – {fmtDay(c.departure)} · {c.nights ?? '?'} nights · {c.guests ?? '?'} guests</span>
          </div>
        </div>
        <div className="hstack gi-thread__tools">
          <Link to="/pms/reservations" className="btn btn--light btn--sm"><Icon name="bed" size={13} /> Booking</Link>
          <Link to="/pms/incidents?new=1" className="btn btn--light btn--sm"><Icon name="alert" size={13} /> Log incident</Link>
        </div>
      </div>

      <div className="gi-thread__scrollwrap">
        <div className="gi-thread__scroll" ref={scrollRef} onScroll={onScroll}>
          {messages.length === 0 && <div className="empty">No messages on this booking yet. Say hi 👋</div>}
          {rows.map((r) => {
            if (r.kind === 'day') return <div key={r.key} className="gi-day"><span>{r.label}</span></div>;
            if (r.kind === 'wait') return <div key={r.key} className="gi-wait"><Icon name="clock" size={11} /> Waiting for your reply · {waitLabel(c.waitingSince, now)}</div>;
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
        <div className="gi-quick">
          {QUICK.map((q) => <button type="button" key={q} className="gi-quick__chip" onClick={() => insert(q)} title={q}>{q.length > 38 ? `${q.slice(0, 38).trimEnd()}…` : q}</button>)}
        </div>
        <div className="gi-compose__row">
          <textarea ref={boxRef} className="input gi-compose__box" rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder={`Message ${firstName(c.guest)}…`} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} disabled={busy} />
          <button type="button" className="btn gi-send" onClick={send} disabled={!text.trim() || busy} aria-label="Send"><Icon name="send" size={15} /></button>
        </div>
        <div className="gi-compose__foot">
          <div className="gi-emoji">{EMOJI.map((e) => <button type="button" key={e} className="gi-emoji__btn" onClick={() => insert(e)} aria-label={`Add ${e}`}>{e}</button>)}</div>
          {error && <span className="gi-error">{error}</span>}
          {toast && <span className="chip chip--green gi-toast"><Icon name="check" size={11} strokeWidth={3} /> {toast}</span>}
          {!error && !toast && <span className="muted gi-compose__hint">Enter sends · Shift+Enter new line · goes to {firstName(c.guest)} on {plat.label} as the host{me?.name ? `, signed off by ${me.name}` : ''}</span>}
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
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [selectedId, setSelectedId] = useState(params.get('stay'));
  useEffect(() => { if (params.get('stay')) setParams({}, { replace: true }); }, [params, setParams]);

  const list = useMemo(() => inbox.conversations.filter((c) => {
    if (filter === 'waiting' && !c.unanswered) return false;
    if (filter !== 'all' && filter !== 'waiting' && c.phase !== filter) return false;
    if (q && !`${c.guest} ${c.code}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  }), [inbox.conversations, filter, q]);
  // Heads: who is waiting, then who is in the house, then who is arriving; checked-out guests stay in the list only.
  const heads = useMemo(() => inbox.conversations.filter((c) => c.unanswered || c.phase !== 'past').slice(0, 14), [inbox.conversations]);
  const selected = inbox.conversations.find((c) => c.id === selectedId) ?? list[0] ?? null;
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

      <ChatHeads list={heads} selectedId={selected?.id} onSelect={setSelectedId} now={now} />

      <div className="gi">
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
            {list.map((c) => <ConversationRow key={c.id} c={c} selected={selected?.id === c.id} onSelect={setSelectedId} now={now} />)}
          </div>
        </aside>
        <section className="gi-main">
          {selected ? <Thread c={selected} me={me} now={now} onSent={() => inbox.reload()} /> : <div className="empty gi-main__empty">{live ? 'Pick a guest to start chatting.' : 'Waiting for Hospitable.'}</div>}
        </section>
      </div>
    </div>
  );
}

export default GuestInbox;
