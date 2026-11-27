import { useState } from 'react';
import { Link } from 'react-router-dom';
import Panel from '../../components/pms/Panel/Panel';
import Icon from '../../components/pms/Icon/Icon';
import { PLATFORM, PLATFORMS, ACCOUNT_STATS, TRENDS } from '../../data/social';
import { INBOX, UGC_PENDING, MONTHLY_SOCIAL } from '../../data/marketing';
import { ago, hoursSince, num, pct } from '../../utils/format';
import './SocialInbox.css';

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
  if (!item.open) return <span className="chip chip--ink">Replied</span>;
  const h = hoursSince(item.receivedAt);
  return <span className={`chip chip--${slaTone(h)}`}>{h >= 24 ? `${Math.round(h - 24)}h over SLA` : `${Math.round(24 - h)}h left`}</span>;
}

function Detail({ item, onReply, onEscalate, onUgc }) {
  const [text, setText] = useState('');
  const kindIcon = { DM: 'message', Comment: 'message', Mention: 'link', Reply: 'message' }[item.kind] ?? 'message';
  return (
    <Panel tone="pink" className="inb-detail">
      <div className="inb-detail__top">
        <div className="hstack">
          <Mark id={item.platform} size={32} />
          <div>
            <div className="inb-detail__author">{item.author}</div>
            <div className="panel__sub">{item.kind} · {item.property} · {ago(item.receivedAt)} ago</div>
          </div>
        </div>
        <SlaChip item={item} />
      </div>

      <div className="inb-thread">
        {item.thread.map((t, i) => (
          <div key={i} className={`inb-msg ${t.startsWith('Reply from') ? 'inb-msg--ours' : ''}`}>
            <span className="inb-msg__icon"><Icon name={t.startsWith('Reply from') ? 'send' : kindIcon} size={13} /></span>
            <span>{t}</span>
          </div>
        ))}
      </div>

      <div className="hstack" style={{ margin: '0.6rem 0' }}>
        <span className={`chip ${item.sentiment === 'negative' ? 'chip--coral' : item.sentiment === 'positive' ? 'chip--green' : 'chip--white'}`}>{item.sentiment}</span>
        {item.ugc && <span className="chip chip--yellow">UGC candidate</span>}
        {item.sentiment === 'negative' && <span className="chip chip--white">Escalate: negative feedback goes to the Owner</span>}
      </div>

      <textarea className="input inb-reply" rows={3} placeholder={`Reply to ${item.author} as a named host, warm and concise.`} value={text} onChange={(e) => setText(e.target.value)} disabled={!item.open} />
      <div className="inb-detail__actions">
        <button type="button" className="btn btn--light btn--sm"><Icon name="sparkle" size={13} /> Draft in brand tone</button>
        {item.ugc && <button type="button" className="btn btn--light btn--sm" onClick={() => onUgc(item)}>Request UGC permission</button>}
        <button type="button" className="btn btn--light btn--sm" onClick={() => onEscalate(item)}><Icon name="alert" size={13} /> Escalate to Owner</button>
        <button type="button" className="btn btn--sm" disabled={!item.open || !text.trim()} onClick={() => { onReply(item, text); setText(''); }}><Icon name="send" size={13} /> Send reply</button>
      </div>
    </Panel>
  );
}

function SocialInbox() {
  const [items, setItems] = useState(INBOX);
  const [selectedId, setSelectedId] = useState(INBOX[0].id);
  const [filter, setFilter] = useState('open');
  const [toast, setToast] = useState('');

  const open = items.filter((i) => i.open);
  const overSla = open.filter((i) => hoursSince(i.receivedAt) >= 24);
  const mentionsToday = items.filter((i) => i.kind === 'Mention' && hoursSince(i.receivedAt) < 24);
  const ugcPending = UGC_PENDING.filter((u) => u.status === 'Requested').length + open.filter((i) => i.ugc).length;

  const shown = items.filter((i) => (filter === 'open' ? i.open : filter === 'all' ? true : i.platform === filter));
  const selected = items.find((i) => i.id === selectedId) ?? shown[0];

  const flash = (msg) => { setToast(msg); setTimeout(() => setToast(''), 2500); };
  const reply = (item, text) => {
    setItems((xs) => xs.map((i) => (i.id === item.id ? { ...i, open: false, thread: [...i.thread, `Reply from Sean: ${text}`] } : i)));
    flash('Reply sent and logged against the 24h SLA.');
  };
  const escalate = (item) => flash(`Incident opened for ${item.author} on ${item.property}. Sean pinged on Slack.`);
  const ugc = (item) => flash(`Permission request sent to ${item.author}. UGC record is pending.`);
  const lastTrend = TRENDS.map((t) => t.date).sort().pop();

  return (
    <div className="page inb">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Social inbox</h1>
          <p className="page-head__lede">Comments, DMs and mentions from all five platforms in one list with a 24-hour reply SLA. Negative feedback escalates to Sean, UGC is reshared only with recorded permission.</p>
        </div>
        <div className="page-head__tools">
          <Link to="/pms/social" className="btn btn--light">Content calendar</Link>
          <button type="button" className="btn btn--icon btn--light" aria-label="Refresh"><Icon name="refresh" size={15} /></button>
        </div>
      </div>

      <div className="grid-4">
        <Panel tone="yellow" shape="cross"><div className="stat"><span className="stat__value">{open.length}</span><span className="stat__label">Open items</span></div></Panel>
        <Panel tone="coral" shape="triangle"><div className="stat"><span className="stat__value">{overSla.length}</span><span className="stat__label">Past the 24h SLA</span></div></Panel>
        <Panel tone="blue" shape="star"><div className="stat"><span className="stat__value">{ugcPending}</span><span className="stat__label">UGC permissions pending</span></div></Panel>
        <Panel tone="green" shape="heart"><div className="stat"><span className="stat__value">{mentionsToday.length}</span><span className="stat__label">Mentions today</span></div></Panel>
      </div>

      {toast && <div className="chip chip--ink chip--lg inb-toast" role="status">{toast}</div>}

      <div className="grid-split">
        <div>
          <div className="section-head">
            <h2>Conversations</h2>
            <div className="seg" style={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              {[['open', 'Open'], ['all', 'All'], ...PLATFORMS.map((p) => [p.id, p.label])].map(([k, l]) => (
                <button type="button" key={k} className={`seg__btn ${filter === k ? 'is-active' : ''}`} onClick={() => setFilter(k)}>{l}</button>
              ))}
            </div>
          </div>
          <ul className="rows">
            {shown.length === 0 && <li className="empty">Nothing here.</li>}
            {shown.map((i) => (
              <li key={i.id}>
                <button type="button" className={`row ${i.id === selected?.id ? 'is-selected' : ''}`} onClick={() => setSelectedId(i.id)}>
                  <Mark id={i.platform} size={34} />
                  <span className="row__main">
                    <span className="row__title">{i.author} <span className="muted" style={{ fontWeight: 400 }}>· {i.kind}</span></span>
                    <span className="row__meta">{i.snippet}</span>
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
          {selected && <Detail item={selected} onReply={reply} onEscalate={escalate} onUgc={ugc} />}
        </div>
      </div>

      <div className="grid-split grid-split--wide">
        <Panel tone="white" title="Accounts" sub="Daily snapshot per platform">
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Platform</th><th>Handle</th><th className="num">Followers</th><th className="num">30d</th><th className="num">Engagement</th><th className="num">Reach 7d</th></tr></thead>
              <tbody>
                {ACCOUNT_STATS.map((a) => (
                  <tr key={a.platform}>
                    <td><span className="hstack"><Mark id={a.platform} size={22} /> {PLATFORM[a.platform].label}</span></td>
                    <td className="muted">{a.handle}</td>
                    <td className="num">{num(a.followers)}</td>
                    <td className="num"><span className={`chip ${a.delta >= 0.03 ? 'chip--green' : 'chip--white'}`}>+{pct(a.delta)}</span></td>
                    <td className="num">{pct(a.engagement)}</td>
                    <td className="num">{num(a.reach7d)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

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
      </div>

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
