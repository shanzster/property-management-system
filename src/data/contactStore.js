/**
 * Guest contacts for the CRM, shared through Firestore (`contacts`).
 *
 * They come from Happy Guest exports (Import button on the CRM page). The email
 * address is the identity: an import skips any row whose email is already here,
 * and the same email twice in one file counts once. Rows without an email are
 * skipped too, because nothing else tells two guests apart reliably.
 */
import { createStore } from './store';

const toISO = (d) => (d instanceof Date ? d.toISOString() : d ?? null);
const toDate = (v) => (v ? new Date(v) : null);

const serialize = (c) => ({ ...c, checkIn: toISO(c.checkIn), checkOut: toISO(c.checkOut), importedAt: toISO(c.importedAt), tags: c.tags ?? [] });
const hydrate = (c) => ({ ...c, checkIn: toDate(c.checkIn), checkOut: toDate(c.checkOut), importedAt: toDate(c.importedAt), tags: c.tags ?? [] });
const newestFirst = (a, b) => (b.importedAt?.getTime() ?? 0) - (a.importedAt?.getTime() ?? 0);

export const contacts = createStore({ col: 'contacts', key: 'nirvana:contacts', version: 1, hydrate, serialize, sort: newestFirst });

export const useContacts = contacts.use;
export const useContactSync = contacts.useSync;

export const normalizeEmail = (e) => String(e ?? '').trim().toLowerCase();

/** A stable id from the email, so the same guest can never be stored twice even by two people importing at once. */
export function contactId(email) {
  const e = normalizeEmail(email);
  let h = 5381;
  for (let i = 0; i < e.length; i++) h = ((h * 33) ^ e.charCodeAt(i)) >>> 0;
  return `c-${h.toString(36)}-${e.replace(/[^a-z0-9]/g, '').slice(0, 12)}`;
}

/**
 * Add parsed rows. Returns { added, duplicates, noEmail }. `duplicates` counts
 * rows whose email is already in the CRM or appeared earlier in the same file.
 */
export function importContacts(rows, { source = 'Happy Guest', by = null, file = '' } = {}) {
  const have = new Set(contacts.get().map((c) => normalizeEmail(c.email)));
  const now = new Date();
  let added = 0;
  let duplicates = 0;
  let noEmail = 0;
  const fresh = [];
  rows.forEach((r) => {
    const email = normalizeEmail(r.email);
    if (!email || !email.includes('@')) { noEmail += 1; return; }
    if (have.has(email)) { duplicates += 1; return; }
    have.add(email);
    added += 1;
    fresh.push({
      id: contactId(email),
      name: (r.name ?? '').trim() || email.split('@')[0],
      email,
      phone: (r.phone ?? '').trim(),
      property: (r.property ?? '').trim(),
      checkIn: r.checkIn ?? null,
      checkOut: r.checkOut ?? null,
      booking: (r.booking ?? '').trim(),
      source,
      tags: r.tags ?? [],
      importedAt: now,
      importedBy: by,
      importedFrom: file,
    });
  });
  if (fresh.length) contacts.replaceAll([...contacts.get(), ...fresh]);
  return { added, duplicates, noEmail };
}

export const removeContact = contacts.remove;
export const contactSnapshot = contacts.get;
export const restoreContacts = contacts.replaceAll;
