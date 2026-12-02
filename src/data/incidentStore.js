/**
 * Incidents Kim logs, shared through Firestore (`incidents`). Starts empty.
 * Status: open → escalated (Sean or the CEOs are on it) → resolved.
 */
import { createStore, newId } from './store';
import { postSystem } from './chatStore';
import { INCIDENT_TYPES, URGENCY, PROPS } from './ops';

const toISO = (d) => (d instanceof Date ? d.toISOString() : d ?? null);
const toDate = (v) => (v ? new Date(v) : null);
const serialize = (i) => ({ ...i, openedAt: toISO(i.openedAt), resolvedAt: toISO(i.resolvedAt), escalatedAt: toISO(i.escalatedAt) });
const hydrate = (i) => ({ ...i, openedAt: toDate(i.openedAt), resolvedAt: toDate(i.resolvedAt), escalatedAt: toDate(i.escalatedAt), notes: i.notes ?? [] });
const newestFirst = (a, b) => (b.openedAt?.getTime() ?? 0) - (a.openedAt?.getTime() ?? 0);

export const incidents = createStore({ col: 'incidents', key: 'nirvana:incidents', version: 1, hydrate, serialize, sort: newestFirst });
export const useIncidents = incidents.use;
export const useIncidentSync = incidents.useSync;

export function logIncident({ title, type, urgency, property, guest = '', reservation = '', did = '', needs = '' }, member) {
  const now = new Date();
  const item = {
    id: newId('INC'),
    title: title.trim().slice(0, 200),
    type: INCIDENT_TYPES[type] ? type : 'maintenance',
    urgency: URGENCY[urgency] ? urgency : 'digest',
    property: PROPS[property] ? property : 'a22',
    guest: guest.trim().slice(0, 120),
    reservation: reservation.trim().slice(0, 60),
    did: did.trim().slice(0, 600),
    needs: needs.trim().slice(0, 600),
    status: urgency === 'call' || urgency === 'asap' ? 'escalated' : 'open',
    openedAt: now,
    openedBy: member?.id ?? null,
    escalatedAt: urgency === 'call' || urgency === 'asap' ? now : null,
    resolvedAt: null,
    notes: [],
  };
  incidents.set(item);
  if (item.status === 'escalated') postSystem('general', `${member?.name ?? 'Ops'} logged a ${URGENCY[item.urgency].label.toLowerCase()} incident at ${PROPS[item.property].short}: ${item.title}`, member, { kind: 'approval', meta: { incidentId: item.id } });
  return item;
}

export function escalateIncident(id, member) {
  const item = incidents.update(id, (i) => (i.status === 'resolved' ? {} : { status: 'escalated', escalatedAt: new Date() }));
  if (item) postSystem('general', `${member?.name ?? 'Ops'} escalated ${PROPS[item.property].short}: ${item.title}`, member, { kind: 'approval', meta: { incidentId: id } });
  return item;
}

export function resolveIncident(id, note = '') {
  return incidents.update(id, (i) => ({ status: 'resolved', resolvedAt: new Date(), notes: note.trim() ? [...(i.notes ?? []), { at: new Date().toISOString(), text: note.trim().slice(0, 600) }] : i.notes ?? [] }));
}

export function reopenIncident(id) {
  return incidents.update(id, { status: 'open', resolvedAt: null });
}

export function addIncidentNote(id, text, member) {
  const body = text.trim();
  if (!body) return null;
  return incidents.update(id, (i) => ({ notes: [...(i.notes ?? []), { at: new Date().toISOString(), by: member?.name ?? null, text: body.slice(0, 600) }] }));
}

export const removeIncident = incidents.remove;
export const openIncidents = (list) => list.filter((i) => i.status !== 'resolved');
