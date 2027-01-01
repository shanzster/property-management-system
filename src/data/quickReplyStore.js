/**
 * Quick replies for the Guest inbox: short lines grouped by when in the stay they fit, shared through
 * Firestore (`quickReplies`) so Kim and Sean keep one library. Placeholders are filled from the stay:
 * {first} {home} {arrival} {departure} {checkin} {checkout}. The defaults show until someone edits.
 */
import { createStore, newId } from './store';

export const PHASES = { upcoming: 'Before arrival', 'in-stay': 'In the house', past: 'After checkout' };

export const DEFAULTS = [
  { phase: 'upcoming', text: 'Hi {first}, thanks for booking {home}. Check-in is {checkin} on {arrival}; your door code and the house guide arrive the morning you arrive.' },
  { phase: 'upcoming', text: 'Hi {first}, checking on this now and I will come back to you shortly.' },
  { phase: 'upcoming', text: 'Safe travels, {first}. Message us any time on the way.' },
  { phase: 'in-stay', text: 'Glad to hear it, {first}. Enjoy the house, and tell us if you need anything.' },
  { phase: 'in-stay', text: 'Sorry about that, {first}. We are on it and I will update you as soon as I know more.' },
  { phase: 'in-stay', text: 'Checkout is {checkout} on {departure}. Leave the keys inside, start the dishwasher and pull the door shut; that is all.' },
  { phase: 'past', text: 'Thank you for staying with us, {first}. It was a pleasure having your group at {home}.' },
  { phase: 'past', text: 'Thanks, {first}. If you have a minute, a review helps us more than you know. See you next season.' },
];

const hydrate = (r) => ({ ...r, phase: PHASES[r.phase] ? r.phase : 'in-stay', text: String(r.text ?? ''), order: Number(r.order) || 0 });
const byOrder = (a, b) => a.order - b.order;

export const quickReplies = createStore({ col: 'quickReplies', key: 'nirvana:quick-replies', version: 1, hydrate, sort: byOrder });
export const useQuickReplies = quickReplies.use;

export function addQuickReply({ phase, text, by = null }) {
  const t = String(text ?? '').trim();
  if (!t) return null;
  return quickReplies.set({ id: newId('qr'), phase, text: t, order: Date.now(), createdBy: by });
}
export const removeQuickReply = quickReplies.remove;

/** Write the defaults once, so they can be edited. Call when the store is empty and someone presses Edit. */
export function seedQuickReplies(by = null) {
  DEFAULTS.forEach((d, i) => quickReplies.set({ id: newId('qr'), phase: d.phase, text: d.text, order: i, createdBy: by }));
}

/** Replace placeholders with the stay's facts. Unknown facts fall back to plain words. */
export function fill(text, ctx = {}) {
  const v = { first: ctx.first || 'there', home: ctx.home || 'the house', arrival: ctx.arrival || 'your arrival day', departure: ctx.departure || 'your checkout day', checkin: ctx.checkin || 'the check-in time', checkout: ctx.checkout || 'the checkout time' };
  return String(text).replace(/\{(first|home|arrival|departure|checkin|checkout)\}/g, (_, k) => v[k]);
}
