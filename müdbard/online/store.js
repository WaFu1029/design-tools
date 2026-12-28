// Boards and image files, kept in this browser's IndexedDB. Falls back to memory when it is unavailable.
let db = null;
let side = null; // what was last the same here and online, in its own database so older open tabs can't block an upgrade
const mem = {boards: new Map(), blobs: new Map(), bases: new Map()};
export let persistent = true;

const done = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export async function open() {
  try {
    const r = indexedDB.open('mudbard', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('boards', {keyPath: 'id'}); r.result.createObjectStore('blobs', {keyPath: 'id'}); };
    db = await done(r);
    const s = indexedDB.open('mudbard-sync', 1);
    s.onupgradeneeded = () => s.result.createObjectStore('bases', {keyPath: 'id'});
    side = await done(s);
  } catch { persistent = false; db = null; }
}
const os = (name, mode = 'readonly') => (name === 'bases' ? side : db).transaction(name, mode).objectStore(name);
export const all = async name => db ? done(os(name).getAll()) : [...mem[name].values()];
export const get = async (name, id) => db ? done(os(name).get(id)) : mem[name].get(id);
export const put = async (name, v) => { if (db) await done(os(name, 'readwrite').put(v)); else mem[name].set(v.id, structuredClone(v)); };
export const del = async (name, id) => { if (db) await done(os(name, 'readwrite').delete(id)); else mem[name].delete(id); };

/** Removes image files no board uses. Files newer than a day stay, so undo and other tabs keep working. */
export async function sweep() {
  const used = new Set((await all('boards')).flatMap(b => b.items.map(i => i.src).filter(Boolean)));
  for (const f of await all('blobs')) if (!used.has(f.id) && Date.now() - f.at > 864e5) await del('blobs', f.id);
}
