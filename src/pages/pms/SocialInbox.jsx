import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Link } from 'react-router-dom';
import Panel from '../../components/pms/Panel/Panel';
import Icon from '../../components/pms/Icon/Icon';
import { PLATFORM, PLATFORMS, ACCOUNT_STATS, TRENDS } from '../../data/social';
import { INBOX, UGC_PENDING, MONTHLY_SOCIAL } from '../../data/marketing';
import { useMeta, replyMeta } from '../../services/meta';
import { ago, hoursSince, num, pct } from '../../utils/format';
import './SocialInbox.css';

const CONNECTED = ['instagram', 'facebook'];

function Mark({ id, size = 24 }) {
  return (
    <span className={`pmark pmark--${id}`} style={{ width: size, height: size }} title={PLATFORM[id].label}>
      <Icon name={PLATFORM[id].icon} size={Math.round(size * 0.55)} />
    </span>
  );
}

function slaTone(h) {
  if (h >= 24) return 'coral';
  if (h >= 12) return 'yellow';
  return 'green';
}

function SlaChip({ item }) {
  if (!item.open) return <span className="chip chip--ink">{item.kind === 'Mention' ? 'Seen' : 'Replied'}</span>;
  const h = hoursSince(item.receivedAt);
  return <span className={`chip chip--${slaTone(h)}`}>{h >= 24 ? `${Math.round(h - 24)}h over SLA` : `${Math.round(24 - h)}h left`}</span>;
}

/** Sample rows shaped like the live snapshot's. */
function normalizeSample(list) {
  return list.map((i) => ({
    ...i,
    receivedAt: new Date(i.receivedAt),
    replyKind: 'sample',
    thread: i.thread.map((t) => (t.startsWith('Reply from') ? { from: 'us', author: 'Sean', text: t.replace(/^Reply from \w+: /, ''), at: null } : { from: 'them', author: i.author, text: t, at: null })),
  }));
}
const normalizeLive = (list) => list.map((i) => ({ ...i, receivedAt: new Date(i.receivedAt), sentiment: i.sentiment ?? null }));

function LiveChip({ m }) {
  if (m.status === 'live') return <span className="chip chip--green" title={m.note || (m.fetchedAt ? `Meta, fetched ${m.fetchedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Meta')}><span className="dot dot--live" /> Live{m.note ? ' · stale' : ''}</span>;
  if (m.status === 'loading' || m.status === 'idle') return <span className="chip chip--white">Loading…</span>;
  return <span className="chip chip--yellow" title={m.note}>Sample data</span>;
}

function Detail({ item, live, onReply, onEscalate, onUgc }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setText(''); setError(''); }, [item.id]);
  const kindIcon = { DM: 'message', Comment: 'message', Mention: 'link', Reply: 'message' }[item.kind] ?? 'message';
  const canReply = Boolean(item.replyKind) && item.open;
  const send = async () => {
    setSending(true);
    setError('');
    try {
      await onReply(item, text);
      setText('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };
  return (
    <Panel tone="pink" className="inb-detail">
      <div className="inb-detail__top">
        <div className="hstack">
          <Mark id={item.platform} size={32} />
          <div>
            <div className="inb-detail__author">{item.author}</div>
            <div className="panel__sub">{item.kind}{item.viaComment ? ' from a comment' : ''} · {item.property} · {ago(item.receivedAt)} ago{item.unread ? ` · ${item.unread} unread` : ''}</div>
          </div>
        </div>
        <SlaChip item={item} />
      </div>

      {item.context && (
        <a className="inb-context" href={item.context.permalink ?? '#'} target="_blank" rel="noreferrer">
          {item.context.thumb && <img src={item.context.thumb} alt="" />}
          <span className="inb-context__body">
            <span className="eyebrow" style={{ color: 'var(--cc-muted)' }}>{item.kind === 'Mention' ? 'Their post' : 'On your post'}</span>
            <span className="inb-context__title">{item.context.title || 'Open post'}</span>
          </span>
          <Icon name="arrowUpRight" size={14} />
        </a>
      )}

      <div className="inb-thread">
        {item.thread.map((t, i) => (
          <div key={i} className={`inb-msg ${t.from === 'us' ? 'inb-msg--ours' : ''}`}>
            <span className="inb-msg__icon"><Icon name={t.from === 'us' ? 'send' : kindIcon} size={13} /></span>
            <span>
              {t.text || <span className="muted">(attachment)</span>}
              {t.at && <span className="inb-msg__time">{new Date(t.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>}
            </span>
          </div>
        ))}
      </div>

      <div className="hstack" style={{ margin: '0.6rem 0' }}>
        {item.sentiment && <span className={`chip ${item.sentiment === 'negative' ? 'chip--coral' : item.sentiment === 'positive' ? 'chip--green' : 'chip--white'}`}>{item.sentiment}</span>}
        {item.ugc && <span className="chip chip--yellow">UGC candidate</span>}
        {item.likes > 0 && <span className="chip chip--white">{item.likes} likes</span>}
        {item.sentiment === 'negative' && <span className="chip chip--white">Escalate: negative feedback goes to the Owner</span>}
      </div>

      {item.replyKind ? (
        <>
          {item.kind === 'DM' && hoursSince(item.receivedAt) >= 24 && (
            <div className="inb-window">
              <Icon name="clock" size={13} /> <span>Meta lets the PMS answer a DM for 24 hours after the guest&apos;s last message; this one is {Math.round(hoursSince(item.receivedAt))}h old. The reply goes out with the 7-day human-agent tag, and if Meta refuses it, answer from the {PLATFORM[item.platform].label} app and mark it handled here.</span>
              <a className="btn btn--light btn--sm" href={item.platform === 'instagram' ? 'https://www.instagram.com/direct/inbox/' : 'https://business.facebook.com/latest/inbox/'} target="_blank" rel="noreferrer"><Icon name="arrowUpRight" size={12} /> Open inbox</a>
            </div>
          )}
          <textarea className="input inb-reply" rows={3} placeholder={`Reply to ${item.author} as a named host, warm and concise.`} value={text} onChange={(e) => setText(e.target.value)} disabled={!canReply || sending} />
          {error && <div className="inb-error">{error}</div>}
          <div className="inb-detail__actions">
            <button type="button" className="btn btn--light btn--sm"><Icon name="sparkle" size={13} /> Draft in brand tone</button>
            {item.ugc && <button type="button" className="btn btn--light btn--sm" onClick={() => onUgc(item)}>Request UGC permission</button>}
            <button type="button" className="btn btn--light btn--sm" onClick={() => onEscalate(item)}><Icon name="alert" size={13} /> Escalate to Owner</button>
            <button type="button" className="btn btn--sm" disabled={!canReply || !text.trim() || sending} onClick={send}><Icon name="send" size={13} /> {sending ? 'Sending…' : live ? `Reply on ${PLATFORM[item.platform].label}` : 'Send reply'}</button>
          </div>
        </>
      ) : (
        <div className="inb-detail__actions">
          {item.permalink || item.context?.permalink ? <a className="btn btn--light btn--sm" href={item.permalink ?? item.context.permalink} target="_blank" rel="noreferrer"><Icon name="arrowUpRight" size={13} /> Open on {PLATFORM[item.platform].label}</a> : null}
          {item.ugc && <button type="button" className="btn btn--sm" onClick={() => onUgc(item)}>Request UGC permission</button>}
        </div>
      )}
    </Panel>
  );
}

function SocialInbox() {
  const meta = useMeta();
  const live = meta.status === 'live' && meta.data;
  const [sampleItems, setSampleItems] = useState(() => normalizeSample(INBOX));
  const items = useMemo(() => (live ? normalizeLive(meta.data.inbox) : sampleItems), [live, meta.data, sampleItems]);
  const [params, setParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState(null);
  const [filter, setFilter] = useState('open');
  const [type, setType] = useState('DM'); // DMs, comments and mentions each get their own list
  // ?open=<id> from the top-bar search: land on that item, in its tab, whatever its state.
  const wanted = params.get('open');
  useEffect(() => {
    if (!wanted) return;
    const it = items.find((i) => i.id === wanted);
    if (!it) return;
    setType(it.kind === 'Comment' ? 'Comment' : it.kind === 'Mention' ? 'Mention' : 'DM');
    setFilter(it.open ? 'open' : 'all');
    setSelectedId(it.id);
    setParams({}, { replace: true });
  }, [wanted, items, setParams]);
  const [toast, setToast] = useState('');

  const open = items.filter((i) => i.open);
  const overSla = open.filter((i) => hoursSince(i.receivedAt) >= 24);
  const mentionsToday = items.filter((i) => i.kind === 'Mention' && hoursSince(i.receivedAt) < 24);
  const ugcPending = (live ? 0 : UGC_PENDING.filter((u) => u.status === 'Requested').length) + open.filter((i) => i.ugc).length;

  const TYPES = [
    { id: 'DM', label: 'DMs', icon: 'message', test: (i) => i.kind === 'DM' || i.kind === 'Reply', empty: 'No DMs waiting for a reply.' },
    { id: 'Comment', label: 'Comments', icon: 'message', test: (i) => i.kind === 'Comment', empty: 'Every comment has an answer.' },
    { id: 'Mention', label: 'Mentions', icon: 'link', test: (i) => i.kind === 'Mention', empty: 'Nobody has tagged you lately.' },
  ];
  const typeDef = TYPES.find((t) => t.id === type) ?? TYPES[0];
  const openCount = (t) => open.filter(t.test).length;
  const shown = items.filter((i) => typeDef.test(i) && (filter === 'open' ? i.open : filter === 'all' ? true : i.platform === filter));
  const selected = items.find((i) => i.id === selectedId && typeDef.test(i)) ?? shown[0] ?? null;

  const flash = (msg) => { setToast(msg); setTimeout(() => setToast(''), 3500); };
  const reply = async (item, text) => {
    if (live) {
      await replyMeta(item, text);
      flash(`Reply posted on ${PLATFORM[item.platform].label}.`);
      return;
    }
    setSampleItems((xs) => xs.map((i) => (i.id === item.id ? { ...i, open: false, thread: [...i.thread, { from: 'us', author: 'Sean', text, at: new Date().toISOString() }] } : i)));
    flash('Reply sent and logged against the 24h SLA.');
  };
  const escalate = (item) => flash(`Incident opened for ${item.author} on ${item.property}. Sean pinged on Slack.`);
  const ugc = (item) => flash(`Permission request sent to ${item.author}. UGC record is pending.`);
  const lastTrend = TRENDS.map((t) => t.date).sort().pop();

  // Account rows: live for Instagram and Facebook, sample for the rest.
  const ig = live ? meta.data.instagram : null;
  const fb = live ? meta.data.facebook : null;
  const accounts = ACCOUNT_STATS.map((a) => {
    if (a.platform === 'instagram' && ig) return { platform: 'instagram', handle: ig.handle, followers: ig.followers, delta: ig.followers ? ig.newFollowers28 / Math.max(1, ig.followers - ig.newFollowers28) : null, newFollowers: ig.newFollowers28, engagement: ig.engagement, reach7d: ig.reach7, live: true };
    if (a.platform === 'facebook' && fb) return { platform: 'facebook', handle: fb.name, followers: fb.followers, delta: fb.followers ? fb.newFollowers28 / Math.max(1, fb.followers - fb.newFollowers28) : null, newFollowers: fb.newFollowers28, engagement: null, reach7d: null, engagements7: fb.engagements7, live: true };
    return { ...a, live: false };
  });
  const recentPosts = live ? [
    ...(ig?.posts ?? []).slice(0, 8).map((p) => ({ ...p, platform: 'instagram' })),
    ...(fb?.posts ?? []).slice(0, 4).map((p) => ({ ...p, platform: 'facebook' })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10) : [];

  return (
    <div className="page inb">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Social inbox</h1>
          <p className="page-head__lede">
            Comments, DMs and mentions in one list with a 24-hour reply SLA. {live ? 'Instagram and the Facebook Page are live from Meta; TikTok, Pinterest and Threads are not connected yet.' : 'Negative feedback escalates to Sean, UGC is reshared only with recorded permission.'}
          </p>
        </div>
        <div className="page-head__tools">
          <LiveChip m={meta} />
          <Link to="/pms/social" className="btn btn--light">Content calendar</Link>
          <button type="button" className="btn btn--icon btn--light" aria-label="Refresh" title={live ? 'Ask Meta again' : 'Reload'} onClick={meta.reload} disabled={meta.status === 'loading'}><Icon name="refresh" size={15} /></button>
        </div>
      </div>

      {(meta.status === 'off' || meta.status === 'error') && (
        <Panel tone="yellow" shape="cross">
          <div className="spread" style={{ alignItems: 'flex-start' }}>
            <div>
              <div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Showing sample conversations</div>
              <div style={{ fontSize: '0.84rem', marginTop: 4 }}>{meta.note}</div>
            </div>
            <button type="button" className="btn btn--sm" onClick={meta.reload}>Try again</button>
          </div>
        </Panel>
      )}

      <div className="grid-4">
        <Panel tone="yellow" shape="cross"><div className="stat"><span className="stat__value">{open.length}</span><span className="stat__label">Open items</span></div></Panel>
        <Panel tone="coral" shape="triangle"><div className="stat"><span className="stat__value">{overSla.length}</span><span className="stat__label">Past the 24h SLA</span></div></Panel>
        <Panel tone="blue" shape="star"><div className="stat"><span className="stat__value">{ugcPending}</span><span className="stat__label">{live ? 'Tagged posts to reshare' : 'UGC permissions pending'}</span></div></Panel>
        <Panel tone="green" shape="heart"><div className="stat"><span className="stat__value">{mentionsToday.length}</span><span className="stat__label">Mentions today</span></div></Panel>
      </div>

      {toast && <div className="chip chip--ink chip--lg inb-toast" role="status">{toast}</div>}

      <div className="grid-split">
        <div>
          <div className="inb-types" role="tablist" aria-label="Kind of conversation">
            {TYPES.map((t) => {
              const n = openCount(t);
              return (
                <button type="button" key={t.id} role="tab" aria-selected={type === t.id} className={`inb-type ${type === t.id ? 'is-active' : ''}`} onClick={() => { setType(t.id); setSelectedId(null); }}>
                  <Icon name={t.icon} size={14} />
                  <span>{t.label}</span>
                  {n > 0 && <span className={`inb-type__count ${open.filter(t.test).some((i) => hoursSince(i.receivedAt) >= 24) ? 'is-late' : ''}`}>{n}</span>}
                </button>
              );
            })}
          </div>
          <div className="section-head">
            <h2>{typeDef.label === 'DMs' ? 'Direct messages' : typeDef.label}</h2>
            <div className="seg" style={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              {[['open', 'Open'], ['all', 'All'], ...PLATFORMS.filter((p) => !live || CONNECTED.includes(p.id)).map((p) => [p.id, p.label])].map(([k, l]) => (
                <button type="button" key={k} className={`seg__btn ${filter === k ? 'is-active' : ''}`} onClick={() => setFilter(k)}>{l}</button>
              ))}
            </div>
          </div>
          <ul className="rows">
            {shown.length === 0 && <li className="empty">{filter === 'open' ? typeDef.empty : 'Nothing here.'}</li>}
            {shown.map((i) => (
              <li key={i.id}>
                <button type="button" className={`row ${i.id === selected?.id ? 'is-selected' : ''}`} onClick={() => setSelectedId(i.id)}>
                  <Mark id={i.platform} size={34} />
                  <span className="row__main">
                    <span className="row__title">{i.author}{i.viaComment && <span className="muted" style={{ fontWeight: 400 }}> · started from a comment</span>}{i.kind === 'Reply' && <span className="muted" style={{ fontWeight: 400 }}> · reply</span>}</span>
                    <span className="row__meta">{i.snippet || <em>attachment</em>}</span>
                  </span>
                  <span className="row__side">
                    <span className="chip chip--ghost">{i.property}</span>
                    <SlaChip item={i} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <div className="section-head"><h2>Thread</h2></div>
          {selected ? <Detail item={selected} live={Boolean(live)} onReply={reply} onEscalate={escalate} onUgc={ugc} /> : <div className="empty">Pick a conversation.</div>}
        </div>
      </div>

      <div className="grid-split grid-split--wide">
        <Panel tone="white" title="Accounts" sub={live ? `Instagram and Facebook live from Meta · others sample` : 'Daily snapshot per platform'}>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Platform</th><th>Handle</th><th className="num">Followers</th><th className="num">New · 28d</th><th className="num">Engagement</th><th className="num">Reach 7d</th></tr></thead>
              <tbody>
                {accounts.map((a) => (
                  <tr key={a.platform} className={live && !a.live ? 'inb-sample' : ''}>
                    <td><span className="hstack"><Mark id={a.platform} size={22} /> {PLATFORM[a.platform].label}{live && !a.live && <span className="chip chip--white" style={{ marginLeft: 4 }}>sample</span>}</span></td>
                    <td className="muted">{a.handle}</td>
                    <td className="num">{a.followers != null ? num(a.followers) : '—'}</td>
                    <td className="num">{a.live ? <span className={`chip ${a.newFollowers > 0 ? 'chip--green' : 'chip--white'}`}>+{num(a.newFollowers)}{a.delta != null ? ` · ${pct(a.delta)}` : ''}</span> : <span className={`chip ${a.delta >= 0.03 ? 'chip--green' : 'chip--white'}`}>+{pct(a.delta)}</span>}</td>
                    <td className="num">{a.engagement != null ? pct(a.engagement) : a.engagements7 != null ? <span title="Post engagements, last 7 days">{num(a.engagements7)} eng.</span> : '—'}</td>
                    <td className="num">{a.reach7d != null ? num(a.reach7d) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        {live ? (
          <Panel tone="beige" title="Last 28 days" sub={`Fetched ${meta.fetchedAt?.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}>
            <div className="inb-report">
              {ig && (
                <div className="inb-report__row">
                  <Mark id="instagram" size={20} />
                  <span className="inb-report__cell"><strong>{num(ig.reach28 ?? 0)}</strong><small>reach</small></span>
                  <span className="inb-report__cell"><strong>{num(ig.profileViews28 ?? 0)}</strong><small>profile views</small></span>
                  <span className="inb-report__cell"><strong>{num(ig.interactions28 ?? 0)}</strong><small>interactions</small></span>
                  <span className="inb-report__cell"><strong>+{num(ig.newFollowers28)}</strong><small>followers</small></span>
                </div>
              )}
              {fb && (
                <div className="inb-report__row">
                  <Mark id="facebook" size={20} />
                  <span className="inb-report__cell"><strong>{num(fb.pageViews28)}</strong><small>page views</small></span>
                  <span className="inb-report__cell"><strong>{num(fb.engagements28)}</strong><small>engagements</small></span>
                  <span className="inb-report__cell"><strong>{num(fb.posts.length)}</strong><small>recent posts</small></span>
                  <span className="inb-report__cell"><strong>+{num(fb.newFollowers28)}</strong><small>followers</small></span>
                </div>
              )}
            </div>
            <div className="hstack" style={{ marginTop: '0.75rem' }}>
              <span className="chip chip--white">{num(items.filter((i) => i.kind === 'DM').length)} DM threads</span>
              <span className="chip chip--white">{num(items.filter((i) => i.kind === 'Comment').length)} comments</span>
              <span className="chip chip--white">{num(items.filter((i) => i.kind === 'Mention').length)} tagged posts</span>
              {meta.data.warnings?.length > 0 && <span className="chip chip--yellow" title={meta.data.warnings.join('\n')}>{meta.data.warnings.length} Meta warning{meta.data.warnings.length === 1 ? '' : 's'}</span>}
            </div>
          </Panel>
        ) : (
          <Panel tone="beige" title="Monthly social report" sub={MONTHLY_SOCIAL.period}>
            <div className="inb-report">
              {MONTHLY_SOCIAL.perPlatform.map((p) => (
                <div key={p.platform} className="inb-report__row">
                  <Mark id={p.platform} size={20} />
                  <span className="inb-report__cell"><strong>{num(p.followers)}</strong><small>followers</small></span>
                  <span className="inb-report__cell"><strong>{num(p.reach)}</strong><small>reach</small></span>
                  <span className="inb-report__cell"><strong>{pct(p.engagement)}</strong><small>eng.</small></span>
                  <span className="inb-report__cell"><strong>{p.dms}</strong><small>DMs</small></span>
                </div>
              ))}
            </div>
            <div className="hstack" style={{ marginTop: '0.75rem' }}>
              <span className={`chip ${MONTHLY_SOCIAL.cadence.planned >= MONTHLY_SOCIAL.cadence.target ? 'chip--green' : 'chip--yellow'}`}>Cadence {MONTHLY_SOCIAL.cadence.planned}/{MONTHLY_SOCIAL.cadence.target}</span>
              <span className={`chip ${MONTHLY_SOCIAL.slaHitRate >= 0.9 ? 'chip--green' : 'chip--coral'}`}>SLA hit {pct(MONTHLY_SOCIAL.slaHitRate, 0)}</span>
              <span className="chip chip--white">Top post: {MONTHLY_SOCIAL.topPost.title} · {num(MONTHLY_SOCIAL.topPost.reach)}</span>
            </div>
          </Panel>
        )}
      </div>

      {live && recentPosts.length > 0 && (
        <Panel tone="white" title="Recent posts" sub="Live from Meta · reach and views are lifetime per post">
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Post</th><th>Type</th><th>Posted</th><th className="num">Reach</th><th className="num">Views</th><th className="num">Likes</th><th className="num">Comments</th><th className="num">Saves</th><th className="num">Shares</th><th /></tr></thead>
              <tbody>
                {recentPosts.map((p) => (
                  <tr key={p.id}>
                    <td style={{ whiteSpace: 'normal', minWidth: 240 }}>
                      <span className="hstack" style={{ flexWrap: 'nowrap' }}>
                        <Mark id={p.platform} size={22} />
                        {p.thumb && <img className="inb-thumb" src={p.thumb} alt="" />}
                        <span>{p.title}</span>
                      </span>
                    </td>
                    <td><span className="chip chip--white">{p.type ?? 'Post'}</span></td>
                    <td className="muted">{new Date(p.at).toLocaleDateString([], { month: 'short', day: 'numeric' })}</td>
                    <td className="num">{p.reach != null ? num(p.reach) : '—'}</td>
                    <td className="num">{p.views != null ? num(p.views) : '—'}</td>
                    <td className="num">{num(p.likes ?? 0)}</td>
                    <td className="num">{num(p.comments ?? 0)}</td>
                    <td className="num">{p.saved != null ? num(p.saved) : '—'}</td>
                    <td className="num">{p.shares != null ? num(p.shares) : '—'}</td>
                    <td className="num"><a className="btn btn--light btn--sm" href={p.permalink} target="_blank" rel="noreferrer">Open</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <Panel tone="white" title="Trend research log" sub="Filled every two weeks by the VA" action={<span className={`chip ${lastTrend && (Date.now() - new Date(lastTrend)) / 86400000 > 14 ? 'chip--yellow' : 'chip--green'}`}>Last entry {lastTrend}</span>}>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Date</th><th>Platform</th><th>Trend</th><th>How we could use it</th><th>Property</th><th /></tr></thead>
            <tbody>
              {TRENDS.map((t) => (
                <tr key={t.id}>
                  <td>{t.date}</td>
                  <td><span className="hstack"><Mark id={t.platform} size={20} /> {PLATFORM[t.platform].label}</span></td>
                  <td style={{ whiteSpace: 'normal' }}>{t.trend}</td>
                  <td style={{ whiteSpace: 'normal' }} className="muted">{t.use}</td>
                  <td><span className="chip chip--ghost">{t.property}</span></td>
                  <td className="num"><Link to="/pms/social" className="btn btn--light btn--sm">Promote to calendar</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

export default SocialInbox;
