/**
 * Writes that Firestore rejected, kept on this device and retried.
 *
 * The Firestore SDK queues writes while the browser is offline, but a write the
 * server refuses (rules denied, invalid data) is rolled back and dropped, so a
 * post typed while the rules were wrong used to vanish on the next reload. Each
 * store keeps its refused writes here (localStorage `<key>:outbox`), lays them
 * over every snapshot so they stay visible, and replays them once a server
 * snapshot arrives. Latest write per record wins.
 */
export function createOutbox(key) {
  const storeKey = `${key}:outbox`;
  let items = load();

  function load() {
    try {
      const raw = window.localStorage.getItem(storeKey);
      const data = raw ? JSON.parse(raw) : null;
      return data && data.v === 1 && Array.isArray(data.items) ? data.items : [];
    } catch {
      return [];
    }
  }
  function save() {
    try {
      if (items.length) window.localStorage.setItem(storeKey, JSON.stringify({ v: 1, items }));
      else window.localStorage.removeItem(storeKey);
    } catch {
      /* private mode or quota: keep the in-memory copy */
    }
  }

  return {
    /** Remember a refused write. `op` is 'set' (with serialized `data`) or 'delete'. */
    add({ id, op, data }) {
      items = [...items.filter((x) => x.id !== id), { id, op, data: data ?? null, at: new Date().toISOString() }];
      save();
    },
    /** Drop a write that went through. Returns true when something was waiting. */
    remove(id) {
      if (!items.some((x) => x.id === id)) return false;
      items = items.filter((x) => x.id !== id);
      save();
      return true;
    },
    list: () => items,
    count: () => items.length,
    /** Apply the waiting writes over a list of hydrated records. */
    overlay(records, hydrate) {
      if (!items.length) return records;
      const out = records.filter((r) => !items.some((x) => x.id === r.id));
      items.forEach((x) => { if (x.op === 'set' && x.data) out.push(hydrate({ ...x.data, id: x.id })); });
      return out;
    },
  };
}
