/**
 * One pattern for every shared collection in the PMS (tasks, leads, chat…).
 *
 * With Firebase configured the collection lives in Firestore and every signed-in
 * browser sees the same records live. Writes land locally first, so the UI never
 * waits on the network, then sync. Without Firebase, or until Firestore answers,
 * the records live in localStorage and other tabs pick them up through the
 * storage event. Pages read through the `use*` hooks (useSyncExternalStore).
 *
 *   const tasks = createStore({ col: 'tasks', key: 'nirvana:tasks', hydrate, serialize });
 *   tasks.use()            -> array, live
 *   tasks.useSync()        -> { mode, status, note, project, pending }  (pending = refused writes waiting on this device)
 *   tasks.set(record)      -> upsert (record.id required)
 *   tasks.update(id, patch)
 *   tasks.remove(id)
 *   tasks.replaceAll(list) -> for undo / bulk changes
 */
import { useSyncExternalStore } from 'react';
import { collection, deleteDoc, doc, getDocsFromServer, limit as qLimit, onSnapshot, orderBy, query, setDoc, writeBatch } from 'firebase/firestore';
import { db, describeFirestoreError, projectId } from '../services/firebase';
import { createOutbox } from './outbox';

/**
 * Every store registers its sync state here so one place (the status strip) can say whether the
 * PMS is saving to Firestore at all. useSyncHealth() returns the worst status across stores.
 */
const registry = [];
export function registerSync(entry) { registry.push(entry); }
const RANK = { error: 3, connecting: 2, off: 1, live: 0 };
function healthSnapshot() {
  let worst = null;
  let pending = 0;
  registry.forEach(({ getSync }) => {
    const s = getSync();
    pending += s.pending ?? 0;
    if (!worst || (RANK[s.status] ?? 0) > (RANK[worst.status] ?? 0)) worst = s;
  });
  return { status: worst?.status ?? 'off', note: worst?.note ?? '', mode: worst?.mode ?? 'local', pending };
}
let healthCache = healthSnapshot();
let healthDirty = true;
const getHealth = () => { if (healthDirty) { healthCache = healthSnapshot(); healthDirty = false; } return healthCache; };
const subscribeHealth = (l) => {
  const offs = registry.map(({ subscribe }) => subscribe(() => { healthDirty = true; l(); }));
  return () => offs.forEach((off) => off());
};
export function useSyncHealth() {
  return useSyncExternalStore(subscribeHealth, getHealth, getHealth);
}

/**
 * Firestore rejects `undefined` anywhere in a document, nested objects and
 * arrays included (a report's metrics carry `note: undefined`), so drop them
 * all the way down. Dates and other class instances pass through untouched.
 */
export function clean(v) {
  if (Array.isArray(v)) return v.filter((x) => x !== undefined).map(clean);
  if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
    return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, clean(x)]));
  }
  return v;
}

export const newId = (prefix = 'r') => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export function createStore({ col, key, version = 1, hydrate = (x) => x, serialize = (x) => x, sort, order, max }) {
  const sorter = sort ?? (() => 0);

  function loadLocal() {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const data = JSON.parse(raw);
        if (data && data.v === version && Array.isArray(data.items)) return data.items.map(hydrate).sort(sorter);
      }
    } catch {
      /* storage unavailable: start empty */
    }
    return [];
  }

  function saveLocal(items) {
    try {
      window.localStorage.setItem(key, JSON.stringify({ v: version, items: items.map(serialize) }));
    } catch {
      /* private mode or quota: keep the in-memory copy */
    }
  }

  const outbox = createOutbox(key);
  let state = outbox.overlay(loadLocal(), hydrate).sort(sorter);
  let sync = db
    ? { mode: 'firebase', status: 'connecting', note: '', project: projectId, pending: outbox.count() }
    : { mode: 'local', status: 'off', note: 'Firebase is not configured (VITE_FIREBASE_* in .env).', project: null, pending: 0 };
  const listeners = new Set();
  const emit = () => listeners.forEach((l) => l());
  const setSync = (patch) => { sync = { ...sync, ...patch, pending: outbox.count() }; emit(); };
  const remoteError = (err) => setSync({ status: 'error', note: describeFirestoreError(err) });

  function commitLocal(next) {
    state = [...next].sort(sorter);
    saveLocal(state);
    emit();
  }

  // A refused write goes to the outbox (kept on this device, laid over every snapshot, replayed later)
  // instead of being rolled back and lost. setDoc throws synchronously on invalid data, so catch both paths.
  const refused = (entry) => (err) => {
    outbox.add(entry);
    state = outbox.overlay(state, hydrate).sort(sorter);
    saveLocal(state);
    remoteError(err);
  };
  const settled = (id) => () => { if (outbox.remove(id)) setSync({}); };
  const remoteSet = (item) => {
    if (!db) return Promise.resolve();
    const data = clean(serialize(item));
    try {
      return setDoc(doc(db, col, item.id), data).then(settled(item.id)).catch(refused({ id: item.id, op: 'set', data }));
    } catch (err) {
      refused({ id: item.id, op: 'set', data })(err);
      return Promise.resolve();
    }
  };
  const remoteDelete = (id) => (db ? deleteDoc(doc(db, col, id)).then(settled(id)).catch(refused({ id, op: 'delete' })) : Promise.resolve());
  // Once the server answers again, send the waiting writes. Failures stay in the outbox for the next try.
  let replaying = false;
  async function replay() {
    if (replaying || !db || !outbox.count()) return;
    replaying = true;
    for (const x of outbox.list()) {
      try {
        if (x.op === 'delete') await deleteDoc(doc(db, col, x.id));
        else await setDoc(doc(db, col, x.id), x.data);
        outbox.remove(x.id);
      } catch (err) {
        remoteError(err);
        break;
      }
    }
    replaying = false;
    setSync({});
  }

  if (db) {
    const constraints = [];
    if (order) constraints.push(orderBy(order.field, order.dir ?? 'asc'));
    if (max) constraints.push(qLimit(max));
    const q = constraints.length ? query(collection(db, col), ...constraints) : collection(db, col);
    const applySnap = (snap) => {
      if (snap.empty && snap.metadata.fromCache && state.length) return; // nothing cached yet: keep the local copy until the server answers
      state = outbox.overlay(snap.docs.map((d) => hydrate({ id: d.id, ...d.data() })), hydrate).sort(sorter);
      saveLocal(state);
      setSync({
        status: 'live',
        note: snap.metadata.fromCache ? 'Showing the local copy, syncing when Firestore answers.' : snap.metadata.hasPendingWrites ? 'Saving…' : '',
      });
      if (!snap.metadata.fromCache) replay();
    };
    // Firestore ends the listener on permission-denied, so a rules fix would never reach an open
    // tab: listen again every 30 s after an error until the stream holds.
    let retry = null;
    const listen = () => {
      onSnapshot(q, { includeMetadataChanges: true }, applySnap, (err) => {
        remoteError(err);
        clearTimeout(retry);
        retry = setTimeout(listen, 30_000);
      });
    };
    listen();
    // A phone tab that was in the background can sit on a dropped stream for minutes before the SDK
    // reconnects; a shift widget read on the sofa must not say someone is on when they left. On
    // return to the foreground ask the server directly; the live stream carries on afterwards.
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') return;
        getDocsFromServer(q).then(applySnap).catch(() => { /* offline: the stream will catch up */ });
      });
    }
    setTimeout(() => {
      if (sync.status === 'connecting') {
        setSync({ status: 'error', note: 'Firestore is not answering. Create the database in the Firebase console (Build > Firestore Database); the local copy syncs once it connects.' });
      }
    }, 8000);
  }
  if (typeof window !== 'undefined') {
    // Another tab saved: pick it up (this is how two logins on one machine stay in step without Firestore).
    window.addEventListener('storage', (e) => {
      if (e.key === key && (!db || sync.status !== 'live')) {
        state = loadLocal();
        emit();
      }
    });
  }

  const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
  const getState = () => state;
  const getSync = () => sync;
  registerSync({ col, subscribe, getSync });

  return {
    col,
    use: () => useSyncExternalStore(subscribe, getState, getState),
    useSync: () => useSyncExternalStore(subscribe, getSync, getSync),
    get: () => state,
    subscribe,
    set(item) {
      const next = state.some((x) => x.id === item.id) ? state.map((x) => (x.id === item.id ? item : x)) : [...state, item];
      commitLocal(next);
      remoteSet(item);
      return item;
    },
    update(id, patch) {
      let changed = null;
      commitLocal(state.map((x) => (x.id === id ? (changed = { ...x, ...(typeof patch === 'function' ? patch(x) : patch) }) : x)));
      if (changed) remoteSet(changed);
      return changed;
    },
    remove(id) {
      commitLocal(state.filter((x) => x.id !== id));
      remoteDelete(id);
    },
    replaceAll(items) {
      const before = state;
      commitLocal(items);
      if (!db) return;
      const keep = new Set(items.map((x) => x.id));
      const batch = writeBatch(db);
      items.forEach((x) => batch.set(doc(db, col, x.id), clean(serialize(x))));
      before.filter((x) => !keep.has(x.id)).forEach((x) => batch.delete(doc(db, col, x.id)));
      batch.commit().catch(remoteError);
    },
  };
}
