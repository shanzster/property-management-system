/**
 * Ideas: Sean's brain dump. One line each, no form. Shared through Firestore
 * (`ideas`) with the local fallback from store.js. An idea belongs to a channel
 * (email, social, ads) and optionally a home. It can be ticked done or turned
 * into a task, which removes it from the board.
 */
import { createStore, newId } from './store';
import { addTask } from './taskStore';

const toISO = (d) => (d instanceof Date ? d.toISOString() : d ?? null);
const toDate = (v) => (v ? new Date(v) : null);

const serialize = (i) => ({ ...i, createdAt: toISO(i.createdAt), doneAt: toISO(i.doneAt) });
const hydrate = (i) => ({ ...i, createdAt: toDate(i.createdAt), doneAt: toDate(i.doneAt), property: i.property ?? null, status: i.status ?? 'open' });
const newestFirst = (a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0);

export const ideas = createStore({ col: 'ideas', key: 'nirvana:ideas', version: 1, hydrate, serialize, sort: newestFirst });

export const useIdeas = ideas.use;
export const useIdeaSync = ideas.useSync;

export function addIdea({ text, channel = 'email', property = null, createdBy = null }) {
  const t = text.trim();
  if (!t) return null;
  return ideas.set({ id: newId('I'), text: t, channel, property: property || null, status: 'open', createdBy, createdAt: new Date(), doneAt: null });
}

export function toggleIdea(id) {
  return ideas.update(id, (i) => (i.status === 'open' ? { status: 'done', doneAt: new Date() } : { status: 'open', doneAt: null }));
}

export const updateIdea = ideas.update;
export const removeIdea = ideas.remove;

/** Turn an idea into a task for `assignee`, due in a week, and drop it from the board. */
export function ideaToTask(idea, assignee, { days = 7 } = {}) {
  const due = new Date(Date.now() + days * 864e5);
  const task = addTask({ title: idea.text, assignee, due, priority: 'medium', linked: null, property: idea.property, createdBy: assignee });
  ideas.remove(idea.id);
  return task;
}
