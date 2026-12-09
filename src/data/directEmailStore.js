/**
 * Direct emails: the targeted HTML emails Sean sends by hand from Gmail, not
 * through Klaviyo. He pastes the HTML here so the email can be previewed, sent
 * for a CEO go-ahead (emailApprovalStore) and kept on record, then copies it
 * into Gmail and marks it sent. Firestore `directEmails`, local fallback.
 *
 *   { id, subject, preview, from, to, html, property, status: 'draft' | 'sent',
 *     sentAt, createdBy, createdById, createdAt, updatedAt }
 */
import { createStore, newId } from './store';

const toISO = (d) => (d instanceof Date ? d.toISOString() : d ?? null);
const toDate = (v) => (v ? new Date(v) : null);

const serialize = (e) => ({ ...e, createdAt: toISO(e.createdAt), updatedAt: toISO(e.updatedAt), sentAt: toISO(e.sentAt) });
const hydrate = (e) => ({
  ...e,
  subject: e.subject ?? '',
  preview: e.preview ?? '',
  from: e.from ?? '',
  to: e.to ?? '',
  html: e.html ?? '',
  property: e.property ?? null,
  status: e.status ?? 'draft',
  createdAt: toDate(e.createdAt),
  updatedAt: toDate(e.updatedAt),
  sentAt: toDate(e.sentAt),
});
const newestFirst = (a, b) => (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0);

export const directEmails = createStore({ col: 'directEmails', key: 'nirvana:direct-emails', version: 1, hydrate, serialize, sort: newestFirst });

export const useDirectEmails = directEmails.use;
export const useDirectEmailSync = directEmails.useSync;

/** The id a direct email carries in the approvals store (its "campaign id"). */
export const directCampaignId = (id) => `direct-${id}`;
export const isDirectCampaignId = (id) => typeof id === 'string' && id.startsWith('direct-');

export function addDirectEmail({ subject, preview = '', from = '', to = '', html = '', property = null, member = null }) {
  const now = new Date();
  return directEmails.set({
    id: newId('D'),
    subject: (subject ?? '').trim() || 'Untitled email',
    preview: (preview ?? '').trim(),
    from: (from ?? '').trim(),
    to: (to ?? '').trim(),
    html: html ?? '',
    property: property || null,
    status: 'draft',
    sentAt: null,
    createdBy: member?.name ?? 'Sean',
    createdById: member?.id ?? 'sean',
    createdAt: now,
    updatedAt: now,
  });
}

export function updateDirectEmail(id, patch) {
  return directEmails.update(id, (e) => ({ ...(typeof patch === 'function' ? patch(e) : patch), updatedAt: new Date() }));
}

export const removeDirectEmail = directEmails.remove;

/** Sean sent it from Gmail. */
export function markDirectEmailSent(id) {
  return updateDirectEmail(id, { status: 'sent', sentAt: new Date() });
}

export function unmarkDirectEmailSent(id) {
  return updateDirectEmail(id, { status: 'draft', sentAt: null });
}

/**
 * A direct email shaped like a row of the Klaviyo snapshot, so the preview
 * drawer, the approval block and the Approvals queue treat both the same.
 */
export function asCampaign(e) {
  if (!e) return null;
  return {
    id: directCampaignId(e.id),
    directEmailId: e.id,
    source: 'direct',
    messageId: null,
    name: e.subject,
    subject: e.subject,
    preview: e.preview,
    from: e.from || null,
    audience: e.to || null,
    status: e.status === 'sent' ? 'sent' : 'draft',
    sendTime: e.sentAt ? e.sentAt.toISOString() : null,
    html: e.html,
    property: e.property,
  };
}

/** Copy the HTML to the clipboard as rich text, so pasting into a Gmail compose keeps the design; falls back to the source. */
export async function copyEmailHtml(html) {
  const plain = html.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  try {
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([plain], { type: 'text/plain' }) })]);
      return 'rich';
    }
  } catch {
    /* fall through to plain text */
  }
  await navigator.clipboard.writeText(html);
  return 'source';
}
