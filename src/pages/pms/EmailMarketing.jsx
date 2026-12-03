import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Panel from '../../components/pms/Panel/Panel';
import Icon from '../../components/pms/Icon/Icon';
import { useAuth } from '../../context/AuthContext';
import { useKlaviyo, campaignPreview } from '../../services/klaviyo';
import { EMAIL_STATS, DELIVERABILITY_LIMITS, FLOWS, EMAIL_CAMPAIGNS, SEGMENTS } from '../../data/klaviyo';
import { DIGESTS, TOPICS } from '../../data/newsletter';
import { useIdeas, addIdea, toggleIdea, removeIdea, ideaToTask } from '../../data/ideaStore';
import { PROPERTIES } from '../../data/pms';
import { ago, num, pct, fmtShort } from '../../utils/format';
import { addDays, startOfWeek } from '../../utils/dates';
import './EmailMarketing.css';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const OPEN_FLOOR = EMAIL_STATS.openFloor;

const CAMPAIGN_STATUS = {
  sent: { label: 'Sent', tone: 'green' },
  sending: { label: 'Sending', tone: 'blue' },
  scheduled: { label: 'Scheduled', tone: 'blue' },
  draft: { label: 'Draft', tone: 'white' },
  cancelled: { label: 'Cancelled', tone: 'coral' },
  approval: { label: 'Awaiting approval', tone: 'yellow' },
};
const FLOW_STATUS = { live: { label: 'Live', tone: 'green' }, manual: { label: 'Manual', tone: 'yellow' }, draft: { label: 'Draft', tone: 'white' } };
const NOTE_TONES = ['yellow', 'pink', 'blue', 'green', 'lilac'];

/** Sample data shaped like the live snapshot, for when Klaviyo is off. */
function sampleSnapshot() {
  return {
    listSize: EMAIL_STATS.listSize,
    totals30: { recipients: 2136, delivered: 2120, openRate: EMAIL_STATS.openRate30, clickRate: EMAIL_STATS.clickRate30, unsubRate: EMAIL_STATS.unsub30, bounceRate: EMAIL_STATS.bounce30, spamRate: EMAIL_STATS.spam30, newSubscribers: EMAIL_STATS.listGrowth30, unsubscribes: 9, campaignsSent: 3 },
    campaigns: EMAIL_CAMPAIGNS.map((c) => ({ id: c.id, name: c.subject, subject: c.subject, status: c.status, sendTime: c.date.toISOString(), audience: c.segment, recipients: c.open != null ? 640 : null, delivered: c.open != null ? 636 : null, openRate: c.open, clickRate: c.click, unsubRate: c.open != null ? 0.004 : null })),
    flows: FLOWS.map((f) => ({ id: f.id, name: f.name, status: f.live ? 'live' : 'draft', trigger: f.trigger, messages: f.emails, recipients: f.sends30, delivered: f.sends30, openRate: f.open, clickRate: f.click, updated: f.edited.toISOString() })),
    lists: [{ id: 'l1', name: 'Newsletter', count: EMAIL_STATS.listSize, sms: false }],
    segments: SEGMENTS.map((s) => ({ id: s.id, name: s.name, count: s.size, active: true })),
  };
}

function SourceChip({ k }) {
  if (k.status === 'live') {
    return <span className="chip chip--green" title={k.note || (k.fetchedAt ? `Klaviyo, fetched ${k.fetchedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Klaviyo')}><span className="dot dot--live" /> Live{k.note ? ' · stale' : ''}</span>;
  }
  if (k.status === 'loading' || k.status === 'idle') return <span className="chip chip--white">Loading…</span>;
  return <span className="chip chip--white" title={k.note || 'Needs a Klaviyo private key'}>Sample</span>;
}

/** The brain dump: one idea per line, shared, promotable to a task. */
function IdeasBoard({ channel = 'email' }) {
  const { user } = useAuth();
  const all = useIdeas();
  const [text, setText] = useState('');
  const [property, setProperty] = useState('');
  const [showDone, setShowDone] = useState(false);
  const mine = all.filter((i) => i.channel === channel);
  const open = mine.filter((i) => i.status === 'open');
  const done = mine.filter((i) => i.status === 'done');
  const me = user?.username ?? null;

  const submit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    addIdea({ text, channel, property: property || null, createdBy: me });
    setText('');
  };

  return (
    <Panel tone="beige" shape="star" title="Ideas" sub="Brain dump. One line, Enter, done. Turn one into a task when it is time to execute." action={done.length ? <button type="button" className="chip chip--ghost" onClick={() => setShowDone((v) => !v)}>{showDone ? 'Hide' : 'Show'} {done.length} done</button> : null}>
      <form className="ideas__form" onSubmit={submit}>
        <input className="input ideas__input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Idea… e.g. Past-guest ‘first snow at A22’ email with a direct-booking code" aria-label="New idea" autoComplete="off" />
        <select className="input ideas__home" value={property} onChange={(e) => setProperty(e.target.value)} aria-label="Home">
          <option value="">Any home</option>
          {PROPERTIES.map((p) => <option key={p.id} value={p.id}>{p.tag}</option>)}
        </select>
        <button type="submit" className="btn btn--sm" disabled={!text.trim()}><Icon name="plus" size={13} strokeWidth={2.4} /> Add</button>
      </form>
      {open.length === 0 && <p className="empty ideas__empty">Nothing on the board. Type the first idea above.</p>}
      <div className="ideas__grid">
        {open.map((i, idx) => {
          const home = PROPERTIES.find((p) => p.id === i.property);
          return (
            <div key={i.id} className={`ideas__note ideas__note--${NOTE_TONES[idx % NOTE_TONES.length]}`}>
              <p className="ideas__text">{i.text}</p>
              <div className="ideas__meta">
                {home && <span className="chip chip--white">{home.tag}</span>}
                <span className="muted">{i.createdAt ? `${ago(i.createdAt)} ago` : ''}</span>
              </div>
              <div className="ideas__actions">
                <button type="button" className="btn btn--sm btn--light" onClick={() => ideaToTask(i, me ?? 'sean')} title="Make it a task, due in a week"><Icon name="check" size={12} /> Task</button>
                <button type="button" className="btn btn--sm btn--ghost" onClick={() => toggleIdea(i.id)} title="Mark done">Done</button>
                <button type="button" className="btn btn--sm btn--ghost ideas__x" onClick={() => removeIdea(i.id)} aria-label="Delete idea"><Icon name="x" size={12} /></button>
              </div>
            </div>
          );
        })}
      </div>
      {showDone && done.length > 0 && (
        <ul className="ideas__done">
          {done.map((i) => (
            <li key={i.id}>
              <button type="button" className="link" onClick={() => toggleIdea(i.id)} title="Reopen">↺</button>
              <span>{i.text}</span>
              <span className="muted">{i.doneAt ? fmtShort(i.doneAt) : ''}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** One campaign's email as Klaviyo renders it, in a sandboxed frame. */
function EmailPreview({ campaign, live, onClose }) {
  const [state, setState] = useState({ status: 'loading', data: null, error: '' });
  const [width, setWidth] = useState('desktop');
  const st = CAMPAIGN_STATUS[campaign.status] ?? { label: campaign.status, tone: 'white' };
  useEffect(() => {
    let on = true;
    if (!live || !campaign.messageId) { setState({ status: 'none', data: null, error: '' }); return undefined; }
    setState({ status: 'loading', data: null, error: '' });
    campaignPreview(campaign.messageId)
      .then((d) => { if (on) setState({ status: d.html || d.text ? 'ready' : 'empty', data: d, error: '' }); })
      .catch((e) => { if (on) setState({ status: 'error', data: null, error: e.message }); });
    return () => { on = false; };
  }, [campaign.messageId, live]);
  const d = state.data;
  return (
    <>
      <button type="button" className="drawer-scrim" aria-label="Close" onClick={onClose} />
      <aside className="drawer email-mk__drawer" aria-label="Email preview">
        <div className="drawer__head">
          <div style={{ minWidth: 0 }}>
            <div className="eyebrow">Email preview</div>
            <h2 className="drawer__title email-mk__drawer-title">{d?.subject || campaign.subject}</h2>
            <div className="muted email-mk__drawer-sub">
              {(d?.from || campaign.from) && <span>From {d?.from || campaign.from}</span>}
              {campaign.audience && <span>To {campaign.audience}</span>}
              {campaign.sendTime && <span>{campaign.status === 'sent' ? 'Sent' : 'Goes'} {fmtShort(new Date(campaign.sendTime))}</span>}
              <span className={`chip chip--${st.tone}`}>{st.label}</span>
            </div>
            {(d?.preview || campaign.preview) && <div className="email-mk__drawer-preview muted">Preview text: {d?.preview || campaign.preview}</div>}
          </div>
          <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        <div className="email-mk__drawer-tools">
          <div className="seg">
            <button type="button" className={`seg__btn ${width === 'desktop' ? 'is-active' : ''}`} onClick={() => setWidth('desktop')}>Desktop</button>
            <button type="button" className={`seg__btn ${width === 'phone' ? 'is-active' : ''}`} onClick={() => setWidth('phone')}>Phone</button>
          </div>
          <span className="muted" style={{ fontSize: '0.72rem' }}>{d?.templateName ? `Template: ${d.templateName}` : ''}</span>
          <a className="btn btn--light btn--sm" href="https://www.klaviyo.com/campaigns" target="_blank" rel="noreferrer"><Icon name="arrowUpRight" size={12} /> Open in Klaviyo</a>
        </div>
        <div className={`email-mk__frame-wrap is-${width}`}>
          {state.status === 'loading' && <div className="empty">Fetching the email from Klaviyo…</div>}
          {state.status === 'none' && <div className="empty">{live ? 'This campaign has no email message yet.' : 'Previews come from Klaviyo. Connect it (KLAVIYO_API_KEY) to see the real email here.'}</div>}
          {state.status === 'empty' && <div className="empty">Klaviyo has no rendered content for this campaign yet. Open it in Klaviyo to finish the design.</div>}
          {state.status === 'error' && (
            <div className="empty email-mk__scope">
              {/templates:read/.test(state.error) ? (
                <>
                  <strong>The Klaviyo key cannot read templates yet.</strong>
                  <span>Previews need the <code>templates:read</code> scope. In Klaviyo go to Settings → API keys → Create private key, tick the read scopes you have now plus <em>Templates: read</em>, then put the new key in <code>.env</code> as <code>KLAVIYO_API_KEY</code> and on Vercel, and restart <code>npm run dev</code>.</span>
                </>
              ) : state.error}
            </div>
          )}
          {state.status === 'ready' && (d.html
            ? <iframe className="email-mk__frame" title={`Preview of ${campaign.subject}`} sandbox="" srcDoc={d.html} />
            : <pre className="email-mk__text">{d.text}</pre>)}
        </div>
      </aside>
    </>
  );
}

/** Sean's email marketing page: Klaviyo numbers, read only, plus the ideas board. */
function EmailMarketing() {
  const k = useKlaviyo();
  const [filter, setFilter] = useState('all');
  const [preview, setPreview] = useState(null); // the campaign whose email is open
  const live = k.status === 'live' && k.data;
  const snap = useMemo(() => (live ? k.data : sampleSnapshot()), [live, k.data]);
  const t = snap.totals30;

  const campaigns = snap.campaigns.filter((c) => filter === 'all' || c.status === filter);
  const flows = snap.flows;
  const flagged = flows.filter((f) => f.status === 'live' && f.recipients > 0 && f.openRate != null && f.openRate < OPEN_FLOOR);
  const flowSends = flows.reduce((s, f) => s + (f.recipients ?? 0), 0);
  const healthy = t.openRate == null || t.openRate >= OPEN_FLOOR;
  const ideas = DIGESTS.filter((d) => d.topics.includes('email') || d.topics.includes('direct')).slice(0, 3);
  const todayIdx = (new Date().getDay() + 6) % 7;

  const monday = startOfWeek(new Date());
  const sunday = addDays(monday, 7);
  const weekSends = snap.campaigns
    .filter((c) => c.sendTime && new Date(c.sendTime) >= monday && new Date(c.sendTime) < sunday)
    .map((c) => ({ ...c, day: DAYS[(new Date(c.sendTime).getDay() + 6) % 7] }));

  const delivRows = [
    { label: 'Unsubscribes', v: t.unsubRate, limit: DELIVERABILITY_LIMITS.unsub },
    { label: 'Bounces', v: t.bounceRate, limit: DELIVERABILITY_LIMITS.bounce },
    { label: 'Spam complaints', v: t.spamRate, limit: DELIVERABILITY_LIMITS.spam },
  ];
  const emailLists = snap.lists.filter((l) => !l.sms);

  return (
    <div className="page email-mk">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Email marketing</h1>
          <p className="page-head__lede">
            Klaviyo, read only. Templates, campaigns and flows are built in Klaviyo; this page shows how they are doing and holds the ideas waiting to be built. Keep every send above the {pct(OPEN_FLOOR, 0)} open floor.
          </p>
        </div>
        <div className="page-head__tools">
          <SourceChip k={k} />
          {k.status === 'live' && <button type="button" className="btn btn--ghost btn--sm" onClick={k.reload} title="Ask Klaviyo again"><Icon name="refresh" size={13} /> Refresh</button>}
          <a className="btn btn--light" href="https://www.klaviyo.com/" target="_blank" rel="noreferrer">Open Klaviyo <Icon name="arrowUpRight" size={13} /></a>
        </div>
      </div>

      {(k.status === 'off' || k.status === 'error') && (
        <p className="email-mk__note muted">{k.note}</p>
      )}

      <div className="grid-4">
        <Panel tone="yellow" shape="cross">
          <div className="stat">
            <span className="stat__value">{snap.listSize != null ? num(snap.listSize) : '—'}</span>
            <span className="stat__label">Profiles on the list {t.newSubscribers != null && <span className="chip chip--green">+{num(t.newSubscribers)} · 30d</span>}</span>
          </div>
        </Panel>
        <Panel tone={healthy ? 'green' : 'coral'} shape="heart">
          <div className="stat">
            <span className="stat__value">{t.openRate != null ? pct(t.openRate) : '—'}</span>
            <span className="stat__label">Open rate 30d · floor {pct(OPEN_FLOOR, 0)}</span>
          </div>
          <div className="bar email-mk__floor" aria-hidden="true">
            <span className="bar__fill" style={{ width: `${Math.min(100, ((t.openRate ?? 0) / 0.8) * 100)}%` }} />
            <span className="email-mk__floor-mark" style={{ left: `${(OPEN_FLOOR / 0.8) * 100}%` }} />
          </div>
        </Panel>
        <Panel tone="pink" shape="star">
          <div className="stat">
            <span className="stat__value">{t.clickRate != null ? pct(t.clickRate) : '—'}</span>
            <span className="stat__label">Click rate 30d</span>
          </div>
        </Panel>
        <Panel tone="blue" shape="triangle">
          <div className="stat">
            <span className="stat__value">{t.recipients != null ? num(t.recipients) : '—'}</span>
            <span className="stat__label">Emails sent 30d · {t.campaignsSent ?? 0} campaign{t.campaignsSent === 1 ? '' : 's'}{t.unsubscribes != null ? ` · ${num(t.unsubscribes)} unsubscribed` : ''}</span>
          </div>
        </Panel>
      </div>

      <IdeasBoard channel="email" />

      <div className="grid-split grid-split--wide">
        <Panel
          tone="white"
          title="Campaigns"
          sub="One-off sends, newest first. Numbers are unique opens and clicks."
          action={
            <div className="seg">
              {[['all', 'All'], ['sent', 'Sent'], ['scheduled', 'Scheduled'], ['draft', 'Drafts']].map(([key, l]) => (
                <button type="button" key={key} className={`seg__btn ${filter === key ? 'is-active' : ''}`} onClick={() => setFilter(key)}>{l}</button>
              ))}
            </div>
          }
        >
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Campaign</th><th>Status</th><th className="num">Sent to</th><th className="num">Open</th><th className="num">Click</th><th className="num">Unsub</th></tr></thead>
              <tbody>
                {campaigns.slice(0, 12).map((c) => {
                  const st = CAMPAIGN_STATUS[c.status] ?? { label: c.status, tone: 'white' };
                  const under = c.openRate != null && c.openRate < OPEN_FLOOR;
                  return (
                    <tr key={c.id} className="is-clickable" onClick={() => setPreview(c)} title="Preview the email">
                      <td>
                        <span className="email-mk__campaign">
                          <span className="email-mk__subject">{c.subject}</span>
                          <span className="muted">{c.audience ? `To ${c.audience} · ` : ''}{c.sendTime ? `${c.status === 'sent' ? 'sent' : 'goes'} ${fmtShort(new Date(c.sendTime))}` : 'no send time'}</span>
                        </span>
                      </td>
                      <td><span className={`chip chip--${st.tone}`}>{st.label}</span></td>
                      <td className="num">{c.recipients != null ? num(c.recipients) : '—'}</td>
                      <td className={`num ${under ? 'email-mk__open-under' : ''}`}>{c.openRate != null ? pct(c.openRate, 0) : '—'}</td>
                      <td className="num">{c.clickRate != null ? pct(c.clickRate) : '—'}</td>
                      <td className="num">{c.unsubRate != null ? pct(c.unsubRate) : '—'}</td>
                    </tr>
                  );
                })}
                {campaigns.length === 0 && <tr><td colSpan={6} className="empty">No campaigns in this state.</td></tr>}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="stack">
          <Panel tone="beige" title="This week" sub="Campaign sends, Monday to Sunday">
            <div className="email-mk__week">
              {DAYS.map((d, i) => {
                const sends = weekSends.filter((s) => s.day === d);
                return (
                  <div key={d} className={`email-mk__day ${i === todayIdx ? 'is-today' : ''}`}>
                    <span className="email-mk__day-name">{d}</span>
                    {sends.length === 0 && <span className="email-mk__day-dot" aria-hidden="true" />}
                    {sends.map((s) => (
                      <span key={s.id} className={`email-mk__send email-mk__send--${s.status === 'sent' ? 'sent' : s.status === 'draft' ? 'draft' : 'scheduled'}`} title={`${s.subject} · ${CAMPAIGN_STATUS[s.status]?.label ?? s.status}`}>
                        <Icon name="send" size={11} />
                        <span>{s.subject}</span>
                      </span>
                    ))}
                  </div>
                );
              })}
            </div>
          </Panel>

          <Panel tone="pink" shape="blob" title="Deliverability" sub="30 days, against the pause limits">
            <div className="email-mk__deliv">
              {delivRows.map((r) => {
                const v = r.v ?? 0;
                const over = r.v != null && r.v > r.limit;
                return (
                  <div key={r.label} className="email-mk__deliv-row">
                    <span className="email-mk__deliv-label">{r.label}</span>
                    <span className="bar"><span className={`bar__fill ${over ? 'bar__fill--coral' : ''}`} style={{ width: `${Math.min(100, (v / r.limit) * 100)}%` }} /></span>
                    <span className={`chip ${over ? 'chip--coral' : 'chip--white'}`}>{r.v != null ? pct(r.v, 2) : '—'} / {pct(r.limit, 1)}</span>
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>
      </div>

      <Panel
        tone="white"
        title="Flows"
        sub={`Automations · ${num(flowSends)} emails sent in 30 days · edit them in Klaviyo`}
        action={flagged.length ? <span className="chip chip--coral">{flagged.length} under the open floor</span> : <span className="chip chip--green">All above floor</span>}
      >
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Flow</th><th>Trigger</th><th>Status</th><th className="num">Sends 30d</th><th>Opens vs floor</th><th className="num">Click</th><th>Edited</th></tr></thead>
            <tbody>
              {flows.map((f) => {
                const st = FLOW_STATUS[f.status] ?? { label: f.status, tone: 'white' };
                const under = f.status === 'live' && f.recipients > 0 && f.openRate != null && f.openRate < OPEN_FLOOR;
                return (
                  <tr key={f.id} className={f.status === 'live' ? '' : 'email-mk__paused'}>
                    <td><span className="email-mk__flow"><span className="email-mk__flow-name">{f.name}</span><span className="muted">{f.messages ? `${f.messages} email${f.messages > 1 ? 's' : ''} sending` : 'no sends yet'}</span></span></td>
                    <td className="muted">{f.trigger ?? '—'}</td>
                    <td><span className={`chip chip--${st.tone}`}>{st.label}</span></td>
                    <td className="num">{f.recipients ? num(f.recipients) : '—'}</td>
                    <td>
                      {f.recipients ? (
                        <span className="email-mk__open">
                          <span className="bar"><span className={`bar__fill ${under ? 'bar__fill--coral' : 'bar__fill--green'}`} style={{ width: `${Math.min(100, ((f.openRate ?? 0) / 0.8) * 100)}%` }} /></span>
                          <span className={under ? 'email-mk__open-under' : ''}>{pct(f.openRate ?? 0, 0)}</span>
                        </span>
                      ) : <span className="muted">—</span>}
                    </td>
                    <td className="num">{f.recipients ? pct(f.clickRate ?? 0) : '—'}</td>
                    <td className="muted">{f.updated ? `${ago(new Date(f.updated))} ago` : '—'}</td>
                  </tr>
                );
              })}
              {flows.length === 0 && <tr><td colSpan={7} className="empty">No flows in Klaviyo yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid-split grid-split--wide">
        <Panel tone="beige" title="Lists and segments" sub="Who a campaign can go to">
          <div className="email-mk__segments">
            {emailLists.map((l) => (
              <div key={l.id} className="email-mk__segment">
                <span className="dot dot--ink" />
                <span className="email-mk__segment-name">{l.name} <span className="muted">list</span></span>
                <span className="email-mk__segment-size">{l.count != null ? num(l.count) : '—'}</span>
                <span />
              </div>
            ))}
            {snap.segments.map((s) => (
              <div key={s.id} className="email-mk__segment">
                <span className={`dot ${s.active ? 'dot--green' : 'dot--yellow'}`} />
                <span className="email-mk__segment-name">{s.name}</span>
                <span className="email-mk__segment-size">{s.count != null ? num(s.count) : '—'}</span>
                <span className="chip chip--white">{s.active ? 'segment' : 'inactive'}</span>
              </div>
            ))}
            {emailLists.length + snap.segments.length === 0 && <p className="empty">No lists or segments yet.</p>}
          </div>
        </Panel>

        <Panel tone="white" title="Ideas from the newsletter" sub="Digests tagged Email or Direct bookings" action={<Link to="/pms/newsletter" className="link" style={{ fontSize: '0.74rem' }}>All digests</Link>}>
          <ul className="rows">
            {ideas.map((d) => (
              <li key={d.id}>
                <Link to="/pms/newsletter" className="row">
                  <span className="row__icon row__icon--yellow"><Icon name="sparkle" size={14} /></span>
                  <span className="row__main">
                    <span className="row__title">{d.title}</span>
                    <span className="row__meta">{d.forNirvana}</span>
                  </span>
                  <span className="row__side hstack">
                    {d.topics.slice(0, 2).map((tp) => <span key={tp} className={`chip ${TOPICS[tp]?.tone ? `chip--${TOPICS[tp].tone}` : ''}`}>{TOPICS[tp]?.label ?? tp}</span>)}
                  </span>
                </Link>
              </li>
            ))}
            {ideas.length === 0 && <li className="empty">No email digests yet.</li>}
          </ul>
        </Panel>
      </div>
      {preview && <EmailPreview campaign={preview} live={Boolean(live)} onClose={() => setPreview(null)} />}
    </div>
  );
}

export default EmailMarketing;
