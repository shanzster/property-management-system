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
 *   tasks.useSync()        -> { mode, status, note, project }
 *   tasks.set(record)      -> upsert (record.id required)
 *   tasks.update(id, patch)
 *   tasks.remove(id)
 *   tasks.replaceAll(list) -> for undo / bulk changes
 */
import { useSyncExternalStore } from 'react';
import { collection, deleteDoc, doc, getDocsFromServer, limit as qLimit, onSnapshot, orderBy, query, setDoc, writeBatch } from 'firebase/firestore';
import { db, describeFirestoreError, projectId } from '../services/firebase';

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

  let state = loadLocal();
  let sync = db
    ? { mode: 'firebase', status: 'connecting', note: '', project: projectId }
    : { mode: 'local', status: 'off', note: 'Firebase is not configured (VITE_FIREBASE_* in .env).', project: null };
  const listeners = new Set();
  const emit = () => listeners.forEach((l) => l());
  const setSync = (patch) => { sync = { ...sync, ...patch }; emit(); };
  const remoteError = (err) => setSync({ status: 'error', note: describeFirestoreError(err) });

  function commitLocal(next) {
    state = [...next].sort(sorter);
    saveLocal(state);
    emit();
  }

  // setDoc throws synchronously on invalid data, so catch both paths and surface them as a sync error instead of a lost record.
  const remoteSet = (item) => {
    if (!db) return Promise.resolve();
    try {
      return setDoc(doc(db, col, item.id), clean(serialize(item))).catch(remoteError);
    } catch (err) {
      remoteError(err);
      return Promise.resolve();
    }
  };
  const remoteDelete = (id) => (db ? deleteDoc(doc(db, col, id)).catch(remoteError) : Promise.resolve());

  if (db) {
    const constraints = [];
    if (order) constraints.push(orderBy(order.field, order.dir ?? 'asc'));
    if (max) constraints.push(qLimit(max));
    const q = constraints.length ? query(collection(db, col), ...constraints) : collection(db, col);
    const applySnap = (snap) => {
      if (snap.empty && snap.metadata.fromCache && state.length) return; // nothing cached yet: keep the local copy until the server answers
      state = snap.docs.map((d) => hydrate({ id: d.id, ...d.data() })).sort(sorter);
      saveLocal(state);
      setSync({
        status: 'live',
        note: snap.metadata.fromCache ? 'Showing the local copy, syncing when Firestore answers.' : snap.metadata.hasPendingWrites ? 'Saving…' : '',
      });
    };
    onSnapshot(q, { includeMetadataChanges: true }, applySnap, remoteError);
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
