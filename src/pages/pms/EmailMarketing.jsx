import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Panel from '../../components/pms/Panel/Panel';
import Icon from '../../components/pms/Icon/Icon';
import EmailPreview, { EmailFrame, EditableFrame, useCampaignPreview, CopyHtmlButton } from '../../components/pms/EmailPreview/EmailPreview';
import { useAuth } from '../../context/AuthContext';
import { useKlaviyo } from '../../services/klaviyo';
import { EMAIL_STATS, DELIVERABILITY_LIMITS, CAMPAIGN_STATUS } from '../../data/klaviyo';
import { useEmailApprovals, approvalForCampaign, requestEmailApproval, withdrawEmailRequest, undoEmailDecision, syncEmailApproval } from '../../data/emailApprovalStore';
import { useDirectEmails, addDirectEmail, updateDirectEmail, removeDirectEmail, markDirectEmailSent, unmarkDirectEmailSent, asCampaign, isDirectCampaignId } from '../../data/directEmailStore';
import { memberFor } from '../../data/team';
import { isCeo } from '../../data/roles';
import { TOPICS } from '../../data/newsletter';
import { useDigests } from '../../data/newsletterStore';
import { useIdeas, addIdea, toggleIdea, removeIdea, ideaToTask } from '../../data/ideaStore';
import { PROPERTIES } from '../../data/pms';
import { ago, num, pct, fmtShort } from '../../utils/format';
import { addDays, startOfWeek } from '../../utils/dates';
import './EmailMarketing.css';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const OPEN_FLOOR = EMAIL_STATS.openFloor;

/** The go-ahead state of a campaign, from the emailApprovals store. */
const APR_STATE = {
  review: { label: 'Waiting for a CEO', tone: 'yellow' },
  approved: { label: 'Approved', tone: 'green' },
  declined: { label: 'Declined', tone: 'coral' },
};
const FLOW_STATUS = { live: { label: 'Live', tone: 'green' }, manual: { label: 'Manual', tone: 'yellow' }, draft: { label: 'Draft', tone: 'white' } };
const NOTE_TONES = ['yellow', 'pink', 'blue', 'green', 'lilac'];

/** The shape of the live snapshot with nothing in it, for when Klaviyo is off: every number reads "—". */
const EMPTY_SNAPSHOT = {
  listSize: null,
  totals30: { recipients: null, delivered: null, openRate: null, clickRate: null, unsubRate: null, bounceRate: null, spamRate: null, newSubscribers: null, unsubscribes: null, campaignsSent: null },
  campaigns: [],
  flows: [],
  lists: [],
  segments: [],
};

function SourceChip({ k }) {
  if (k.status === 'live') {
    return <span className="chip chip--green" title={k.note || (k.fetchedAt ? `Klaviyo, fetched ${k.fetchedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Klaviyo')}><span className="dot dot--live" /> Live{k.note ? ' · stale' : ''}</span>;
  }
  if (k.status === 'loading' || k.status === 'idle') return <span className="chip chip--white">Loading…</span>;
  return <span className="chip chip--yellow" title={k.note || 'Needs a Klaviyo private key'}>Not connected</span>;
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

const guessHome = (c) => (/a22|altitude/i.test(c.audience ?? '') ? 'a22' : /samaya|sedona/i.test(c.audience ?? '') ? 'samaya' : '');

/** The approval state of one campaign, in the campaigns table. */
function ApprovalCell({ campaign, record, canRequest, onRequest }) {
  if (record) {
    const st = APR_STATE[record.status];
    return (
      <span className="email-mk__apr">
        <span className={`chip chip--${st.tone}`}>{record.status === 'review' ? st.label : `${st.label} by ${record.approval?.by}`}</span>
        <span className="muted">{record.status === 'review' ? `${record.requestedBy} · ${ago(record.requestedAt)} ago` : `${ago(record.approval?.at)} ago${record.approval?.note ? ` · “${record.approval.note}”` : ''}`}</span>
      </span>
    );
  }
  if (campaign.status === 'sent' || campaign.status === 'sending' || campaign.status === 'cancelled') return <span className="muted">—</span>;
  const ask = canRequest ? <button type="button" className="btn btn--sm btn--light" onClick={(e) => { e.stopPropagation(); onRequest(); }}>Send for approval</button> : null;
  if (campaign.status === 'scheduled') {
    return <span className="email-mk__apr"><span className="chip chip--coral">Scheduled, not approved</span>{ask ?? <span className="muted">No go-ahead on record</span>}</span>;
  }
  return ask ?? <span className="muted">Not requested</span>;
}

/** The block at the top of the preview drawer: the request form for Sean, the state and the decisions for everyone. */
function ApprovalBlock({ campaign, record, me, ceo }) {
  const [note, setNote] = useState('');
  const [property, setProperty] = useState(() => guessHome(campaign));
  const [again, setAgain] = useState(false);
  const canRequest = Boolean(me) && !ceo && !['sent', 'sending', 'cancelled'].includes(campaign.status);
  const submit = (e) => {
    e.preventDefault();
    requestEmailApproval(campaign, { note, property, member: me });
    setNote('');
    setAgain(false);
  };
  const form = canRequest && (
    <form className="email-mk__apr-form" onSubmit={submit}>
      <div className="eyebrow">{record ? 'Send it again' : 'Ask Yash or Khush for a go-ahead'}</div>
      <div className="email-mk__apr-row">
        <textarea className="input email-mk__apr-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why this send: the offer, who it goes to, what you expect. The reviewer reads this first." aria-label="Note for the reviewer" />
        <select className="input" value={property} onChange={(e) => setProperty(e.target.value)} aria-label="Home">
          <option value="">Nirvana Stays</option>
          {PROPERTIES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>
      <div className="email-mk__apr-actions">
        <span className="muted">{campaign.source === 'direct' ? 'Sent by hand from Gmail once it is approved.' : campaign.sendTime ? `Planned in Klaviyo for ${fmtShort(new Date(campaign.sendTime))}.` : 'No send time yet: schedule it in Klaviyo once it is approved.'}</span>
        {campaign.status === 'scheduled' && <span className="chip chip--coral">Already scheduled in Klaviyo</span>}
        {record && <button type="button" className="btn btn--sm btn--ghost" onClick={() => setAgain(false)}>Cancel</button>}
        <button type="submit" className="btn btn--sm"><Icon name="send" size={12} /> Send for approval</button>
      </div>
    </form>
  );
  if (!record) {
    if (form) return form;
    return <p className="muted" style={{ margin: 0, fontSize: '0.78rem' }}>{['sent', 'sending', 'cancelled'].includes(campaign.status) ? 'This campaign is past the point of approval.' : 'Sean has not asked for a go-ahead on this one yet.'}</p>;
  }
  const st = APR_STATE[record.status];
  const mine = record.requestedById === me?.id;
  return (
    <>
      <div className="email-mk__apr-state">
        <div>
          <span className={`chip chip--${st.tone}`}>{record.status === 'review' ? st.label : `${st.label} by ${record.approval?.by}`}</span>
          <p>{record.status === 'review'
            ? `${record.requestedBy} asked ${ago(record.requestedAt)} ago${record.note ? `: “${record.note}”` : '.'}`
            : `${record.approval?.by} ${record.status} it ${ago(record.approval?.at)} ago${record.approval?.note ? `: “${record.approval.note}”` : '.'}`}</p>
          {record.status === 'approved' && campaign.status === 'draft' && <p className="muted">{campaign.source === 'direct' ? 'Approved. Copy it for Gmail, send it, then mark it sent.' : 'Approved. Schedule it in Klaviyo; it is still a draft there.'}</p>}
          {record.status === 'declined' && !ceo && !again && <p className="muted">{campaign.source === 'direct' ? 'Fix the HTML, then send it again.' : 'Fix the email in Klaviyo, then send it again.'}</p>}
        </div>
        <div className="hstack">
          {record.status === 'review' && ceo && <Link to={`/pms/approvals?item=email-${record.id}`} className="btn btn--sm">Decide in Approvals</Link>}
          {record.status === 'review' && mine && <button type="button" className="btn btn--sm btn--light" onClick={() => withdrawEmailRequest(record.id, me)}>Withdraw</button>}
          {record.status !== 'review' && ceo && record.approval?.byId === me?.id && <button type="button" className="btn btn--sm btn--light" onClick={() => undoEmailDecision(record.id, me)}>Undo my decision</button>}
          {record.status === 'declined' && canRequest && !again && <button type="button" className="btn btn--sm" onClick={() => setAgain(true)}>Send again</button>}
        </div>
      </div>
      {again && <div style={{ marginTop: '0.7rem' }}>{form}</div>}
    </>
  );
}

const DIRECT_STATUS = { draft: { label: 'Draft', tone: 'white' }, sent: { label: 'Sent', tone: 'green' } };

/** A blank email to write into when there is nothing pasted yet. */
const BLANK_EMAIL = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Email</title></head>
<body style="margin:0;padding:32px 16px;background:#f4f1ea;font-family:Georgia,'Times New Roman',serif;color:#141414;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
    <table role="presentation" width="560" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:12px;">
      <tr><td style="padding:36px 40px 8px;font-size:24px;line-height:1.25;">Hi there,</td></tr>
      <tr><td style="padding:8px 40px;font-size:16px;line-height:1.55;">Write the email here. Click into any line and type; the design stays as it is.</td></tr>
      <tr><td style="padding:16px 40px 36px;font-size:16px;line-height:1.55;">Sean<br>Nirvana Stays</td></tr>
    </table>
  </td></tr></table>
</body></html>`;

/** Form state that re-renders at most every 350 ms: the preview iframe is heavy to reload on each keystroke. */
function useDebounced(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/**
 * Write or edit a direct email. Two ways in: click into the rendered email and type (Visual), or
 * work on the pasted HTML (HTML). Saves as a whole on Save; existing emails keep their approval.
 */
function DirectEmailEditor({ email, me, onClose }) {
  const [form, setForm] = useState(() => ({ subject: email?.subject ?? '', to: email?.to ?? '', from: email?.from ?? '', preview: email?.preview ?? '', property: email?.property ?? '', html: email?.html ?? '' }));
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const [mode, setMode] = useState(() => (email?.html?.trim() ? 'visual' : 'html'));
  const [seed, setSeed] = useState(0); // bump to reload the visual frame from the current HTML
  const toVisual = () => { setForm((f) => (f.html.trim() ? f : { ...f, html: BLANK_EMAIL })); setSeed((n) => n + 1); setMode('visual'); };
  const onVisualChange = useCallback((html) => setForm((f) => ({ ...f, html })), []);
  const html = useDebounced(form.html);
  const previewCampaign = useMemo(() => ({ source: 'direct', subject: form.subject || 'Untitled email', html }), [form.subject, html]);
  const state = useCampaignPreview(previewCampaign, false);
  const save = (e) => {
    e.preventDefault();
    if (email) updateDirectEmail(email.id, { ...form, property: form.property || null });
    else addDirectEmail({ ...form, member: me });
    onClose();
  };
  return (
    <>
      <button type="button" className="drawer-scrim" aria-label="Close" onClick={onClose} />
      <aside className="drawer email-mk__editor" aria-label={email ? 'Edit direct email' : 'New direct email'}>
        <form onSubmit={save} style={{ display: 'contents' }}>
          <div className="drawer__head">
            <div>
              <div className="eyebrow">Direct email · Gmail</div>
              <h2 className="drawer__title">{email ? 'Edit the email' : 'New direct email'}</h2>
            </div>
            <button type="button" className="btn btn--icon btn--light" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
          </div>
          <div className="drawer__body">
            <div className="email-mk__editor-grid">
              <div className="field field--wide"><label htmlFor="de-subject">Subject</label><input id="de-subject" className="input" value={form.subject} onChange={set('subject')} placeholder="e.g. January at Altitude 22: three weekends left" required /></div>
              <div className="field"><label htmlFor="de-to">To (who gets it)</label><input id="de-to" className="input" value={form.to} onChange={set('to')} placeholder="e.g. 14 past guests who asked about winter" /></div>
              <div className="field"><label htmlFor="de-from">From</label><input id="de-from" className="input" value={form.from} onChange={set('from')} placeholder="e.g. Sean at Nirvana Stays" /></div>
              <div className="field"><label htmlFor="de-preview">Preview text</label><input id="de-preview" className="input" value={form.preview} onChange={set('preview')} placeholder="The line under the subject in the inbox" /></div>
              <div className="field"><label htmlFor="de-home">Home</label>
                <select id="de-home" className="input" value={form.property} onChange={set('property')}>
                  <option value="">Nirvana Stays</option>
                  {PROPERTIES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
            </div>
            <div className="email-mk__editor-preview">
              <div className="spread">
                <span className="eyebrow">{mode === 'visual' ? 'The email · click into it and type' : 'HTML'}</span>
                <div className="seg">
                  <button type="button" className={`seg__btn ${mode === 'visual' ? 'is-active' : ''}`} onClick={toVisual}>Visual</button>
                  <button type="button" className={`seg__btn ${mode === 'html' ? 'is-active' : ''}`} onClick={() => setMode('html')}>HTML</button>
                </div>
              </div>
              {mode === 'visual' ? (
                <>
                  <div className="email-prev__frame-wrap is-desktop">
                    <EditableFrame html={form.html} seed={seed} title={`Edit ${form.subject || 'the email'}`} onChange={onVisualChange} />
                  </div>
                  <p className="email-mk__editor-hint">Words, prices and dates change here; the layout, images and links stay as they are. Switch to HTML to change those, or to paste a new email.</p>
                </>
              ) : (
                <>
                  <textarea id="de-html" className="input email-mk__html" value={form.html} onChange={set('html')} placeholder="Paste the email's HTML here. It renders below exactly as it will in the inbox." spellCheck={false} aria-label="HTML" />
                  <p className="email-mk__editor-hint">Full documents and fragments both work. The preview is sandboxed: no scripts run.</p>
                  <span className="eyebrow">Preview</span>
                  <EmailFrame campaign={previewCampaign} live={false} state={state} />
                </>
              )}
            </div>
          </div>
          <div className="drawer__foot">
            <button type="button" className="btn btn--light" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn" disabled={!form.subject.trim()}>{email ? 'Save' : 'Add email'}</button>
          </div>
        </form>
      </aside>
    </>
  );
}

/** The targeted emails sent by hand from Gmail: list, state, approval, copy, mark sent. */
function DirectEmailsPanel({ emails, recordFor, me, ceo, onPreview, onEdit }) {
  const [arm, setArm] = useState(null); // id armed for delete
  useEffect(() => { if (!arm) return undefined; const t = setTimeout(() => setArm(null), 4000); return () => clearTimeout(t); }, [arm]);
  const canEdit = Boolean(me) && !ceo;
  return (
    <Panel
      tone="white"
      title="Direct emails"
      sub="Targeted emails sent by hand from Gmail, not Klaviyo. Paste the HTML so it can be previewed and approved before it goes out, then copy it into Gmail."
      action={canEdit ? <button type="button" className="btn btn--sm" onClick={() => onEdit(null)}><Icon name="plus" size={13} strokeWidth={2.4} /> New direct email</button> : null}
    >
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Email</th><th>Status</th><th>Approval</th><th>Updated</th><th /></tr></thead>
          <tbody>
            {emails.map((e) => {
              const c = asCampaign(e);
              const st = DIRECT_STATUS[e.status] ?? DIRECT_STATUS.draft;
              const rec = recordFor(c);
              return (
                <tr key={e.id} className="is-clickable" onClick={() => onPreview(c)} title="Preview the email">
                  <td>
                    <span className="email-mk__direct">
                      <span className="email-mk__subject">{e.subject}</span>
                      <span className="muted">{e.to ? `To ${e.to}` : 'No recipients noted'}{e.sentAt ? ` · sent ${fmtShort(e.sentAt)}` : ''}</span>
                    </span>
                  </td>
                  <td><span className={`chip chip--${st.tone}`}>{st.label}</span></td>
                  <td><ApprovalCell campaign={c} record={rec} canRequest={canEdit} onRequest={() => onPreview(c)} /></td>
                  <td className="muted">{e.updatedAt ? `${ago(e.updatedAt)} ago` : '—'}</td>
                  <td onClick={(ev) => ev.stopPropagation()}>
                    {canEdit && (
                      <span className="hstack" style={{ justifyContent: 'flex-end' }}>
                        <CopyHtmlButton html={e.html} className="btn btn--sm btn--ghost" />
                        <button type="button" className="btn btn--sm btn--light" onClick={() => onEdit(e)}><Icon name="edit" size={12} /> Edit</button>
                        {e.status === 'sent'
                          ? <button type="button" className="btn btn--sm btn--ghost" onClick={() => unmarkDirectEmailSent(e.id)}>Not sent</button>
                          : <button type="button" className="btn btn--sm btn--light" disabled={rec?.status !== 'approved'} title={rec?.status === 'approved' ? 'It went out from Gmail' : 'Needs a CEO go-ahead first'} onClick={() => markDirectEmailSent(e.id)}>Mark sent</button>}
                        <button type="button" className={`btn btn--sm ${arm === e.id ? '' : 'btn--ghost'}`} onClick={() => (arm === e.id ? removeDirectEmail(e.id) : setArm(e.id))}>{arm === e.id ? 'Really delete' : 'Delete'}</button>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
            {emails.length === 0 && <tr><td colSpan={5} className="empty">{canEdit ? 'No direct emails yet. Paste the next one before it goes out.' : 'No direct emails yet.'}</td></tr>}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/** Sean's email marketing page: Klaviyo numbers, read only, plus the ideas board. */
function EmailMarketing() {
  const k = useKlaviyo();
  const { user } = useAuth();
  const me = memberFor(user);
  const ceo = isCeo(user);
  const approvals = useEmailApprovals();
  const directs = useDirectEmails();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState('all');
  const [preview, setPreview] = useState(null); // the campaign (Klaviyo or direct) whose email is open
  const [editing, setEditing] = useState(undefined); // undefined closed, null new, or the direct email being edited
  const live = k.status === 'live' && k.data;
  const snap = live ? k.data : EMPTY_SNAPSHOT;
  const t = snap.totals30;
  const recordFor = (c) => approvalForCampaign(approvals, c.id);
  const waitingCount = approvals.filter((r) => r.status === 'review').length;

  // Keep open and approved requests in step with Klaviyo (subject edits, a send time set after approval).
  useEffect(() => {
    if (!live) return;
    approvals.filter((r) => r.source !== 'direct' && (r.status === 'review' || r.status === 'approved')).forEach((r) => {
      const c = snap.campaigns.find((x) => x.id === r.campaignId);
      if (c) syncEmailApproval(r.id, c);
    });
  }, [live, snap, approvals]);

  // /pms/email-marketing?campaign=ID opens that campaign's preview (alerts and chat cards link here).
  const wanted = params.get('campaign');
  const wantedDirect = params.get('direct');
  useEffect(() => {
    if (!wanted && !wantedDirect) return;
    const c = wantedDirect ? asCampaign(directs.find((d) => d.id === wantedDirect)) : snap.campaigns.find((x) => x.id === wanted);
    if (c) { setPreview(c); setParams({}, { replace: true }); }
  }, [wanted, wantedDirect, snap, directs, setParams]);
  // The open preview follows the record it shows (a direct email edited, a Klaviyo campaign refreshed).
  const previewNow = preview
    ? (isDirectCampaignId(preview.id) ? asCampaign(directs.find((d) => d.id === preview.directEmailId)) : snap.campaigns.find((c) => c.id === preview.id)) ?? preview
    : null;

  const campaigns = snap.campaigns.filter((c) => (filter === 'all' ? true : filter === 'waiting' ? recordFor(c)?.status === 'review' : c.status === filter));
  const flows = snap.flows;
  const flagged = flows.filter((f) => f.status === 'live' && f.recipients > 0 && f.openRate != null && f.openRate < OPEN_FLOOR);
  const flowSends = flows.reduce((s, f) => s + (f.recipients ?? 0), 0);
  const healthy = t.openRate == null || t.openRate >= OPEN_FLOOR;
  const digests = useDigests();
  const ideas = digests.filter((d) => d.topics.includes('email') || d.topics.includes('direct')).slice(0, 3);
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
            Klaviyo, read only. Templates, campaigns and flows are built in Klaviyo; this page shows how they are doing and holds the ideas waiting to be built. No email goes out without a CEO go-ahead: open a Klaviyo draft or a pasted direct email and send it for approval, and it lands in the Approvals queue. Keep every send above the {pct(OPEN_FLOOR, 0)} open floor.
          </p>
        </div>
        <div className="page-head__tools">
          <SourceChip k={k} />
          {waitingCount > 0 && (ceo
            ? <Link to="/pms/approvals?type=email" className="chip chip--yellow">{waitingCount} email{waitingCount === 1 ? '' : 's'} waiting for you</Link>
            : <button type="button" className="chip chip--yellow" onClick={() => setFilter('waiting')}>{waitingCount} waiting for a CEO</button>)}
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
              {[['all', 'All'], ['waiting', 'Waiting'], ['sent', 'Sent'], ['scheduled', 'Scheduled'], ['draft', 'Drafts']].map(([key, l]) => (
                <button type="button" key={key} className={`seg__btn ${filter === key ? 'is-active' : ''}`} onClick={() => setFilter(key)}>{l}</button>
              ))}
            </div>
          }
        >
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Campaign</th><th>Status</th><th>Approval</th><th className="num">Sent to</th><th className="num">Open</th><th className="num">Click</th><th className="num">Unsub</th></tr></thead>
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
                      <td><ApprovalCell campaign={c} record={recordFor(c)} canRequest={Boolean(me) && !ceo} onRequest={() => setPreview(c)} /></td>
                      <td className="num">{c.recipients != null ? num(c.recipients) : '—'}</td>
                      <td className={`num ${under ? 'email-mk__open-under' : ''}`}>{c.openRate != null ? pct(c.openRate, 0) : '—'}</td>
                      <td className="num">{c.clickRate != null ? pct(c.clickRate) : '—'}</td>
                      <td className="num">{c.unsubRate != null ? pct(c.unsubRate) : '—'}</td>
                    </tr>
                  );
                })}
                {campaigns.length === 0 && <tr><td colSpan={7} className="empty">{filter === 'waiting' ? 'Nothing is waiting for a go-ahead.' : live ? 'No campaigns in this state.' : 'Klaviyo is not connected: no campaigns to show.'}</td></tr>}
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

      <DirectEmailsPanel emails={directs} recordFor={recordFor} me={me} ceo={ceo} onPreview={setPreview} onEdit={setEditing} />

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
              {flows.length === 0 && <tr><td colSpan={7} className="empty">{live ? 'No flows in Klaviyo yet.' : 'Klaviyo is not connected.'}</td></tr>}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className={ceo ? '' : 'grid-split grid-split--wide'}>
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

        {!ceo && <Panel tone="white" title="Ideas from the newsletter" sub="Digests tagged Email or Direct bookings" action={<Link to="/pms/newsletter" className="link" style={{ fontSize: '0.74rem' }}>All digests</Link>}>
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
        </Panel>}
      </div>
      {previewNow && (
        <EmailPreview
          campaign={previewNow}
          live={Boolean(live)}
          onClose={() => setPreview(null)}
          onEdit={!ceo && me && isDirectCampaignId(previewNow.id) ? () => { const d = directs.find((x) => x.id === previewNow.directEmailId); if (d) { setPreview(null); setEditing(d); } } : null}
          panel={<ApprovalBlock campaign={previewNow} record={recordFor(previewNow)} me={me} ceo={ceo} />}
        />
      )}
      {editing !== undefined && <DirectEmailEditor email={editing} me={me} onClose={() => setEditing(undefined)} />}
    </div>
  );
}

export default EmailMarketing;
