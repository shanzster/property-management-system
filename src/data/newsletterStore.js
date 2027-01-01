/**
 * Newsletter digests: the 30-second reads Claude writes from STR marketing articles. Shared through
 * Firestore (`newsletter`) with the local fallback from store.js, so the same list shows on the laptop,
 * the hosted site and the phone. A digest arrives by `via`: 'search' (Claude found it), 'link' (a URL
 * or text pasted in). No sample rows: an empty list means nothing has been read yet.
 */
import { createStore, newId } from './store';

const toISO = (d) => (d instanceof Date ? d.toISOString() : d ?? null);
const toDate = (v) => (v ? new Date(v) : null);

const serialize = (d) => ({ ...d, receivedAt: toISO(d.receivedAt) });
const hydrate = (d) => ({
  ...d,
  receivedAt: toDate(d.receivedAt) ?? new Date(0),
  topics: Array.isArray(d.topics) && d.topics.length ? d.topics : ['other'],
  points: Array.isArray(d.points) ? d.points : [],
  read: Boolean(d.read),
  saved: Boolean(d.saved),
  url: d.url ?? null,
  model: d.model ?? null,
  readSeconds: Number(d.readSeconds) || 30,
});
const newestFirst = (a, b) => (b.receivedAt?.getTime() ?? 0) - (a.receivedAt?.getTime() ?? 0);

export const digests = createStore({ col: 'newsletter', key: 'nirvana:newsletter', version: 1, hydrate, serialize, sort: newestFirst, max: 400 });

export const useDigests = digests.use;
export const useDigestSync = digests.useSync;

/** Keep one digest. Returns the stored record, or null when the same URL is already in the list. */
export function addDigest(digest, { via = 'link', by = null } = {}) {
  const url = digest.url ? String(digest.url).trim() : null;
  if (url && digests.get().some((d) => d.url === url)) return null;
  const rec = {
    id: newId('n'),
    title: String(digest.title ?? 'Untitled').slice(0, 200),
    source: String(digest.source ?? 'Unknown').slice(0, 80),
    url,
    topics: Array.isArray(digest.topics) && digest.topics.length ? digest.topics : ['other'],
    gist: String(digest.gist ?? ''),
    points: (digest.points ?? []).slice(0, 3).map(String),
    forNirvana: String(digest.forNirvana ?? ''),
    readSeconds: Number(digest.readSeconds) || 30,
    model: digest.model ?? null,
    via,
    addedBy: by,
    receivedAt: new Date(),
    read: false,
    saved: false,
  };
  digests.set(rec);
  return rec;
}

export const toggleDigest = (id, key) => digests.update(id, (d) => ({ [key]: !d[key] }));
export const markRead = (id) => digests.update(id, () => ({ read: true }));
export const removeDigest = digests.remove;
