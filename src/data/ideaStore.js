/**
 * Ideas: Sean's brain dump. One line each, no form. Shared through Firestore
 * (`ideas`) with the local fallback from store.js. An idea belongs to a channel
 * (email, social, ads) and optionally a home. It can be ticked done or turned
 * into a task, which removes it from the board.
 */
import { createStore, newId } from './store';
import { addTask } from './taskStore';
import { addPost } from './socialStore';

const toISO = (d) => (d instanceof Date ? d.toISOString() : d ?? null);
const toDate = (v) => (v ? new Date(v) : null);

const serialize = (i) => ({ ...i, createdAt: toISO(i.createdAt), doneAt: toISO(i.doneAt), placedAt: toISO(i.placedAt) });
const hydrate = (i) => ({ ...i, createdAt: toDate(i.createdAt), doneAt: toDate(i.doneAt), placedAt: toDate(i.placedAt), property: i.property ?? null, status: i.status ?? 'open', campaign: i.campaign ?? null, pillar: i.pillar ?? null, format: i.format ?? null, hookType: i.hookType ?? null, postId: i.postId ?? null });
const newestFirst = (a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0);

export const ideas = createStore({ col: 'ideas', key: 'nirvana:ideas', version: 1, hydrate, serialize, sort: newestFirst });

export const useIdeas = ideas.use;
export const useIdeaSync = ideas.useSync;

export function addIdea({ text, channel = 'email', property = null, createdBy = null, campaign = null, pillar = null, format = null, hookType = null }) {
  const t = text.trim();
  if (!t) return null;
  return ideas.set({ id: newId('I'), text: t, channel, property: property || null, status: 'open', createdBy, createdAt: new Date(), doneAt: null, campaign, pillar, format, hookType, postId: null, placedAt: null });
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

/**
 * Put an idea on the content calendar as an Idea post at `start` (a Date on
 * the home's clock) and keep the idea as "placed" with a link to the post.
 */
export function ideaToPost(idea, { start, platform = 'instagram', format = null, me = null } = {}) {
  const brief = idea.pillar || idea.hookType
    ? { fourP: idea.pillar ?? null, hookType: idea.hookType ?? null, concept: idea.text, source: 'Idea dump', importedAt: new Date().toISOString() }
    : undefined;
  const post = addPost({
    platform,
    format: format ?? idea.format ?? 'reel',
    title: idea.text.length > 140 ? `${idea.text.slice(0, 137)}…` : idea.text,
    status: 'idea',
    start,
    property: idea.property ?? 'a22',
    campaign: idea.campaign ?? undefined,
    pillar: idea.pillar ?? undefined,
    owner: me?.name ?? 'Sean',
    brief,
  });
  ideas.update(idea.id, { status: 'placed', postId: post.id, placedAt: new Date() });
  return post;
}
