/**
 * Owner leads (the CRM pipeline), shared through Firestore (`leads`).
 * Contacts stay in Klaviyo; this is the pipeline Sean works by hand.
 */
import { createStore, newId } from './store';
import { LEADS } from './marketing';

const toISO = (d) => (d instanceof Date ? d.toISOString() : d ?? null);
const toDate = (v) => (v ? new Date(v) : null);

const serialize = (l) => ({ ...l, createdAt: toISO(l.createdAt), movedAt: toISO(l.movedAt), notes: l.notes ?? [] });
const hydrate = (l) => ({ ...l, createdAt: toDate(l.createdAt), movedAt: toDate(l.movedAt), notes: (l.notes ?? []).map((n) => ({ ...n, at: toDate(n.at) })) });
const newestFirst = (a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0);

export const leads = createStore({ col: 'leads', key: 'nirvana:leads', version: 1, hydrate, serialize, sort: newestFirst });

export const useLeads = leads.use;
export const useLeadSync = leads.useSync;

export function addLead({ name, owner = '', value = '', meta = '', stage = 'New', source = 'Inbound', createdBy = null }) {
  const now = new Date();
  return leads.set({ id: newId('L'), name: name.trim(), owner: owner.trim(), value: value.trim(), meta: meta.trim(), source, stage, createdAt: now, movedAt: now, notes: [], createdBy });
}

export function moveLead(id, stage) {
  return leads.update(id, { stage, movedAt: new Date() });
}

export function noteLead(id, text, author) {
  return leads.update(id, (l) => ({ notes: [...(l.notes ?? []), { id: newId('n'), text: text.trim(), author, at: new Date() }] }));
}

export const updateLead = leads.update;
export const removeLead = leads.remove;
export const leadSnapshot = leads.get;
export const restoreLeads = leads.replaceAll;

/** Days since the lead was created, as the kanban "age" chip. */
export function leadAge(l) {
  const d = Math.max(0, Math.round((Date.now() - (l.createdAt?.getTime() ?? Date.now())) / 86400000));
  return d === 0 ? 'today' : `${d}d`;
}

/** Dev helper: the sample leads, dated from their age chips. */
export function loadSampleLeads() {
  const have = new Set(leads.get().map((l) => l.id));
  const fresh = LEADS.filter((l) => !have.has(l.id)).map((l) => {
    const days = parseInt(l.age, 10) || 0;
    const at = new Date(Date.now() - days * 86400000);
    return { ...l, source: l.meta, createdAt: at, movedAt: at, notes: [] };
  });
  leads.replaceAll([...leads.get(), ...fresh]);
}

export function clearLeads() {
  leads.replaceAll([]);
}
