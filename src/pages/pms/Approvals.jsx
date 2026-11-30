import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import { useAuth } from '../../context/AuthContext';
import { APPROVAL_QUEUE, APPROVAL_TYPES, DECIDED, approvalIcon } from '../../data/ops';
import { useSocialPosts, decidePost, awaitingApproval } from '../../data/socialStore';
import { PLATFORM, FORMATS, CHECKLIST_BRAND } from '../../data/social';
import { memberFor } from '../../data/team';
import { thumbUrl } from '../../services/media';
import { fmtTime12 } from '../../utils/dates';
import { fmtPostWhen } from '../../utils/zones';
import './Approvals.css';

const CONTENT_KIND = 'Content post';

function ageChip(hours) {
  if (hours >= 72) return <span className="chip chip--coral">{hours}h · over 72h</span>;
  if (hours >= 24) return <span className="chip chip--yellow">{hours}h · over 24h</span>;
  return <span className="chip chip--white">{hours}h</span>;
}

const fmtWhen = (d) => `${d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} · ${fmtTime12(d)}`;

/** A calendar post waiting for a CEO, shaped like the other queue items. */
function contentItem(p) {
  const sent = p.reviewAt ?? p.comments?.[p.comments.length - 1]?.at ?? null;
  const ageHours = sent ? Math.max(0, Math.round((Date.now() - sent.getTime()) / 36e5)) : 0;
  const checks = p.checks ?? {};
  const missing = CHECKLIST_BRAND.filter((c) => !checks[c.id] && (c.id !== 'ugc' || p.ugc)).map((c) => c.label.split(' (')[0]);
  return {
    id: `post-${p.id}`,
    kind: CONTENT_KIND,
    property: p.property.name,
    ref: `${PLATFORM[p.platform].label} ${FORMATS[p.format]?.label ?? p.format}`,
    title: p.title,
    requestedBy: p.owner,
    ageHours,
    age: `${ageHours}h`,
    urgent: p.start.getTime() - Date.now() < 24 * 36e5,
    recommendation: missing.length ? `Brand check not finished: ${missing.join(', ').toLowerCase()}.` : 'Brand check complete. Approve to schedule it.',
    post: p,
  };
}

function ContentDetail({ post }) {
  return (
    <div className="apr-content">
      <dl className="facts">
        <div style={{ display: 'contents' }}><dt>Goes out</dt><dd>{fmtPostWhen(post)}</dd></div>
        <div style={{ display: 'contents' }}><dt>Home</dt><dd>{post.property.name}</dd></div>
        {post.campaign && <div style={{ display: 'contents' }}><dt>Campaign</dt><dd>{post.campaign}</dd></div>}
        <div style={{ display: 'contents' }}><dt>Source</dt><dd>{post.ugc ? 'Guest content, permission required' : 'Own content'}</dd></div>
      </dl>
      <div className="apr-content__caption">{post.caption ? post.caption : <span className="muted">No caption written yet.</span>}</div>
      {post.media?.length > 0 && (
        <div className="apr-content__media">
          {post.media.slice(0, 4).map((m) => <img key={m.id} src={thumbUrl(m, 240, 180)} alt="" loading="lazy" />)}
        </div>
      )}
      {post.links?.length > 0 && (
        <div className="hstack" style={{ marginTop: '0.5rem' }}>
          {post.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="chip chip--white"><Icon name="link" size={10} /> {l.title}</a>)}
        </div>
      )}
      {post.comments?.length > 0 && (
        <ul className="apr-content__comments">
          {post.comments.slice(-3).map((c) => <li key={c.id}><strong>{c.author}</strong> {c.text}</li>)}
        </ul>
      )}
      <Link to="/pms/social" className="link" style={{ fontSize: '0.74rem' }}>Open in the calendar</Link>
    </div>
  );
}

function Approvals() {
  const { user } = useAuth();
  const me = memberFor(user);
  const posts = useSocialPosts();
  const [tab, setTab] = useState('waiting');
  const [type, setType] = useState('all');
  const [selectedId, setSelectedId] = useState(null);
  const [decisions, setDecisions] = useState({});
  const [note, setNote] = useState('');
  const [asking, setAsking] = useState(false);

  const content = useMemo(() => awaitingApproval(posts).map(contentItem), [posts]);
  const queue = useMemo(() => [...content, ...APPROVAL_QUEUE], [content]);
  const waiting = useMemo(() => queue.filter((a) => !decisions[a.id] && (type === 'all' || a.kind === type)), [queue, decisions, type]);
  const decidedNow = APPROVAL_QUEUE.filter((a) => decisions[a.id]).map((a) => ({ ...a, ...decisions[a.id] }));
  const decidedPosts = posts
    .filter((p) => p.approval)
    .sort((a, b) => b.approval.at - a.approval.at)
    .map((p) => ({ id: `post-${p.id}`, title: p.title, ref: `${PLATFORM[p.platform].label} ${FORMATS[p.format]?.label ?? p.format}`, kind: CONTENT_KIND, property: p.property.name, decision: p.approval.decision, by: p.approval.by, at: fmtWhen(p.approval.at), note: p.approval.note }));
  const selected = queue.find((a) => a.id === selectedId && !decisions[a.id]) ?? waiting[0];

  const decide = (decision) => {
    if (selected.post) {
      decidePost(selected.post.id, decision, note, me);
    } else {
      setDecisions((d) => ({ ...d, [selected.id]: { decision, by: user?.name ?? 'Yash', at: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), note } }));
    }
    setNote('');
    setAsking(false);
    const next = waiting.find((a) => a.id !== selected.id);
    setSelectedId(next?.id ?? null);
  };

  const openCount = queue.filter((a) => !decisions[a.id]).length;
  const over24 = queue.filter((a) => !decisions[a.id] && a.ageHours >= 24).length;
  const over72 = queue.filter((a) => !decisions[a.id] && a.ageHours >= 72).length;
  const pending = queue.filter((a) => !decisions[a.id]).reduce((s, a) => {
    const f = a.facts?.find((x) => x.label === 'Amount' || x.label === 'Budget');
    return s + (f ? parseInt(f.value.replace(/[^0-9]/g, ''), 10) || 0 : 0);
  }, 0);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Approvals</h1>
          <p className="page-head__lede">One queue for every decision the SOPs reserve for the owner, including Sean&apos;s posts waiting for a go-ahead. Amber after 24 hours, red after 72, and everything still open goes out in the 5 PM MST reminder.</p>
        </div>
        <div className="page-head__tools">
          <div className="seg">
            <button type="button" className={`seg__btn ${tab === 'waiting' ? 'is-active' : ''}`} onClick={() => setTab('waiting')}>Waiting ({waiting.length})</button>
            <button type="button" className={`seg__btn ${tab === 'decided' ? 'is-active' : ''}`} onClick={() => setTab('decided')}>Decided</button>
          </div>
        </div>
      </div>

      <div className="grid-4">
        <Panel tone="yellow" shape="cross"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Waiting for you</div><div className="stat__value">{openCount}</div><div className="panel__sub">{content.length} content post{content.length === 1 ? '' : 's'}, {openCount - content.length} operations</div></Panel>
        <Panel tone="coral" shape="triangle"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Over 24h / 72h</div><div className="stat__value">{over24} <small>/ {over72}</small></div><div className="panel__sub">in tonight&apos;s reminder</div></Panel>
        <Panel tone="blue" shape="star"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Amount pending</div><div className="stat__value">${pending.toLocaleString()}</div><div className="panel__sub">spend and budgets</div></Panel>
        <Panel tone="green" shape="heart"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Decided this week</div><div className="stat__value">{DECIDED.length + decidedNow.length + decidedPosts.length}</div><div className="panel__sub">median 9h to decision</div></Panel>
      </div>

      {tab === 'waiting' ? (
        <div className="apr-split">
          <div>
            <div className="section-head">
              <h2>Queue</h2>
              <select className="input select" style={{ width: 'auto', padding: '0.3rem 2rem 0.3rem 0.8rem', fontSize: '0.74rem' }} value={type} onChange={(e) => setType(e.target.value)} aria-label="Filter by type">
                <option value="all">All types</option>
                <option value={CONTENT_KIND}>{CONTENT_KIND}</option>
                {APPROVAL_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <ul className="rows">
              {waiting.map((a) => (
                <li key={a.id}>
                  <button type="button" className={`row ${selected?.id === a.id ? 'is-selected' : ''}`} onClick={() => setSelectedId(a.id)}>
                    <span className={`row__icon ${a.post ? `row__icon--${PLATFORM[a.post.platform].tone}` : ''}`}><Icon name={a.post ? PLATFORM[a.post.platform].icon : approvalIcon(a.kind)} size={15} /></span>
                    <span className="row__main">
                      <span className="row__title">{a.title}</span>
                      <span className="row__meta">{a.kind} · {a.property} · {a.ref} · {a.requestedBy}</span>
                    </span>
                    <span className="row__side">{ageChip(a.ageHours)}</span>
                  </button>
                </li>
              ))}
              {waiting.length === 0 && <li className="empty">Queue is clear.</li>}
            </ul>
          </div>

          <div>
            <div className="section-head"><h2>Decision details</h2></div>
            {selected && !decisions[selected.id] ? (
              <Panel tone="pink" className="apr-detail">
                <div className="spread" style={{ alignItems: 'flex-start' }}>
                  <div>
                    <div className="apr-detail__title">{selected.title}</div>
                    <div className="panel__sub">{selected.kind} · requested by {selected.requestedBy} · {selected.age} ago</div>
                  </div>
                  <span className="chip chip--white">{selected.ref}</span>
                </div>
                <div className="hstack" style={{ margin: '0.6rem 0 0.9rem' }}>
                  <span className="chip chip--ghost">{selected.property}</span>
                  {selected.urgent && <span className="chip chip--yellow">{selected.post ? 'Goes out within 24h' : 'Urgent'}</span>}
                  {ageChip(selected.ageHours)}
                </div>
                {selected.post ? (
                  <>
                    <ContentDetail post={selected.post} />
                    <dl className="facts" style={{ marginTop: '0.6rem' }}><div style={{ display: 'contents' }}><dt>Recommendation</dt><dd>{selected.recommendation}</dd></div></dl>
                  </>
                ) : (
                  <dl className="facts">
                    {(selected.facts ?? [{ label: 'Request', value: selected.title }]).map((f) => (
                      <div key={f.label} style={{ display: 'contents' }}><dt>{f.label}</dt><dd>{f.value}</dd></div>
                    ))}
                    {selected.recommendation && <div style={{ display: 'contents' }}><dt>Recommendation</dt><dd>{selected.recommendation}</dd></div>}
                  </dl>
                )}
                <div className="apr-detail__note">
                  <label className="eyebrow" htmlFor="apr-note" style={{ color: 'var(--cc-text-2)' }}>{asking ? 'Your question to the requester' : selected.post ? 'Note for Sean (optional, stays on the post)' : 'Decision note (optional, logged)'}</label>
                  <textarea id="apr-note" className="input apr-textarea" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={asking ? 'What do you need to know?' : 'Why, in one line'} />
                </div>
                <div className="apr-detail__actions">
                  {asking ? (
                    <>
                      <button type="button" className="btn btn--light btn--sm" onClick={() => setAsking(false)}>Cancel</button>
                      <button type="button" className="btn btn--sm" disabled={!note.trim()} onClick={() => { setAsking(false); setNote(''); }}>Send question</button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="btn btn--light btn--sm" onClick={() => decide('declined')}>Decline</button>
                      {!selected.post && <button type="button" className="btn btn--light btn--sm" onClick={() => setAsking(true)}>Ask a question</button>}
                      <button type="button" className="btn btn--sm" onClick={() => decide('approved')}>{selected.post ? 'Approve and schedule' : 'Approve'}</button>
                    </>
                  )}
                </div>
              </Panel>
            ) : (
              <Panel tone="beige"><div className="empty">Pick an item from the queue.</div></Panel>
            )}
            <p className="apr-footnote">Every decision is logged with who, when and why, and linked back to the record that raised it. Content decisions also post to #marketing. Nothing is approved on your behalf.</p>
          </div>
        </div>
      ) : (
        <Panel tone="white" flush>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Item</th><th>Type</th><th>Property</th><th>Decision</th><th>By</th><th>When</th><th>Note</th></tr></thead>
              <tbody>
                {[...decidedPosts, ...decidedNow.map((a) => ({ ...a, at: `Today ${a.at}` })), ...DECIDED].map((a) => (
                  <tr key={a.id}>
                    <td>{a.title}<span className="sub">{a.ref}</span></td>
                    <td>{a.kind}</td>
                    <td>{a.property}</td>
                    <td><span className={`chip ${a.decision === 'approved' ? 'chip--green' : 'chip--coral'}`}>{a.decision}</span></td>
                    <td>{a.by}</td>
                    <td>{a.at}</td>
                    <td style={{ whiteSpace: 'normal', minWidth: 220 }}>{a.note || <span className="muted">no note</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}

export default Approvals;
