import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Icon from '../../components/pms/Icon/Icon';
import Panel from '../../components/pms/Panel/Panel';
import EmailPreview, { EmailFrame, useCampaignPreview } from '../../components/pms/EmailPreview/EmailPreview';
import { useAuth } from '../../context/AuthContext';
import { useSocialPosts, decidePost, awaitingApproval } from '../../data/socialStore';
import { useEmailApprovals, decideEmail, awaitingEmailApproval } from '../../data/emailApprovalStore';
import { useDirectEmails, asCampaign } from '../../data/directEmailStore';
import { useKlaviyo } from '../../services/klaviyo';
import { CAMPAIGN_STATUS } from '../../data/klaviyo';
import { PLATFORM, FORMATS, CHECKLIST_BRAND } from '../../data/social';
import { PROPERTIES } from '../../data/pms';
import { memberFor } from '../../data/team';
import { thumbUrl } from '../../services/media';
import { fmtTime12 } from '../../utils/dates';
import { fmtPostWhen } from '../../utils/zones';
import { fmtShort } from '../../utils/format';
import './Approvals.css';

const CONTENT_KIND = 'Content post';
const EMAIL_KIND = 'Email campaign';
const homeName = (id) => PROPERTIES.find((p) => p.id === id)?.name ?? 'Nirvana Stays';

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

/** A Klaviyo campaign Sean sent for a go-ahead, shaped like the other queue items. */
function emailItem(r, campaign) {
  const sent = r.requestedAt;
  const ageHours = sent ? Math.max(0, Math.round((Date.now() - sent.getTime()) / 36e5)) : 0;
  const sendTime = campaign?.sendTime ? new Date(campaign.sendTime) : r.sendTime;
  const kStatus = campaign?.status ?? r.klaviyoStatus;
  const direct = r.source === 'direct';
  const recommendation = direct
    ? (!campaign ? 'Sean deleted this email from the Email marketing page. Decline to clear it from the queue.'
      : !campaign.html?.trim() ? 'No HTML pasted yet. Ask Sean to paste the email before you decide.'
        : 'Read the email below. Approve and Sean sends it from Gmail; decline with a note and he fixes it.')
    : kStatus === 'scheduled'
    ? 'Already scheduled in Klaviyo: it goes out at that time whatever you decide here, so decline fast if it should not.'
    : !r.messageId ? 'The campaign has no email content in Klaviyo yet. Ask Sean to finish the design before approving.'
      : 'Read the email below. Approve and Sean schedules it in Klaviyo; decline with a note and he fixes it.';
  return {
    id: `email-${r.id}`,
    kind: EMAIL_KIND,
    property: homeName(r.property),
    ref: r.audience ? `To ${r.audience}` : direct ? 'Direct email · Gmail' : 'Klaviyo campaign',
    title: r.subject,
    requestedBy: r.requestedBy,
    ageHours,
    age: `${ageHours}h`,
    urgent: Boolean(sendTime) && sendTime.getTime() - Date.now() < 24 * 36e5,
    recommendation,
    email: r,
    campaign: campaign ?? null,
    sendTime,
    kStatus,
    direct,
  };
}

/** The campaign the preview shows: the live row, or the request's own copy of it. */
const fallbackCampaign = (item) => ({ id: item.email.campaignId, source: item.email.source, directEmailId: item.email.directEmailId, messageId: item.email.messageId, subject: item.email.subject, status: item.kStatus, from: item.email.from, audience: item.email.audience, preview: item.email.preview, sendTime: item.sendTime, html: '' });

function EmailDetail({ item, live, onFull }) {
  const { email: r, campaign, sendTime, kStatus, direct } = item;
  const c = campaign ?? fallbackCampaign(item);
  const state = useCampaignPreview(c, live);
  const st = !direct && kStatus ? (CAMPAIGN_STATUS[kStatus] ?? { label: kStatus, tone: 'white' }) : null;
  return (
    <div className="apr-content">
      <dl className="facts">
        <div style={{ display: 'contents' }}><dt>Goes out</dt><dd>{direct ? (campaign?.status === 'sent' && sendTime ? `Sent from Gmail ${fmtShort(sendTime)}` : 'By hand from Gmail, once approved.') : sendTime ? fmtShort(sendTime) : 'Not scheduled yet. Sean sets the time in Klaviyo once approved.'}</dd></div>
        <div style={{ display: 'contents' }}><dt>To</dt><dd>{r.audience ?? 'No audience picked yet'}</dd></div>
        {(c.from ?? r.from) && <div style={{ display: 'contents' }}><dt>From</dt><dd>{c.from ?? r.from}</dd></div>}
        {(c.preview ?? r.preview) && <div style={{ display: 'contents' }}><dt>Preview text</dt><dd>{c.preview ?? r.preview}</dd></div>}
        <div style={{ display: 'contents' }}><dt>Home</dt><dd>{item.property}</dd></div>
        {direct && <div style={{ display: 'contents' }}><dt>Sent via</dt><dd>Gmail, pasted HTML{!campaign && <span className="chip chip--coral" style={{ marginLeft: '0.4rem' }}>Deleted</span>}</dd></div>}
        {st && <div style={{ display: 'contents' }}><dt>In Klaviyo</dt><dd><span className={`chip chip--${st.tone}`}>{st.label}</span>{!live && <span className="muted" style={{ marginLeft: '0.4rem' }}>as of the request</span>}</dd></div>}
      </dl>
      <div className="apr-content__caption">{r.note ? r.note : <span className="muted">Sean left no note with the request.</span>}</div>
      <div className="spread" style={{ marginTop: '0.4rem' }}>
        <span className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>The email</span>
        <button type="button" className="btn btn--sm btn--light" onClick={onFull}><Icon name="maximize" size={12} /> Full screen</button>
      </div>
      <EmailFrame campaign={c} live={live} state={state} className="email-prev__frame-wrap--inline" />
      {r.comments?.length > 0 && (
        <ul className="apr-content__comments">
          {r.comments.slice(-3).map((cm) => <li key={cm.id}><strong>{cm.author}</strong> {cm.text}</li>)}
        </ul>
      )}
      <Link to={direct ? `/pms/email-marketing?direct=${encodeURIComponent(r.directEmailId ?? '')}` : `/pms/email-marketing?campaign=${encodeURIComponent(r.campaignId)}`} className="link" style={{ fontSize: '0.74rem' }}>Open in Email marketing</Link>
    </div>
  );
}

function Approvals() {
  const { user } = useAuth();
  const me = memberFor(user);
  const posts = useSocialPosts();
  const emails = useEmailApprovals();
  const directs = useDirectEmails();
  const klaviyo = useKlaviyo();
  const klaviyoLive = klaviyo.status === 'live' && Boolean(klaviyo.data);
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState('waiting');
  const [type, setType] = useState(() => (params.get('type') === 'email' ? EMAIL_KIND : 'all'));
  const [selectedId, setSelectedId] = useState(() => params.get('item'));
  const [fullEmail, setFullEmail] = useState(null); // the email item open in the full-size drawer
  const [note, setNote] = useState('');

  const content = useMemo(() => awaitingApproval(posts).map(contentItem), [posts]);
  const emailItems = useMemo(() => awaitingEmailApproval(emails).map((r) => emailItem(r, r.source === 'direct'
    ? asCampaign(directs.find((d) => d.id === r.directEmailId))
    : klaviyoLive ? klaviyo.data.campaigns.find((c) => c.id === r.campaignId) : null)), [emails, directs, klaviyoLive, klaviyo.data]);
  const queue = useMemo(() => [...content, ...emailItems], [content, emailItems]);
  // Opened from an alert or a chat card: /pms/approvals?item=email-ID selects that item once, then the address is cleaned.
  useEffect(() => {
    if (params.get('item') || params.get('type')) setParams({}, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const waiting = useMemo(() => queue.filter((a) => type === 'all' || a.kind === type), [queue, type]);
  const decidedPosts = posts
    .filter((p) => p.approval)
    .sort((a, b) => b.approval.at - a.approval.at)
    .map((p) => ({ id: `post-${p.id}`, title: p.title, ref: `${PLATFORM[p.platform].label} ${FORMATS[p.format]?.label ?? p.format}`, kind: CONTENT_KIND, property: p.property.name, decision: p.approval.decision, by: p.approval.by, at: fmtWhen(p.approval.at), note: p.approval.note }));
  const decidedEmails = emails
    .filter((r) => r.approval && r.status !== 'withdrawn')
    .sort((a, b) => b.approval.at - a.approval.at)
    .map((r) => ({ id: `email-${r.id}`, title: r.subject, ref: r.audience ? `To ${r.audience}` : r.source === 'direct' ? 'Direct email · Gmail' : 'Klaviyo campaign', kind: EMAIL_KIND, property: homeName(r.property), decision: r.approval.decision, by: r.approval.by, at: fmtWhen(r.approval.at), note: r.approval.note }));
  const selected = queue.find((a) => a.id === selectedId) ?? waiting[0];

  const decide = (decision) => {
    if (selected.post) decidePost(selected.post.id, decision, note, me);
    else if (selected.email) decideEmail(selected.email.id, decision, note, me);
    setNote('');
    const next = waiting.find((a) => a.id !== selected.id);
    setSelectedId(next?.id ?? null);
  };

  const openCount = queue.length;
  const over24 = queue.filter((a) => a.ageHours >= 24).length;
  const over72 = queue.filter((a) => a.ageHours >= 72).length;
  const soon = queue.filter((a) => a.urgent).length;
  const weekAgo = Date.now() - 7 * 864e5;
  const decidedWeek = posts.filter((p) => p.approval && p.approval.at.getTime() >= weekAgo).length + emails.filter((r) => r.approval && r.status !== 'withdrawn' && r.approval.at.getTime() >= weekAgo).length;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Approvals</h1>
          <p className="page-head__lede">Sean&apos;s posts and email campaigns waiting for your go-ahead, oldest first. Amber after 24 hours, red after 72. Nothing here is sample: an empty queue means nothing is waiting.</p>
        </div>
        <div className="page-head__tools">
          <div className="seg">
            <button type="button" className={`seg__btn ${tab === 'waiting' ? 'is-active' : ''}`} onClick={() => setTab('waiting')}>Waiting ({waiting.length})</button>
            <button type="button" className={`seg__btn ${tab === 'decided' ? 'is-active' : ''}`} onClick={() => setTab('decided')}>Decided</button>
          </div>
        </div>
      </div>

      <div className="grid-4">
        <Panel tone="yellow" shape="cross"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Waiting for you</div><div className="stat__value">{openCount}</div><div className="panel__sub">{content.length} post{content.length === 1 ? '' : 's'}, {emailItems.length} email{emailItems.length === 1 ? '' : 's'}</div></Panel>
        <Panel tone="coral" shape="triangle"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Over 24h / 72h</div><div className="stat__value">{over24} <small>/ {over72}</small></div><div className="panel__sub">waiting too long</div></Panel>
        <Panel tone="blue" shape="star"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Goes out within 24h</div><div className="stat__value">{soon}</div><div className="panel__sub">decide these first</div></Panel>
        <Panel tone="green" shape="heart"><div className="eyebrow" style={{ color: 'var(--cc-text-2)' }}>Decided this week</div><div className="stat__value">{decidedWeek}</div><div className="panel__sub">{decidedPosts.length + decidedEmails.length} all time</div></Panel>
      </div>

      {tab === 'waiting' ? (
        <div className={`apr-split ${selected?.email ? 'apr-split--email' : ''}`}>
          <div>
            <div className="section-head">
              <h2>Queue</h2>
              <select className="input select" style={{ width: 'auto', padding: '0.3rem 2rem 0.3rem 0.8rem', fontSize: '0.74rem' }} value={type} onChange={(e) => setType(e.target.value)} aria-label="Filter by type">
                <option value="all">All types</option>
                <option value={CONTENT_KIND}>{CONTENT_KIND}</option>
                <option value={EMAIL_KIND}>{EMAIL_KIND}</option>
              </select>
            </div>
            <ul className="rows">
              {waiting.map((a) => (
                <li key={a.id}>
                  <button type="button" className={`row ${selected?.id === a.id ? 'is-selected' : ''}`} onClick={() => setSelectedId(a.id)}>
                    <span className={`row__icon ${a.post ? `row__icon--${PLATFORM[a.post.platform].tone}` : 'row__icon--yellow'}`}><Icon name={a.post ? PLATFORM[a.post.platform].icon : 'mail'} size={15} /></span>
                    <span className="row__main">
                      <span className="row__title">{a.title}</span>
                      <span className="row__meta">{a.kind} · {a.property} · {a.ref} · {a.requestedBy}</span>
                    </span>
                    <span className="row__side">{ageChip(a.ageHours)}</span>
                  </button>
                </li>
              ))}
              {waiting.length === 0 && <li className="empty">Queue is clear. Nothing is waiting for you.</li>}
            </ul>
          </div>

          <div>
            <div className="section-head"><h2>Decision details</h2></div>
            {selected ? (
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
                  {selected.urgent && <span className="chip chip--yellow">Goes out within 24h</span>}
                  {ageChip(selected.ageHours)}
                </div>
                {selected.post ? (
                  <>
                    <ContentDetail post={selected.post} />
                    <dl className="facts" style={{ marginTop: '0.6rem' }}><div style={{ display: 'contents' }}><dt>Recommendation</dt><dd>{selected.recommendation}</dd></div></dl>
                  </>
                ) : (
                  <>
                    <EmailDetail item={selected} live={klaviyoLive} onFull={() => setFullEmail(selected)} />
                    <dl className="facts" style={{ marginTop: '0.6rem' }}><div style={{ display: 'contents' }}><dt>Recommendation</dt><dd>{selected.recommendation}</dd></div></dl>
                  </>
                )}
                <div className="apr-detail__note">
                  <label className="eyebrow" htmlFor="apr-note" style={{ color: 'var(--cc-text-2)' }}>{selected.post ? 'Note for Sean (optional, stays on the post)' : 'Note for Sean (optional, stays on the request)'}</label>
                  <textarea id="apr-note" className="input apr-textarea" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why, in one line" />
                </div>
                <div className="apr-detail__actions">
                  <button type="button" className="btn btn--light btn--sm" onClick={() => decide('declined')}>Decline</button>
                  <button type="button" className="btn btn--sm" onClick={() => decide('approved')}>{selected.post ? 'Approve and schedule' : 'Approve the send'}</button>
                </div>
              </Panel>
            ) : (
              <Panel tone="beige"><div className="empty">{queue.length ? 'Pick an item from the queue.' : 'Nothing is waiting for a decision.'}</div></Panel>
            )}
            <p className="apr-footnote">Every decision is logged with who, when and why, and linked back to the record that raised it. Content and email decisions also post to #marketing. Klaviyo stays read only: an approved campaign is scheduled there by Sean, and an approved direct email is sent by him from Gmail. Nothing is approved on your behalf.</p>
          </div>
        </div>
      ) : (
        <Panel tone="white" flush>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Item</th><th>Type</th><th>Property</th><th>Decision</th><th>By</th><th>When</th><th>Note</th></tr></thead>
              <tbody>
                {[...decidedPosts, ...decidedEmails].map((a) => (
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
                {decidedPosts.length + decidedEmails.length === 0 && <tr><td colSpan={7} className="empty">No decisions yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      {fullEmail && <EmailPreview campaign={fullEmail.campaign ?? fallbackCampaign(fullEmail)} live={klaviyoLive} fullscreen onClose={() => setFullEmail(null)} />}
    </div>
  );
}

export default Approvals;
