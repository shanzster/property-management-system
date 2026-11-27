/**
 * Tasks, shared through Firestore (`tasks`) with the local fallback from store.js.
 * Starts empty; the sample set can be loaded from the dev-only link on the page.
 */
import { createStore, newId } from './store';
import { TASKS } from './ops';

const toISO = (d) => (d instanceof Date ? d.toISOString() : d ?? null);
const toDate = (v) => (v ? new Date(v) : null);

const serialize = (t) => ({ ...t, due: toISO(t.due), doneAt: toISO(t.doneAt), createdAt: toISO(t.createdAt) });
const hydrate = (t) => ({ ...t, due: toDate(t.due), doneAt: toDate(t.doneAt), createdAt: toDate(t.createdAt), linked: t.linked ?? null, property: t.property ?? null });
const byDue = (a, b) => (a.due?.getTime() ?? 0) - (b.due?.getTime() ?? 0);

export const tasks = createStore({ col: 'tasks', key: 'nirvana:tasks', version: 1, hydrate, serialize, sort: byDue });

export const useTasks = tasks.use;
export const useTaskSync = tasks.useSync;

export function addTask({ title, assignee, due, priority = 'medium', linked = null, property = null, createdBy = null }) {
  return tasks.set({
    id: newId('T'),
    title: title.trim(),
    assignee,
    due: due instanceof Date ? due : new Date(`${due}T12:00:00`),
    priority,
    status: 'open',
    linked: linked || null,
    property: property || null,
    createdBy,
    createdAt: new Date(),
    doneAt: null,
  });
}

export function toggleTask(id) {
  return tasks.update(id, (t) => (t.status === 'open' ? { status: 'done', doneAt: new Date() } : { status: 'open', doneAt: null }));
}

export const updateTask = tasks.update;
export const removeTask = tasks.remove;
export const taskSnapshot = tasks.get;
export const restoreTasks = tasks.replaceAll;

/** Dev helper: load the sample tasks on top of what is there. */
export function loadSampleTasks() {
  const have = new Set(tasks.get().map((t) => t.id));
  tasks.replaceAll([...tasks.get(), ...TASKS.filter((t) => !have.has(t.id)).map((t) => ({ ...t, createdAt: new Date(), doneAt: t.doneAt ?? null }))]);
}

export function clearTasks() {
  tasks.replaceAll([]);
}
