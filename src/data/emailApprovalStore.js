/**
 * Email campaign approvals.
 *
 * Klaviyo stays read only: campaigns are built there, and the SOPs say no
 * campaign goes out without a CEO go-ahead. The same goes for the targeted
 * HTML emails Sean sends by hand from Gmail (directEmailStore, source
 * 'direct'). Sean asks for that go-ahead from the Email marketing page; the request lives here (Firestore `emailApprovals`,
 * localStorage until Firebase answers) and shows in the CEO Approvals queue
 * next to the content posts. Yash or Khush approve or decline it with a note,
 * and Sean then schedules (or fixes) the campaign in Klaviyo.
 *
 * One open request per campaign at a time. A declined campaign can be sent
 * again: that makes a new record and the old one stays in the Decided list.
 * Requests and decisions also post a system line in #marketing.
 *
 *   { id, campaignId, source: 'klaviyo' | 'direct', directEmailId, messageId,
 *     subject, preview, from, audience, sendTime,
 *     property, note, requestedBy, requestedById, requestedAt,
 *     status: 'review' | 'approved' | 'declined' | 'withdrawn',
 *     approval: { decision, by, byId, at, note } | null, comments: [] }
 */
import { createStore, newId } from './store';
import { postSystem } from './chatStore';

const toISO = (d) => (d instanceof Date ? d.toISOString() : d ?? null);
const toDate = (v) => (v ? new Date(v) : null);

const serialize = (r) => ({
  ...r,
  sendTime: toISO(r.sendTime),
  requestedAt: toISO(r.requestedAt),
  approval: r.approval ? { ...r.approval, at: toISO(r.approval.at) } : null,
  comments: (r.comments ?? []).map((c) => ({ ...c, at: toISO(c.at) })),
});
const hydrate = (r) => ({
  ...r,
  sendTime: toDate(r.sendTime),
  requestedAt: toDate(r.requestedAt),
  property: r.property ?? null,
  note: r.note ?? '',
  preview: r.preview ?? '',
  from: r.from ?? null,
  audience: r.audience ?? null,
  messageId: r.messageId ?? null,
  source: r.source ?? 'klaviyo',
  directEmailId: r.directEmailId ?? null,
  status: r.status ?? 'review',
  approval: r.approval ? { ...r.approval, at: toDate(r.approval.at) } : null,
  comments: (r.comments ?? []).map((c) => ({ ...c, at: toDate(c.at) })),
});
const newestFirst = (a, b) => (b.requestedAt?.getTime() ?? 0) - (a.requestedAt?.getTime() ?? 0);

export const emailApprovals = createStore({ col: 'emailApprovals', key: 'nirvana:email-approvals', version: 1, hydrate, serialize, sort: newestFirst });

export const useEmailApprovals = emailApprovals.use;
export const useEmailApprovalSync = emailApprovals.useSync;

const who = (member) => (member ? { id: member.id, name: member.name } : { id: 'unknown', name: 'Someone' });
const label = (r) => `the email “${r.subject}”`;
const meta = (r, extra = {}) => ({ emailApprovalId: r.id, campaignId: r.campaignId, source: r.source ?? 'klaviyo', directEmailId: r.directEmailId ?? null, status: r.status, title: r.subject, channel: 'email', ...extra });

/** Everything waiting on a CEO, oldest request first. */
export function awaitingEmailApproval(list = emailApprovals.get()) {
  return list.filter((r) => r.status === 'review').sort((a, b) => (a.requestedAt?.getTime() ?? 0) - (b.requestedAt?.getTime() ?? 0));
}

/** The newest request for a Klaviyo campaign, or null. */
export function approvalForCampaign(list, campaignId) {
  return list.find((r) => r.campaignId === campaignId && r.status !== 'withdrawn') ?? null;
}

/** Sean asks Yash or Khush for a go-ahead on a campaign (a row of the Klaviyo snapshot). */
export function requestEmailApproval(campaign, { note = '', property = null, member = null } = {}) {
  const by = who(member);
  const open = emailApprovals.get().find((r) => r.campaignId === campaign.id && r.status === 'review');
  if (open) return open;
  const rec = emailApprovals.set({
    id: newId('E'),
    campaignId: campaign.id,
    source: campaign.source === 'direct' ? 'direct' : 'klaviyo',
    directEmailId: campaign.directEmailId ?? null,
    messageId: campaign.messageId ?? null,
    subject: campaign.subject || campaign.name || 'Untitled campaign',
    preview: campaign.preview ?? '',
    from: campaign.from ?? null,
    audience: campaign.audience ?? null,
    sendTime: campaign.sendTime ? new Date(campaign.sendTime) : null,
    klaviyoStatus: campaign.status ?? null,
    property: property || null,
    note: (note ?? '').trim(),
    requestedBy: by.name,
    requestedById: by.id,
    requestedAt: new Date(),
    status: 'review',
    approval: null,
    comments: [],
  });
  postSystem('marketing', `${by.name} sent ${label(rec)} for approval${rec.audience ? ` (to ${rec.audience})` : ''}.`, member, { kind: 'approval', meta: meta(rec, { note: rec.note || null }) });
  return rec;
}

/** A CEO approves or declines, with an optional note that also lands in the thread. */
export function decideEmail(id, decision, note, member) {
  const by = who(member);
  const at = new Date();
  const text = (note ?? '').trim();
  const rec = emailApprovals.update(id, (r) => ({
    status: decision,
    approval: { decision, by: by.name, byId: by.id, at, note: text },
    comments: text ? [...(r.comments ?? []), { id: newId('c'), text, author: by.name, authorId: by.id, at, kind: decision }] : r.comments ?? [],
  }));
  if (rec) postSystem('marketing', `${by.name} ${decision} ${label(rec)}${text ? `: “${text}”` : '.'}`, member, { kind: 'approval', meta: meta(rec, { note: text || null }) });
  return rec;
}

/** The reviewer changes their mind: the request waits again and the decision is dropped. */
export function undoEmailDecision(id, member) {
  const by = who(member);
  const rec = emailApprovals.update(id, (r) => ({
    status: 'review',
    approval: null,
    comments: (r.comments ?? []).filter((c) => !(c.kind !== 'comment' && c.authorId === r.approval?.byId && c.at?.getTime?.() === r.approval?.at?.getTime?.())),
  }));
  if (rec) postSystem('marketing', `${by.name} took back their decision on ${label(rec)}; it is waiting again.`, member, { kind: 'approval', meta: meta(rec) });
  return rec;
}

/** Sean takes a request back before anyone decides. It leaves the queue and the history. */
export function withdrawEmailRequest(id, member) {
  const by = who(member);
  const rec = emailApprovals.update(id, { status: 'withdrawn' });
  if (rec) postSystem('marketing', `${by.name} withdrew ${label(rec)} from approvals.`, member, { kind: 'approval', meta: meta(rec) });
  return rec;
}

export function addEmailComment(id, text, member) {
  const body = (text ?? '').trim();
  if (!body) return null;
  const by = who(member);
  return emailApprovals.update(id, (r) => ({ comments: [...(r.comments ?? []), { id: newId('c'), text: body, author: by.name, authorId: by.id, at: new Date(), kind: 'comment' }] }));
}

/** Keep the record's copy of the campaign in step with Klaviyo (subject edits, a send time set after approval). */
export function syncEmailApproval(id, campaign) {
  const r = emailApprovals.get().find((x) => x.id === id);
  if (!r || !campaign) return null;
  const next = {
    subject: campaign.subject || r.subject,
    sendTime: campaign.sendTime ? new Date(campaign.sendTime) : null,
    klaviyoStatus: campaign.status ?? r.klaviyoStatus ?? null,
    audience: campaign.audience ?? r.audience,
    messageId: campaign.messageId ?? r.messageId,
  };
  const same = next.subject === r.subject && (next.sendTime?.getTime() ?? null) === (r.sendTime?.getTime() ?? null) && next.klaviyoStatus === (r.klaviyoStatus ?? null) && next.audience === r.audience && next.messageId === r.messageId;
  return same ? r : emailApprovals.update(id, next);
}
