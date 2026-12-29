// Finding pictures that fit a word, on this device. A small image model (SigLIP 2, in seeing/) turns every picture into 768
// numbers, once. The words were turned into numbers of the same kind ahead of time, so a search only fetches the one small
// file its word is in and compares. No picture leaves the browser. see-worker.js does the heavy part.
const HERE = new URL('seeing/', import.meta.url), CACHE = 'mudbard-seeing-1', D = 768;
const MODEL = ['model-1.bin', 'model-2.bin', 'model-3.bin', 'model-4.bin'], WASM = 'ort-wasm.gz', RANDOM = 'random.bin';
const FILES = [...MODEL, WASM, RANDOM], BYTES = 56838462; // set by tools/seeing/pack.py
export const SIZE = Math.round(BYTES / 1e6); // what there is to download, in MB

/* ---------- The download ---------- */
const url = n => new URL(n, HERE).href;
const flag = on => { try { on ? localStorage.setItem('mudbard-seeing', 'on') : localStorage.removeItem('mudbard-seeing'); } catch {} };
export const able = 'caches' in globalThis && 'Worker' in globalThis && 'OffscreenCanvas' in globalThis && 'DecompressionStream' in globalThis && 'WebAssembly' in globalThis;
/** Whether everything is on this device already. A browser short of room can throw it away. */
export async function here() {
  let on = false; try { on = localStorage.getItem('mudbard-seeing') === 'on'; } catch {}
  if (!on || !able) return false;
  const c = await caches.open(CACHE); for (const f of FILES) if (!await c.match(url(f))) { flag(false); return false; }
  return true;
}
let getting = null;
/** Downloads what is missing. `busy` hears how many bytes are here. Files that made it stay if it stops halfway. */
export function download(busy) {
  return getting ||= (async () => {
    const c = await caches.open(CACHE); let got = 0;
    for (const f of FILES) {
      const had = await c.match(url(f)); if (had) { got += (await had.blob()).size; busy(got); continue; }
      const r = await fetch(url(f)); if (!r.ok || !r.body) throw new Error(`${f}: ${r.status}`);
      const chunks = [], rd = r.body.getReader(); for (;;) { const {done, value} = await rd.read(); if (done) break; chunks.push(value); got += value.length; busy(got); }
      await c.put(url(f), new Response(new Blob(chunks)));
    }
    flag(true); navigator.storage?.persist?.().catch(() => {});
  })().finally(() => { getting = null; });
}
/** Takes the download, and what it learned about the pictures, off this device. */
export async function remove() { flag(false); stop(); seen.clear(); loaded = null; await caches.delete(CACHE); await (await base())?.clear(); }

/* ---------- What is known about each picture ---------- */
// {whole: view, close: [view] or null}, by the picture's file id. A view is {a, mu, sd}. Kept in a database of its own, never sent online.
const seen = new Map(), failed = new Set(); let loaded = null, db = null;
const done = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function base() {
  try {
    if (!db) { const r = indexedDB.open('mudbard-seen', 1); r.onupgradeneeded = () => r.result.createObjectStore('seen', {keyPath: 'id'}); db = await done(r); }
    const os = m => db.transaction('seen', m).objectStore('seen');
    return {all: () => done(os('readonly').getAll()), put: v => done(os('readwrite').put(v)), del: k => done(os('readwrite').delete(k)), clear: () => done(os('readwrite').clear())};
  } catch { return null; } // it still works without, and reads the pictures again next time
}
const pack = v => { let m = 0; for (const x of v.a) m = Math.max(m, Math.abs(x)); return {a: Int8Array.from(v.a, x => Math.round(x / m * 127)), mu: v.mu, sd: v.sd}; };
function unit(a) { let s = 0; for (const x of a) s += x * x; s = Math.sqrt(s) || 1; for (let i = 0; i < a.length; i++) a[i] /= s; return a; }
const unpack = v => ({...v, a: unit(Float32Array.from(v.a))});
const load = () => loaded ||= (async () => { for (const r of await (await base())?.all().catch(() => []) || []) seen.set(r.id, {whole: unpack(r.whole), close: r.close && r.close.map(unpack)}); })();
const keep = async id => { const r = seen.get(id); await (await base())?.put({id, whole: pack(r.whole), close: r.close && r.close.map(pack)}).catch(() => {}); };
/** Forgets pictures that aren't on any board any more. */
export async function prune(used) { const b = await base().catch(() => null); if (!b) return; await load(); for (const id of [...seen.keys()]) if (!used.has(id)) { seen.delete(id); await b.del(id).catch(() => {}); } }

/* ---------- Reading pictures ---------- */
let crew = [], queue = [], rest = 0; const tasks = new Map(), early = new Map();
/** How many pictures to read at once. Each reader needs a few hundred MB of memory. */
const hands = () => matchMedia('(pointer:coarse)').matches || (navigator.deviceMemory || 8) < 4 ? 1 : Math.max(1, Math.min(3, Math.floor((navigator.hardwareConcurrency || 2) / 2)));
function stop() { clearTimeout(rest); for (const w of crew) w.terminate(); crew = []; for (const t of tasks.values()) t.no(new Error('stopped')); tasks.clear(); queue = []; }
function hire() {
  const w = new Worker(new URL('see-worker.js', import.meta.url), {type: 'module'}); w.task = null; crew.push(w);
  const broke = e => { console.warn('Müdbard can’t read pictures here', e); stop(); };
  w.onerror = e => broke(e.message); w.onmessage = ({data}) => {
    if (data.ready) return; if (data.broken) return broke(data.broken);
    const t = w.task; w.task = null; if (t) finish(t, data); next(w);
  };
  w.postMessage({start: {cache: CACHE, model: MODEL, wasm: WASM, rand: RANDOM}}); next(w);
}
async function next(w) {
  if (w.task) return; const t = queue.shift();
  if (!t) { if (crew.every(x => !x.task)) { clearTimeout(rest); rest = setTimeout(() => { if (!queue.length && crew.every(x => !x.task)) stop(); }, 8000); } return; }
  w.task = t; const blob = await t.blob().catch(() => null); if (!crew.includes(w)) return;
  if (blob) w.postMessage({id: t.id, close: t.close, blob}); else { w.task = null; finish(t, {error: 'no file'}); next(w); }
}
function finish(t, {views, error}) {
  tasks.delete(t.key);
  if (error) { if (!t.close) failed.add(t.id); }
  else if (!t.close) { seen.set(t.id, {whole: views[0], close: early.get(t.id) || null}); early.delete(t.id); keep(t.id); }
  else if (seen.has(t.id)) { seen.get(t.id).close = views; keep(t.id); }
  else early.set(t.id, views); // its pieces were done before the whole
  t.ok();
}
function ask(id, blob, close) {
  const key = id + (close ? '+' : ''); if (tasks.has(key)) return tasks.get(key).promise;
  const t = {id, key, blob, close}; t.promise = new Promise((ok, no) => { t.ok = ok; t.no = no; }); tasks.set(key, t);
  if (close) queue.push(t); else { const at = queue.findIndex(q => q.close); at < 0 ? queue.push(t) : queue.splice(at, 0, t); } // whole pictures first
  return t.promise;
}
/** Reads the pictures that haven't been read: [{id, blob()}]. Resolves once each has been seen whole. `busy(n, all)` counts those.
    `closer`, in what it returns, resolves once they have been seen up close too, with its own count in `closerBusy`. `few` uses one reader, for work nobody waits for. */
export async function look(pictures, {busy, closerBusy, few} = {}) {
  await load(); clearTimeout(rest);
  const count = (list, tell) => { let n = 0; tell?.(0, list.length); return Promise.all(list.map(p => p.then(() => tell?.(++n, list.length)))); };
  const fresh = pictures.filter(p => !failed.has(p.id)), whole = fresh.filter(p => !seen.has(p.id)).map(p => ask(p.id, p.blob, false)), close = fresh.filter(p => !seen.get(p.id)?.close).map(p => ask(p.id, p.blob, true));
  const wholes = count(whole, busy), closer = count(close, closerBusy); closer.catch(() => {});
  if (queue.length) { for (const w of crew) next(w); while (crew.length < (few ? 1 : hands()) && crew.length < queue.length + crew.length) hire(); }
  await wholes; return {closer};
}

/* ---------- Words ---------- */
let list = null; const books = new Map();
const lower = s => s.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
async function file(name, how) {
  const c = await caches.open(CACHE), had = await c.match(url(name)); if (had) return had[how]();
  const r = await fetch(url(name)); if (!r.ok) throw new Error(`${name}: ${r.status}`); c.put(url(name), r.clone()).catch(() => {}); return r[how]();
}
const index = () => list ||= file('words/index.json', 'json').catch(e => { list = null; throw e; });
/** A word file: the length of its list, the list as JSON, then 768 four-bit numbers for each word, counted in steps from the average word. */
async function numbers(word) {
  const {first, mean, step} = await index(); let lo = 0, hi = first.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; first[m] <= word ? lo = m : hi = m - 1; }
  if (!books.has(lo)) books.set(lo, file(`words/${lo}.bin`, 'arrayBuffer').then(b => { const n = new DataView(b).getUint32(0, true); return {words: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), bits: new Uint8Array(b, 4 + n)}; }).catch(e => { books.delete(lo); throw e; }));
  const {words, bits} = await books.get(lo), k = words.indexOf(word); if (k < 0) return null;
  const a = new Float32Array(D), at = k * D / 2; for (let i = 0; i < D / 2; i++) { const k = i * 2, b = bits[at + i]; a[k] = ((b & 15) - 8) * step[k] + mean[k]; a[k + 1] = ((b >> 4) - 8) * step[k + 1] + mean[k + 1]; } return unit(a);
}
/** The same word written a little differently. */
const forms = w => [...new Set([w, w.replace(/-/g, ' '), w.replace(/[\s-]/g, ''), w.replace(/ies$/, 'y'), w.replace(/es$/, ''), w.replace(/s$/, ''), w + 's'])].filter(Boolean);
async function one(w) { for (const f of forms(w)) { const a = await numbers(f); if (a) return {a, w: f}; } return null; }
const SMALL = new Set(['a', 'an', 'the', 'of', 'and', 'with', 'in', 'on', 'for', 'to']);
/** What to compare pictures with for a word: {main, also}. `also` holds other ways to say it that find more, such as “dot matrix” for “dots”.
    A phrase nobody listed is made from its words. Null if it isn't known. */
export async function meaning(text) {
  const w = lower(text), {also} = await index(); let hit = await one(w);
  if (!hit) {
    const bits = w.split(/[\s-]+/).filter(x => x && !SMALL.has(x)); if (bits.length < 2) return null;
    const each = await Promise.all(bits.map(one)); if (each.some(x => !x)) return null;
    const a = new Float32Array(D); for (const x of each) for (let i = 0; i < D; i++) a[i] += x.a[i]; hit = {a: unit(a), w};
  }
  const more = Object.hasOwn(also, w) ? also[w] : Object.hasOwn(also, hit.w) ? also[hit.w] : [];
  return {main: hit.a, also: (await Promise.all(more.map(numbers))).filter(Boolean)};
}

/* ---------- Matching ---------- */
// Tuned on 54 real pictures and 41 words, labelled by eye: README.md says how well it does.
export const SURE = 1.6; // most words that are on a board have a picture above this, and most that aren't don't
const FLOOR = 1.2, LIKE = .5, UNLIKE = .3, SPREAD = .09;
const dot = (a, b) => { let s = 0; for (let i = 0; i < D; i++) s += a[i] * b[i]; return s; };
const fit = (v, q) => (dot(v.a, q) - v.mu) / v.sd;
/** How well a picture fits: as a whole, plus half of how much better its best piece fits. The best of many pieces is high by chance, so more pieces count for a little less. */
const both = (r, q) => { const w = fit(r.whole, q), l = r.close || []; let b = w; for (const v of l) b = Math.max(b, fit(v, q) - .3 * Math.log2(l.length)); return w + (b - w) / 2; };
/** Pictures from `ids` that fit, the best first: [{id, score}]. Pictures like the ones in `yes` move up, and ones like those in `no` move down. */
export function rank(ids, {main, also}, yes = [], no = [], floor = FLOOR) {
  const all = [...seen.values()], mid = new Float32Array(D); for (const r of all) for (let i = 0; i < D; i++) mid[i] += r.whole.a[i] / all.length;
  const mean = dot(mid, mid), of = l => l.filter(id => seen.has(id)).slice(-30).map(id => seen.get(id).whole.a), Y = of(yes), N = of(no);
  const like = (a, l) => l.length ? Math.max(...l.map(b => (dot(a, b) - dot(a, mid) - dot(b, mid) + mean) / SPREAD)) : 0; // how alike two pictures are, beyond how alike they all are
  return ids.filter(id => seen.has(id)).map(id => {
    const r = seen.get(id); let s = both(r, main); if (also.length) s = (s + Math.max(...also.map(q => both(r, q)))) / 2;
    return {id, score: s + LIKE * like(r.whole.a, Y) - UNLIKE * Math.max(0, like(r.whole.a, N))};
  }).filter(x => x.score >= floor).sort((a, b) => b.score - a.score);
}
export const unread = id => failed.has(id);
