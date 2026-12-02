import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import { useAuth } from '../../context/AuthContext';
import { memberFor } from '../../data/team';
import { PROPS } from '../../data/ops';
import { useGuestInbox, fetchThread, sendGuestMessage } from '../../services/guestInbox';
import { useNow } from '../../hooks/useNow';
import { fmtTimeIn, fmtDateIn, zoneOf, PH_ZONE } from '../../utils/zones';
import { ago } from '../../utils/format';
import './GuestInbox.css';

const PLATFORM = { airbnb: { label: 'Airbnb', tone: 'coral' }, vrbo: { label: 'Vrbo', tone: 'blue' }, booking: { label: 'Booking.com', tone: 'blue' }, direct: { label: 'Direct', tone: 'green' }, manual: { label: 'Direct', tone: 'green' } };
const PHASE = { 'in-stay': { label: 'In stay', tone: 'green' }, upcoming: { label: 'Upcoming', tone: 'yellow' }, past: { label: 'Checked out', tone: 'white' } };
const fmtDay = (s) => (s ? new Date(`${s}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '');
const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || 'G';
const waitLabel = (iso, now) => {
  const m = Math.max(0, Math.round((now - new Date(iso)) / 60000));
  return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 1440)}d`;
};

/* ---------- One row in the list ---------- */

function ConversationRow({ c, selected, onSelect, now }) {
  const p = PROPS[c.localId];
  const plat = PLATFORM[c.platform] ?? { label: c.platform ?? 'Direct', tone: 'white' };
  return (
    <button type="button" className={`gi-row ${selected ? 'is-selected' : ''} ${c.unanswered ? 'is-waiting' : ''}`} onClick={() => onSelect(c.id)}>
      <span className={`gi-row__avatar ${c.unanswered ? 'gi-row__avatar--waiting' : ''}`}>{initials(c.guest)}</span>
      <span className="gi-row__main">
        <span className="gi-row__top">
          <span className="gi-row__name">{c.guest}</span>
          <span className="gi-row__time">{c.last?.at ? `${ago(new Date(c.last.at))} ago` : ''}</span>
        </span>
        <span className="gi-row__meta">
          {p && <span className={`chip chip--${p.tone}`} style={{ padding: '0 0.4rem' }}>{p.short}</span>}
          <span className={`chip chip--${plat.tone}`} style={{ padding: '0 0.4rem' }}>{plat.label}</span>
          <span>{fmtDay(c.arrival)} – {fmtDay(c.departure)}</span>
          {c.phase === 'in-stay' && <span className="dot dot--green dot--live" />}
        </span>
        <span className="gi-row__snippet">{c.error ? <span className="muted">Could not load this thread</span> : c.last ? <>{c.last.from === 'host' ? <span className="muted">You: </span> : null}{c.last.body || (c.last.attachments?.length ? 'Sent a photo' : '')}</> : <span className="muted">No messages yet</span>}</span>
        {c.unanswered && <span className="gi-row__wait"><Icon name="clock" size={11} /> Waiting {waitLabel(c.waitingSince, now)}</span>}
      </span>
    </button>
  );
}

/* ---------- The thread ---------- */

function Message({ m, localId }) {
  const host = m.from === 'host';
  const tz = zoneOf(localId ?? 'a22');
  return (
    <div className={`gi-msg ${host ? 'gi-msg--host' : ''}`}>
      {!host && (m.avatar ? <img className="gi-msg__avatar" src={m.avatar} alt="" referrerPolicy="no-referrer" /> : <span className="gi-msg__avatar gi-msg__avatar--text">{initials(m.name)}</span>)}
      <div className="gi-msg__bubble">
        <div className="gi-msg__who">{host ? (m.automated ? 'Hospitable · automated' : m.source === 'api' ? `${m.name} · from the PMS` : m.name) : m.name}</div>
        {m.body && <div className="gi-msg__body">{m.body}</div>}
        {m.attachments?.length > 0 && (
          <div className="gi-msg__atts">{m.attachments.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Attachment" referrerPolicy="no-referrer" /></a>)}</div>
        )}
        <div className="gi-msg__time" title={new Date(m.at).toLocaleString([], { timeZone: PH_ZONE })}>{fmtDateIn(new Date(m.at), tz)} · {fmtTimeIn(new Date(m.at), tz)} local</div>
      </div>
    </div>
  );
}

function Thread({ c, me, onSent }) {
  const [messages, setMessages] = useState(c.messages ?? []);
  const [scheduled, setScheduled] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const scrollRef = useRef(null);
  const p = PROPS[c.localId];
  const plat = PLATFORM[c.platform] ?? { label: c.platform ?? 'Direct', tone: 'white' };
  const tz = zoneOf(c.localId ?? 'a22');

  useEffect(() => { setMessages(c.messages ?? []); setText(''); setError(''); }, [c.id, c.messages]);
  useEffect(() => {
    let alive = true;
    fetchThread(c.id).then((t) => { if (alive) { setMessages(t.messages); setScheduled(t.scheduled ?? []); } }).catch(() => {});
    return () => { alive = false; };
  }, [c.id]);
  const toBottom = () => requestAnimationFrame(() => { const el = scrollRef.current; if (el) el.scrollTop = el.scrollHeight; });
  useEffect(() => { toBottom(); }, [messages, scheduled, c.id]);

  const send = async () => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true); setError('');
    try {
      const r = await sendGuestMessage(c.id, body);
      setMessages(r.messages);
      setText('');
      setToast('Sent through Hospitable.');
      setTimeout(() => setToast(''), 3000);
      onSent?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="gi-thread">
      <div className="gi-thread__head">
        <div>
          <div className="gi-thread__name">{c.guest}<span className="muted" style={{ fontWeight: 400, fontSize: '0.78rem', marginLeft: 8 }}>{c.code}</span></div>
          <div className="gi-thread__facts">
            {p && <span className={`chip chip--${p.tone}`}>{p.name}</span>}
            <span className={`chip chip--${plat.tone}`}>{plat.label}</span>
            <span className={`chip chip--${PHASE[c.phase]?.tone ?? 'white'}`}>{PHASE[c.phase]?.label ?? c.phase}</span>
            <span className="muted">{fmtDay(c.arrival)} – {fmtDay(c.departure)} · {c.nights ?? '?'} nights · {c.guests ?? '?'} guests</span>
          </div>
        </div>
        <div className="hstack">
          <Link to="/pms/reservations" className="btn btn--light btn--sm"><Icon name="bed" size={13} /> Booking</Link>
          <Link to={`/pms/incidents?new=1`} className="btn btn--light btn--sm"><Icon name="alert" size={13} /> Log incident</Link>
        </div>
      </div>

      <div className="gi-thread__scroll" ref={scrollRef}>
        {messages.length === 0 && <div className="empty">No messages on this booking yet.</div>}
        {messages.map((m) => <Message key={m.id} m={m} localId={c.localId} />)}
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

      <div className="gi-compose">
        {error && <div className="gi-error">{error}</div>}
        {toast && <div className="chip chip--green gi-toast"><Icon name="check" size={11} strokeWidth={3} /> {toast}</div>}
        <textarea className="input gi-compose__box" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={`Reply to ${c.guest.split(' ')[0]}…`} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }} disabled={busy} />
        <div className="gi-compose__foot">
          <span className="muted" style={{ fontSize: '0.7rem' }}>Goes out through Hospitable as the host on {plat.label}. Ctrl+Enter sends. {me?.name ? `Signed off by ${me.name} in the PMS.` : ''}</span>
          <button type="button" className="btn btn--sm" onClick={send} disabled={!text.trim() || busy}><Icon name="send" size={13} /> {busy ? 'Sending…' : 'Send'}</button>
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
  const selected = inbox.conversations.find((c) => c.id === selectedId) ?? list[0] ?? null;
  const live = inbox.status === 'live';
  const counts = { all: inbox.conversations.length, waiting: inbox.unanswered, 'in-stay': inbox.conversations.filter((c) => c.phase === 'in-stay').length, upcoming: inbox.conversations.filter((c) => c.phase === 'upcoming').length, past: inbox.conversations.filter((c) => c.phase === 'past').length };

  return (
    <div className="page gi-page">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Guest inbox</h1>
          <p className="page-head__lede">Guest conversations from Hospitable for stays around today. Replies go back through Hospitable to Airbnb, Vrbo or the direct guest.</p>
        </div>
        <div className="page-head__tools">
          <span className={`chip ${live ? 'chip--green' : inbox.status === 'off' ? 'chip--white' : 'chip--yellow'}`}><span className={`dot ${live ? 'dot--green dot--live' : ''}`} style={{ marginRight: 4 }} />{live ? `Hospitable · ${inbox.fetchedAt?.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : inbox.status === 'off' ? 'Not connected' : inbox.status === 'loading' ? 'Loading threads…' : 'Not answering'}</span>
          <button type="button" className="btn btn--icon btn--light" aria-label="Refresh" onClick={() => inbox.reload()}><Icon name="refresh" size={15} /></button>
        </div>
      </div>

      {inbox.status === 'off' && <Panel tone="yellow"><strong>Hospitable is not connected.</strong> <span className="muted">{inbox.note}</span></Panel>}
      {inbox.status === 'error' && <Panel tone="coral"><strong>Could not load the inbox.</strong> <span className="muted">{inbox.note}</span></Panel>}

      <div className="gi">
        <aside className="gi-list">
          <div className="gi-list__tools">
            <div className="seg" style={{ flexWrap: 'wrap' }}>
              {[['all', 'All'], ['waiting', 'Needs reply'], ['in-stay', 'In stay'], ['upcoming', 'Upcoming'], ['past', 'Past']].map(([k, l]) => (
                <button type="button" key={k} className={`seg__btn ${filter === k ? 'is-active' : ''}`} onClick={() => setFilter(k)}>{l}{counts[k] ? <span className={`gi-count ${k === 'waiting' && counts[k] ? 'gi-count--coral' : ''}`}>{counts[k]}</span> : null}</button>
              ))}
            </div>
            <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Guest or booking code" />
          </div>
          <div className="gi-list__scroll">
            {inbox.status === 'loading' && <div className="empty">Loading every thread from Hospitable…</div>}
            {live && list.length === 0 && <div className="empty">{inbox.conversations.length === 0 ? 'No stays with messages around today.' : 'Nothing matches.'}</div>}
            {list.map((c) => <ConversationRow key={c.id} c={c} selected={selected?.id === c.id} onSelect={setSelectedId} now={now} />)}
          </div>
        </aside>
        <section className="gi-main">
          {selected ? <Thread c={selected} me={me} onSent={() => inbox.reload()} /> : <div className="empty gi-main__empty">{live ? 'Pick a guest on the left.' : 'Waiting for Hospitable.'}</div>}
        </section>
      </div>
    </div>
  );
}

export default GuestInbox;
