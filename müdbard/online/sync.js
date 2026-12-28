// Keeps boards the same here and online for someone who is signed in. The browser's copy stays the one the page
// works on, so everything still works offline. For each board we remember what was last the same in both places
// (its "base"); anything that differs from it here is ours to send, and anything that differs there is theirs to take.
import * as store from './store.js';

const ME = crypto.randomUUID?.() || String(Math.random());
const bare = ({id, ...data}) => data;
const shape = ({name, places}) => key({name, places});
/** Key order can change on the way through the database, so compare with keys sorted. */
const key = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1)) : x);
const isId = s => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(s);

/**
 * page: {boards(), clean(item), cleanConfig(config), set(board), drop(id), took(board, changes, z), tookConfigs(board, changes), first(count), stuck(message)}
 * set adds a board from online, drop removes one deleted online, took and tookConfigs hand over what arrived on a board the page has,
 * and first runs once, after the first look online and before anything is sent.
 */
export function sync(db, user, page) {
  const bases = new Map(), sent = new Set(), files = db.storage.from('images');
  let configs = true; // whether this server has them. The page can be ahead of its database.
  let line = Promise.resolve(), channel = null, off = false, dirty = false, pushT = 0, retry = 0, warned = '';

  const queue = job => line = line.then(() => off ? null : job()).then(() => { retry = 0; warned = ''; }, e => {
    if (off) return;
    console.warn('Müdbard sync', e);
    // The database's own limits are worth saying out loud. Anything else is likely the network: try again later.
    if (e.code === 'P0001' && warned !== e.message) page.stuck(warned = e.message);
    dirty = true; clearTimeout(pushT); pushT = setTimeout(() => queue(all), Math.min(6e4, 2000 * 2 ** retry++));
  });
  const ok = ({data, error}) => { if (error) throw error; return data; };
  const keep = b => bases.get(b.id) === b && store.put('bases', {...b, items: [...b.items], configs: [...b.configs]});

  /* ---------- Sending ---------- */
  async function sendFile(src) {
    if (sent.has(src) || !isId(src)) return;
    const f = await store.get('blobs', src); if (!f) return;
    for (const [name, blob] of [[src, f.blob], [src + '.t', await preview(f.blob)]]) {
      const {error} = await files.upload(`${user}/${name}`, blob, {contentType: blob.type, cacheControl: '31536000'});
      if (error && !/exists/i.test(error.message)) throw /row-level security/i.test(error.message) ? {code: 'P0001', message: 'Your account is out of room for images, so new ones stay in this browser only.'} : error;
    }
    sent.add(src);
  }
  async function push(b) {
    let base = bases.get(b.id);
    if (!base) {
      ok(await db.from('boards').upsert({id: b.id, name: b.name, writer: ME}));
      bases.set(b.id, base = {id: b.id, name: b.name, items: new Map(), configs: new Map(), config: null}); await keep(base);
    } else if (base.name !== b.name) { const name = b.name; ok(await db.from('boards').update({name, writer: ME}).eq('id', b.id)); base.name = name; }
    // Before the things, so another device never sees a new arrangement without the configuration it belongs to.
    const mine = configs ? b.configs || [] : [], config = mine.some(c => c.id === b.config) ? b.config : null;
    for (const c of mine) { const k = shape(c); if (base.configs.get(c.id) !== k) { ok(await db.from('configs').upsert({id: c.id, board_id: b.id, name: c.name, places: c.places, writer: ME})); base.configs.set(c.id, k); } }
    if (configs && base.config !== config) { ok(await db.from('boards').update({config_id: config, writer: ME}).eq('id', b.id)); base.config = config; }
    if (configs) for (const id of [...base.configs.keys()]) if (!(b.configs || []).some(c => c.id === id)) { ok(await db.from('configs').delete().eq('id', id)); base.configs.delete(id); }
    const rows = [], here = new Set(); let z = -Infinity;
    for (const i of b.items) {
      here.add(i.id); const was = base.items.get(i.id), k = key(bare(i));
      const at = was && was.z > z ? was.z : Number.isFinite(z) ? z + 1 : 0; z = at;
      if (!was || was.k !== k || was.z !== at) rows.push({id: i.id, board_id: b.id, z: at, data: JSON.parse(k), writer: ME});
    }
    const gone = [...base.items.keys()].filter(id => !here.has(id));
    for (const r of rows) if (r.data.type === 'image' && !base.items.has(r.id)) await sendFile(r.data.src);
    for (let n = 0; n < rows.length; n += 200) {
      const some = rows.slice(n, n + 200); ok(await db.from('items').upsert(some));
      for (const r of some) base.items.set(r.id, {z: r.z, k: key(r.data)});
    }
    for (let n = 0; n < gone.length; n += 100) { const some = gone.slice(n, n + 100); ok(await db.from('items').delete().in('id', some)); some.forEach(id => base.items.delete(id)); }
    if (rows.length || gone.length) { ok(await db.from('boards').update({writer: ME}).eq('id', b.id)); }
    await keep(base);
  }
  async function pushAll() {
    dirty = false;
    // Only boards someone deleted on purpose go online too. One that is merely missing here comes back with the next pull.
    for (const b of [...bases.values()]) if (b.deleted) { ok(await db.from('boards').delete().eq('id', b.id)); if (b.deleted) { bases.delete(b.id); await store.del('bases', b.id); } }
    for (const b of page.boards()) if (isId(b.id) && !b.sample) await push(b);
  }

  /* ---------- Taking ---------- */
  /** Folds rows from online into a board. With `whole`, anything missing from the rows was deleted there. */
  async function take(b, base, rows, whole, gone = []) {
    const mine = new Map(b.items.map(i => [i.id, i])), changes = {put: [], del: []};
    for (const r of rows) {
      const data = page.clean({...r.data, id: r.id}); if (!data) continue;
      const k = key(bare(data)), was = base.items.get(r.id), i = mine.get(r.id);
      if (was && !i) continue; // deleted here, and about to be deleted there
      base.items.set(r.id, {z: r.z, k});
      if (i && (key(bare(i)) === k || (was && key(bare(i)) !== was.k))) continue; // the same, or changed here since: ours goes out next
      changes.put.push(data);
    }
    if (whole) { const there = new Set(rows.map(r => r.id)); gone = [...base.items.keys()].filter(id => !there.has(id)); }
    for (const id of gone) {
      const was = base.items.get(id), i = mine.get(id); if (!was) continue;
      base.items.delete(id); if (i && key(bare(i)) === was.k) changes.del.push(id);
    }
    if (changes.put.length || changes.del.length) page.took(b, changes, id => base.items.get(id)?.z ?? Infinity);
    await keep(base);
  }
  /** The same for configurations. `config` is the one the board is in online, when that is known. */
  async function takeConfigs(b, base, rows, whole, gone = [], config) {
    const mine = new Map((b.configs || []).map(c => [c.id, c])), changes = {put: [], del: []};
    for (const r of rows) {
      const c = page.cleanConfig(r); if (!c) continue;
      const k = shape(c), was = base.configs.get(c.id), m = mine.get(c.id); if (was && !m) continue;
      base.configs.set(c.id, k); if (m && (shape(m) === k || was && shape(m) !== was)) continue;
      changes.put.push(c);
    }
    if (whole) { const there = new Set(rows.map(r => r.id)); gone = [...base.configs.keys()].filter(id => !there.has(id)); }
    for (const id of gone) { const was = base.configs.get(id), m = mine.get(id); if (!was) continue; base.configs.delete(id); if (m && shape(m) === was) changes.del.push(id); }
    if (config !== undefined && config !== base.config) { if ((b.config || null) === base.config) changes.config = config; base.config = config; }
    if (changes.put.length || changes.del.length || 'config' in changes) page.tookConfigs(b, changes);
    await keep(base);
  }
  const configsOf = async id => configs ? ok(await db.from('configs').select('id, name, places').eq('board_id', id).limit(100)) : [];
  async function rowsOf(id) {
    const out = [];
    for (let n = 0; ; n += 1000) { const some = ok(await db.from('items').select('id, z, data').eq('board_id', id).order('z').order('id').range(n, n + 999)); out.push(...some); if (some.length < 1000) return out; }
  }
  async function pull() {
    const there = ok(await db.from('boards').select(configs ? 'id, name, config_id' : 'id, name').order('created_at')), ids = new Set(there.map(b => b.id));
    for (const id of [...bases.keys()]) if (!ids.has(id)) { // deleted online
      bases.delete(id); await store.del('bases', id); if (page.boards().some(b => b.id === id)) await page.drop(id);
    }
    for (const t of there) {
      let b = page.boards().find(x => x.id === t.id), base = bases.get(t.id);
      if (base?.deleted) continue;
      const rows = await rowsOf(t.id), saved = await configsOf(t.id);
      if (!base || !b) bases.set(t.id, base = {id: t.id, name: t.name, items: new Map(), configs: new Map(), config: null});
      if (!b) { b = {id: t.id, name: t.name, items: [], at: Date.now(), configs: saved.map(page.cleanConfig).filter(Boolean), config: t.config_id || null}; base.config = b.config; for (const c of b.configs) base.configs.set(c.id, shape(c)); for (const r of rows) { const i = page.clean({...r.data, id: r.id}); if (i) { b.items.push(i); base.items.set(r.id, {z: r.z, k: key(bare(i))}); } } await keep(base); await page.set(b); continue; }
      if (t.name !== base.name) { if (b.name === base.name) { b.name = t.name; page.took(b, {put: [], del: []}); } base.name = t.name; }
      if (configs) await takeConfigs(b, base, saved, true, [], t.config_id || null);
      await take(b, base, rows, true);
    }
    return there.length;
  }
  const all = async () => { await pull(); await pushAll(); };

  /** Someone else wrote: an AI app, or this account on another device. */
  function heard({table, eventType, new: row, old}) {
    if (row?.writer === ME) return;
    if (table === 'boards') return void queue(eventType === 'INSERT' || eventType === 'DELETE' && bases.has(old.id) ? pull : async () => {
      const b = page.boards().find(x => x.id === row?.id), base = bases.get(row?.id);
      if (b && base && row.name !== base.name) { if (b.name === base.name) b.name = row.name; base.name = row.name; await keep(base); page.took(b, {put: [], del: []}); }
      if (b && base && configs && 'config_id' in row) await takeConfigs(b, base, [], false, [], row.config_id);
    });
    if (table === 'configs') return void queue(async () => {
      for (const base of [...bases.values()]) if (eventType === 'DELETE' ? base.configs.has(old.id) : base.id === row.board_id) {
        const b = page.boards().find(x => x.id === base.id); if (b) await (eventType === 'DELETE' ? takeConfigs(b, base, [], false, [old.id]) : takeConfigs(b, base, [row], false));
      }
    });
    queue(async () => {
      if (eventType === 'DELETE') { for (const base of bases.values()) if (base.items.has(old.id)) { const b = page.boards().find(x => x.id === base.id); if (b) await take(b, base, [], false, [old.id]); } return; }
      const b = page.boards().find(x => x.id === row.board_id), base = bases.get(row.board_id);
      if (b && base) await take(b, base, [row], false);
    });
  }

  return {
    async start() {
      for (const b of await store.all('bases')) bases.set(b.id, {...b, items: new Map(b.items), configs: new Map(b.configs), config: b.config || null});
      let count = 0;
      await queue(async () => {
        const {error} = await db.from('configs').select('id').limit(1); configs = !['PGRST205', '42P01'].includes(error?.code); if (configs && error) throw error;
        count = await pull();
      });
      await page.first(count);
      queue(pushAll);
      channel = db.channel('boards');
      for (const table of ['boards', 'items', ...configs ? ['configs'] : []]) channel.on('postgres_changes', {event: '*', schema: 'public', table}, heard);
      let up = 0; channel.subscribe(s => { if (s === 'SUBSCRIBED' && up++) queue(all); }); // catch up after a dropped connection
      addEventListener('online', wake); document.addEventListener('visibilitychange', wake);
      queue(async () => { const old = ok(await db.rpc('unused_images')); if (old.length) ok(await files.remove(old)); });
    },
    /** Call after any change here. */
    push() { dirty = true; clearTimeout(pushT); pushT = setTimeout(() => queue(pushAll), 500); },
    async fetch(src) {
      const {data} = await files.download(`${user}/${src}`); if (!data) return null;
      sent.add(src); const f = {id: src, blob: data, at: Date.now()}; await store.put('blobs', f); return f;
    },
    /** The small version of a file, for a preview. Nothing is kept. */
    async thumb(src) { return (await files.download(`${user}/${src}.t`)).data; },
    /** Swaps a file for a lighter one, with its preview. */
    async replace(src, blob) {
      for (const [name, b] of [[src, blob], [src + '.t', await preview(blob)]]) await files.upload(`${user}/${name}`, b, {contentType: b.type, upsert: true, cacheControl: '31536000'});
    },
    async remove(id) {
      const mark = async () => { const b = bases.get(id); if (b) { b.deleted = true; await keep(b); this.push(); } return b; };
      if (!await mark()) queue(mark); // a new board may be on its way online right now
    },
    async restore(id) { const b = bases.get(id); if (b) { b.deleted = false; await keep(b); } this.push(); },
    async flush() { clearTimeout(pushT); if (dirty) await queue(pushAll); await line; return !dirty; },
    async stop() { off = true; clearTimeout(pushT); removeEventListener('online', wake); document.removeEventListener('visibilitychange', wake); if (channel) await db.removeChannel(channel); },
  };
  function wake() { if (!document.hidden) queue(all); }
}

async function preview(blob) {
  const url = URL.createObjectURL(blob), i = new Image(); i.src = url; await i.decode(); URL.revokeObjectURL(url);
  const k = Math.min(1, 320 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', .8));
}
