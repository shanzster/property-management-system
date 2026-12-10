import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import { useAuth } from '../../context/AuthContext';
import { memberFor, MEMBER } from '../../data/team';
import {
  CHANNELS, CHANNEL, canPost, useChannelMessages, useChatSync, sendMessage, deleteMessage, mentions, mentionedMember,
  markRead, useUnread, useTeamPresence, onlineCount, setMyChannel, setTyping, setMyStatus, useMyStatus, STATUS_OPTIONS,
  PRESENCE_LABEL, postSystem,
} from '../../data/chatStore';
import { summarizeChannel, digestStatus } from '../../services/chat';
import { PLATFORM } from '../../data/social';
import { fmtTime12, isToday, isSameDay, addDays } from '../../utils/dates';
import './TeamChat.css';

const GROUP_MS = 5 * 60000;

function dayLabel(d) {
  if (isToday(d)) return 'Today';
  if (isSameDay(d, addDays(new Date(), -1))) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
}

/** Message text with links and @mentions picked out. */
function Rich({ text, me }) {
  const parts = text.split(/(https?:\/\/[^\s<]+|@[a-zA-Z]+)/g);
  return parts.map((part, i) => {
    if (/^https?:\/\//.test(part)) {
      return <a key={i} href={part} target="_blank" rel="noreferrer" className="chat-link">{part.replace(/^https?:\/\//, '').replace(/\/$/, '')}</a>;
    }
    if (/^@/.test(part)) {
      const m = mentionedMember(part);
      const all = /^@(everyone|channel|here)$/i.test(part);
      if (m || all) return <span key={i} className={`chat-mention ${m?.id === me?.id || all ? 'is-me' : ''}`}>{m ? `@${m.name}` : part}</span>;
    }
    return <Fragment key={i}>{part}</Fragment>;
  });
}

function PresenceDot({ state, size = 9 }) {
  return <span className={`chat-dot chat-dot--${state}`} style={{ width: size, height: size }} title={PRESENCE_LABEL[state]} />;
}

function Avatar({ member, size = 'md' }) {
  const m = member ?? { initials: '?', tone: 'beige' };
  return <span className={`avatar avatar--${m.tone} ${size === 'sm' ? 'avatar--sm' : ''}`}>{m.initials}</span>;
}

/* ---------- System cards ---------- */

const APPROVAL_TONE = { review: 'pink', approved: 'green', declined: 'coral', published: 'ink' };
const APPROVAL_LABEL = { review: 'Needs approval', approved: 'Approved', declined: 'Declined', published: 'Published', withdrawn: 'Withdrawn' };

/** A highlighted approval notice: what happened, and the way to the post. */
function ApprovalCard({ m, me }) {
  const meta = m.meta ?? {};
  const tone = APPROVAL_TONE[meta.status] ?? 'pink';
  const ceo = me?.role === 'ceo';
  const platform = PLATFORM[meta.platform];
  return (
    <div className={`chat-card chat-card--${tone}`}>
      <div className="chat-card__head">
        <span className={`chip chip--${tone === 'ink' ? 'ink' : tone}`}>{APPROVAL_LABEL[meta.status] ?? 'Approval'}</span>
        {platform && <span className="chip chip--white">{platform.label}</span>}
        {meta.channel === 'email' && <span className="chip chip--white">Email</span>}
        <span className="chat-card__time">{fmtTime12(m.at)}</span>
      </div>
      <div className="chat-card__text"><Rich text={m.text} me={me} /></div>
      {meta.note && <div className="chat-card__note">“{meta.note}”</div>}
      <div className="chat-card__actions">
        {meta.postId && <Link to={`/pms/review/${encodeURIComponent(meta.postId)}`} className="btn btn--sm">{meta.status === 'review' && ceo ? 'Review the mockups' : 'Open the post'}</Link>}
        {meta.emailApprovalId && (ceo && meta.status === 'review'
          ? <Link to={`/pms/approvals?item=email-${encodeURIComponent(meta.emailApprovalId)}`} className="btn btn--sm">Review the email</Link>
          : <Link to={meta.directEmailId ? `/pms/email-marketing?direct=${encodeURIComponent(meta.directEmailId)}` : `/pms/email-marketing?campaign=${encodeURIComponent(meta.campaignId ?? '')}`} className="btn btn--sm">{meta.directEmailId ? 'Open the email' : 'Open the campaign'}</Link>)}
        {meta.status === 'review' && !meta.emailApprovalId && <Link to="/pms/approvals" className="btn btn--sm btn--ghost">Approvals queue</Link>}
        {meta.permalink && <a href={meta.permalink} target="_blank" rel="noreferrer" className="btn btn--sm btn--ghost">Live post</a>}
      </div>
    </div>
  );
}

/** Claude's digest of the day in this channel. */
function SummaryCard({ m }) {
  const sum = m.meta?.summary;
  const date = m.meta?.date ? new Date(`${m.meta.date}T12:00:00`) : m.at;
  return (
    <div className="chat-card chat-card--summary">
      <div className="chat-card__head">
        <span className="chip chip--yellow"><Icon name="sparkle" size={10} /> Daily summary</span>
        <span className="muted">{date.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}{m.meta?.messages ? ` · ${m.meta.messages} messages` : ''}</span>
        <span className="chat-card__time">{fmtTime12(m.at)}</span>
      </div>
      {sum ? (
        <div className="chat-card__sum">
          <strong>{sum.headline}</strong>
          <ul>{sum.points.map((p) => <li key={p}>{p}</li>)}</ul>
          {sum.decisions?.length > 0 && <div className="chat-card__sumrow"><span className="chip chip--green">Decided</span><span>{sum.decisions.join(' · ')}</span></div>}
          {sum.open?.length > 0 && <div className="chat-card__sumrow"><span className="chip chip--coral">Still open</span><span>{sum.open.join(' · ')}</span></div>}
        </div>
      ) : <div className="chat-card__text" style={{ whiteSpace: 'pre-wrap' }}>{m.text}</div>}
    </div>
  );
}

/* ---------- Composer ---------- */

function Composer({ channel, member, onSend }) {
  const [text, setText] = useState('');
  const ref = useRef(null);
  const c = CHANNEL[channel];

  useEffect(() => { setText(''); ref.current?.focus(); }, [channel]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [text]);

  if (!canPost(channel, member)) {
    return <div className="chat-locked"><Icon name="bell" size={14} /> Only Yash and Khush post in #{c.label.toLowerCase()}. Everyone reads it.</div>;
  }

  const submit = () => {
    if (!text.trim()) return;
    onSend(text);
    setText('');
    setTyping(null);
  };

  return (
    <form className="chat-composer" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <textarea
        ref={ref}
        className="chat-composer__input"
        value={text}
        rows={1}
        placeholder={`Message #${c.label.toLowerCase()}`}
        aria-label={`Message ${c.label}`}
        onChange={(e) => { setText(e.target.value); if (e.target.value.trim()) setTyping(channel); }}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }}
      />
      <div className="chat-composer__bar">
        <span className="muted chat-composer__hint">Enter to send · Shift+Enter for a new line · @name to mention</span>
        <button type="submit" className="btn btn--sm" disabled={!text.trim()}><Icon name="send" size={13} /> Send</button>
      </div>
    </form>
  );
}

/* ---------- Message list ---------- */

function Messages({ list, me, onDelete }) {
  const scroller = useRef(null);
  const stuck = useRef(true);
  const [pending, setPending] = useState(0);
  const lastCount = useRef(list.length);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    stuck.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    if (stuck.current) setPending(0);
  };

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const added = list.length - lastCount.current;
    lastCount.current = list.length;
    const mine = added > 0 && list[list.length - 1]?.authorId === me?.id;
    if (stuck.current || mine) {
      el.scrollTop = el.scrollHeight;
      setPending(0);
    } else if (added > 0) {
      setPending((n) => n + added);
    }
  }, [list, me]);

  const jump = () => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight; setPending(0); };

  return (
    <div className="chat-scroll" ref={scroller} onScroll={onScroll}>
      {list.length === 0 && (
        <div className="chat-empty">
          <Icon name="message" size={28} />
          <strong>Nothing here yet.</strong>
          <span className="muted">Say hello. Everyone signed in sees it as it lands.</span>
        </div>
      )}
      {list.map((m, i) => {
        const prev = list[i - 1];
        const newDay = !prev || !isSameDay(prev.at, m.at);
        const grouped = !newDay && prev && prev.authorId === m.authorId && prev.kind === m.kind && m.kind === 'message' && m.at - prev.at < GROUP_MS;
        const member = MEMBER[m.authorId];
        const toMe = me && m.authorId !== me.id && mentions(m.text, me.id);
        return (
          <Fragment key={m.id}>
            {newDay && <div className="chat-day"><span>{dayLabel(m.at)}</span></div>}
            {m.kind === 'approval' ? (
              <ApprovalCard m={m} me={me} />
            ) : m.kind === 'summary' ? (
              <SummaryCard m={m} />
            ) : m.kind === 'system' ? (
              <div className="chat-sys"><Icon name="sparkle" size={11} /> <span><Rich text={m.text} me={me} /></span> <span className="chat-sys__time">{fmtTime12(m.at)}</span></div>
            ) : (
              <div className={`chat-msg ${grouped ? 'is-grouped' : ''} ${toMe ? 'is-mention' : ''}`}>
                <div className="chat-msg__gutter">
                  {grouped ? <span className="chat-msg__time chat-msg__time--hover">{fmtTime12(m.at)}</span> : <Avatar member={member ?? { initials: (m.author ?? '?').slice(0, 2).toUpperCase(), tone: 'beige' }} />}
                </div>
                <div className="chat-msg__body">
                  {!grouped && (
                    <div className="chat-msg__head">
                      <span className="chat-msg__author">{m.author}</span>
                      <span className="chat-msg__role">{member?.roleLabel ?? m.role}</span>
                      <span className="chat-msg__time">{fmtTime12(m.at)}</span>
                    </div>
                  )}
                  <div className="chat-msg__text"><Rich text={m.text} me={me} /></div>
                </div>
                {me?.id === m.authorId && (
                  <button type="button" className="chat-msg__del" aria-label="Delete message" title="Delete" onClick={() => onDelete(m.id)}><Icon name="x" size={12} strokeWidth={2.6} /></button>
                )}
              </div>
            )}
          </Fragment>
        );
      })}
      {pending > 0 && <button type="button" className="chat-jump" onClick={jump}>{pending} new message{pending === 1 ? '' : 's'} <Icon name="chevronDown" size={12} strokeWidth={2.6} /></button>}
    </div>
  );
}

/* ---------- Page ---------- */

function TeamChat() {
  // On a phone the chat fills the screen under whatever sits above it (top bar, install banner): measure that.
  const chatRoot = useRef(null);
  useEffect(() => {
    const el = chatRoot.current;
    if (!el) return undefined;
    const measure = () => { const top = el.getBoundingClientRect().top + window.scrollY; el.style.setProperty('--chat-top', `${Math.round(top)}px`); };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(document.body);
    window.addEventListener('resize', measure);
    return () => { ro?.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  const { user } = useAuth();
  const me = memberFor(user);
  const { channel: param } = useParams();
  const navigate = useNavigate();
  const channel = CHANNEL[param] ? param : 'general';
  const c = CHANNEL[channel];
  const list = useChannelMessages(channel);
  const sync = useChatSync();
  const team = useTeamPresence();
  const unread = useUnread(me);
  const myStatus = useMyStatus();
  const [confirmId, setConfirmId] = useState(null);
  const [statusOpen, setStatusOpen] = useState(false);
  const [digesting, setDigesting] = useState(false);
  const [digestNote, setDigestNote] = useState('');

  useEffect(() => { if (!CHANNEL[param]) navigate('/pms/chat/general', { replace: true }); }, [param, navigate]);
  useEffect(() => {
    setMyChannel(channel);
    markRead(channel, me?.id);
    return () => setMyChannel(null);
  }, [channel, me?.id]);
  useEffect(() => { markRead(channel, me?.id); }, [list, channel, me?.id]);
  // On Vercel there is no clock: asking for digest status runs today's digest when it is due.
  useEffect(() => { digestStatus().catch(() => {}); }, []);
  useEffect(() => {
    if (!confirmId) return undefined;
    const t = setTimeout(() => setConfirmId(null), 4000);
    return () => clearTimeout(t);
  }, [confirmId]);

  const online = onlineCount(team);
  const here = team.filter((m) => m.state !== 'offline' && m.channel === channel && m.id !== me?.id);
  const typing = team.filter((m) => m.typing === channel && m.id !== me?.id);
  const mine = team.find((m) => m.id === me?.id);
  const sorted = useMemo(() => [...team].sort((a, b) => (a.state === 'offline') - (b.state === 'offline')), [team]);

  const send = (text) => { sendMessage({ channel, text, member: me }); markRead(channel, me?.id); };
  const del = (id) => { if (confirmId === id) { deleteMessage(id); setConfirmId(null); } else setConfirmId(id); };
  const todays = list.filter((m) => isToday(m.at));
  const hasSummaryToday = todays.some((m) => m.kind === 'summary');
  const summarise = async () => {
    setDigesting(true);
    setDigestNote('');
    try {
      const r = await summarizeChannel(channel, { force: hasSummaryToday, messages: todays.filter((m) => m.kind !== 'summary') });
      if (r.error) setDigestNote(r.error);
      else if (r.skipped) setDigestNote(r.skipped === 'no messages' ? 'Nothing to summarise yet today.' : r.skipped);
      else if (!r.written && r.record) {
        // Firestore is off on the server: keep the digest on this device.
        postSystem(channel, r.record.text, { id: 'claude', name: 'Claude', role: 'system' }, { kind: 'summary', meta: r.record.meta, id: r.record.id });
      }
    } catch (err) {
      setDigestNote(err.offline ? 'The API is not running. Start it with `npm run api`.' : err.message);
    } finally {
      setDigesting(false);
    }
  };

  return (
    <div className="chat" ref={chatRoot}>
      {/* ---------- Channels + people ---------- */}
      <aside className="chat-side">
        <div className="chat-side__head">
          <div>
            <div className="eyebrow">Team chat</div>
            <div className="chat-side__title">Nirvana Stays</div>
          </div>
          <span className="chip chip--white"><span className="chat-dot chat-dot--active" /> {online} online</span>
        </div>

        <div className="chat-side__group">Channels</div>
        <nav className="chat-channels" aria-label="Channels">
          {CHANNELS.map((ch) => {
            const n = unread.byChannel[ch.id] ?? 0;
            const at = unread.mentionsBy[ch.id] ?? 0;
            return (
              <button type="button" key={ch.id} className={`chat-channel ${ch.id === channel ? 'is-active' : ''} ${n ? 'has-unread' : ''}`} onClick={() => navigate(`/pms/chat/${ch.id}`)}>
                <span className="chat-channel__hash">#</span>
                <span className="chat-channel__label">{ch.label.toLowerCase()}</span>
                {ch.postBy && <Icon name="bell" size={11} />}
                {n > 0 && <span className={`chat-badge ${at ? 'chat-badge--mention' : ''}`}>{at ? `@${at}` : n}</span>}
              </button>
            );
          })}
        </nav>

        <div className="chat-side__group">People</div>
        <ul className="chat-people">
          {sorted.map((m) => (
            <li key={m.id} className={`chat-person ${m.state === 'offline' ? 'is-off' : ''}`}>
              <span className="chat-person__avatar"><Avatar member={m} size="sm" /><PresenceDot state={m.state} /></span>
              <span className="chat-person__main">
                <span className="chat-person__name">{m.name}{m.id === me?.id ? ' (you)' : ''}</span>
                <span className="chat-person__meta">
                  {m.typing ? `typing in #${m.typing}…` : m.state === 'offline' ? m.lastSeen ? `last seen ${isToday(m.lastSeen) ? fmtTime12(m.lastSeen) : m.lastSeen.toLocaleDateString([], { month: 'short', day: 'numeric' })}` : m.roleLabel : m.channel ? `${PRESENCE_LABEL[m.state]} · in #${m.channel}` : PRESENCE_LABEL[m.state]}
                </span>
              </span>
            </li>
          ))}
        </ul>

        <div className="chat-side__foot">
          <button type="button" className="chat-me" onClick={() => setStatusOpen((v) => !v)} aria-expanded={statusOpen}>
            <span className="chat-person__avatar"><Avatar member={me} size="sm" /><PresenceDot state={mine?.state ?? 'active'} /></span>
            <span className="chat-person__main">
              <span className="chat-person__name">{me?.name}</span>
              <span className="chat-person__meta">{STATUS_OPTIONS.find((o) => o.id === myStatus)?.label ?? 'Automatic'}{myStatus === 'auto' ? ` · ${PRESENCE_LABEL[mine?.state ?? 'active']}` : ''}</span>
            </span>
            <Icon name="chevronDown" size={13} />
          </button>
          {statusOpen && (
            <div className="chat-status">
              {STATUS_OPTIONS.map((o) => (
                <button type="button" key={o.id} className={`chat-status__opt ${myStatus === o.id ? 'is-active' : ''}`} onClick={() => { setMyStatus(o.id); setStatusOpen(false); }}>
                  <PresenceDot state={o.id === 'auto' ? 'active' : o.id} />
                  <span><strong>{o.label}</strong><small>{o.hint}</small></span>
                </button>
              ))}
            </div>
          )}
          <div className="chat-sync muted">
            <span className={`dot ${sync.status === 'live' ? 'dot--green' : sync.status === 'error' ? 'dot--coral' : sync.status === 'connecting' ? 'dot--yellow' : ''}`} />{' '}
            {sync.mode === 'firebase' && sync.status === 'live' && 'live via Firebase'}
            {sync.mode === 'firebase' && sync.status === 'connecting' && 'connecting…'}
            {sync.mode === 'firebase' && sync.status === 'error' && 'this device only until Firestore answers'}
            {sync.mode === 'local' && 'this device only'}
          </div>
        </div>
      </aside>

      {/* ---------- Conversation ---------- */}
      <section className="chat-main" aria-label={`${c.label} channel`}>
        <header className="chat-head">
          <div className="chat-head__main">
            <h1 className="chat-head__title"><span className="chat-head__hash">#</span>{c.label.toLowerCase()}</h1>
            <p className="chat-head__about">{c.about}</p>
          </div>
          <div className="chat-head__side">
            <span className="avatars" title={here.length ? `${here.map((m) => m.name).join(', ')} here now` : 'Nobody else is looking at this channel'}>
              {here.slice(0, 4).map((m) => <Avatar key={m.id} member={m} size="sm" />)}
            </span>
            <span className="chip chip--white">{list.length} message{list.length === 1 ? '' : 's'}</span>
            <button type="button" className="btn btn--sm btn--light" onClick={summarise} disabled={digesting || todays.length === 0} title="Claude writes a short digest of today into this channel. It also runs on its own at the end of each day.">
              <Icon name="sparkle" size={13} /> {digesting ? 'Summarising…' : hasSummaryToday ? 'Refresh summary' : 'Summarise today'}
            </button>
          </div>
        </header>

        <Messages list={list} me={me} onDelete={del} />

        <div className="chat-typing" aria-live="polite">
          {typing.length > 0 && <><span className="chat-typing__dots"><i /><i /><i /></span> {typing.map((m) => m.name).join(' and ')} {typing.length === 1 ? 'is' : 'are'} typing…</>}
          {confirmId && <span className="chat-confirm">Click the × again to delete that message.</span>}
          {digestNote && <span className="chat-confirm">{digestNote}</span>}
        </div>

        <Composer channel={channel} member={me} onSend={send} />
      </section>
    </div>
  );
}

export default TeamChat;
