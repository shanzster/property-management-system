/**
 * Things Sean shares with the CEOs from a home's Branding page: Claude
 * artifact links, PDFs, Canva or Drive links. Shared through Firestore
 * (`brandLinks`) with the local fallback from store.js, so Yash opens the
 * same list on his phone.
 *
 *   { id, property, title, url, kind: 'artifact'|'pdf'|'link', note, bytes, pages, raw, createdBy, createdAt }
 *   `raw` is the Cloudinary raw id of the PDF original (see services/media uploadPdfOriginal).
 */
import { createStore, newId } from './store';

const toISO = (d) => (d instanceof Date ? d.toISOString() : d ?? null);
const serialize = (l) => ({ ...l, createdAt: toISO(l.createdAt) });
const hydrate = (l) => ({ ...l, note: l.note ?? '', bytes: l.bytes ?? null, pages: l.pages ?? null, raw: l.raw ?? null, kind: l.kind ?? kindOf(l.url), createdAt: l.createdAt ? new Date(l.createdAt) : null });
const newestFirst = (a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0);

export const brandLinks = createStore({ col: 'brandLinks', key: 'nirvana:brandLinks', version: 1, hydrate, serialize, sort: newestFirst });

export const useBrandLinks = brandLinks.use;
export const useBrandLinkSync = brandLinks.useSync;
export const removeBrandLink = brandLinks.remove;
export const updateBrandLink = brandLinks.update;

/** What a URL is, from its shape: a Claude artifact, a PDF, or any other link. */
export function kindOf(url = '') {
  const u = String(url).toLowerCase();
  if (/claude\.ai\/(public\/)?artifacts?\//.test(u)) return 'artifact';
  if (/\.pdf(\?|$)/.test(u) || /\/image\/upload\/.*\.pdf/.test(u) || /\/raw\/upload\//.test(u)) return 'pdf';
  return 'link';
}

export const KIND_LABEL = { artifact: 'Claude artifact', pdf: 'PDF', link: 'Link' };

export function addBrandLink({ property, title, url, note = '', kind, bytes = null, pages = null, raw = null, createdBy = null }) {
  const u = (url ?? '').trim();
  if (!u || !/^https?:\/\//i.test(u)) return null;
  return brandLinks.set({
    id: newId('bl'),
    property,
    title: (title ?? '').trim() || (kindOf(u) === 'artifact' ? 'Claude artifact' : u.split('/').pop()?.split('?')[0] || 'Link'),
    url: u,
    kind: kind ?? kindOf(u),
    note: (note ?? '').trim(),
    bytes,
    pages,
    raw,
    createdBy,
    createdAt: new Date(),
  });
}
