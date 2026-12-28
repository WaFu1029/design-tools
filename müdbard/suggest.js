// What the focus view offers for an item: tags worth following, and pictures for a tag or a description.
// Signed in, pictures come from the online search. Signed out, they come from the sample artwork.
import {names, sample, tagsOf} from './samples.js';

const low = s => s.toLowerCase();
const words = s => low(s).split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1).map(w => w.replace(/(?<=..)s$/, ''));

/** Up to `max` tags: some the item has, then ones that often sit beside them. Signed out, only tags with samples left to show. */
export function follow(item, used, max, db) {
  const mine = (item.tags || []).map(low), count = new Map(), score = new Map();
  for (const n of names) {
    const ts = tagsOf(n), near = ts.filter(t => mine.includes(low(t))).length;
    for (const t of ts) { if (!used.has(n)) count.set(t, (count.get(t) || 0) + 1); if (!mine.includes(low(t))) score.set(t, (score.get(t) || 0) + near); }
  }
  const some = t => db || count.get(t) >= 2, left = t => count.get(t) || 0;
  const own = (db ? item.tags || [] : [...count.keys()].filter(t => mine.includes(low(t)))).filter(some).sort((a, b) => left(b) - left(a)).slice(0, 2);
  const near = [...score].filter(([t]) => some(t)).sort((a, b) => b[1] - a[1] || left(b[0]) - left(a[0])).map(s => s[0]);
  return [...own, ...near].slice(0, max);
}

/** Pictures for a tag or a few words, minus what the board already has. Each has key, w, h, tags and url,
    plus a blob for a sample, or title, credit, license and page for something found online. */
export async function find(text, used, max, db) {
  if (db) return online(text, used, max, db);
  const want = words(text);
  const hits = names.filter(n => !used.has(n)).map(n => { const has = words(tagsOf(n).join(' ') + ' ' + n); return [want.filter(w => has.some(x => x === w || (w.length > 3 && x.startsWith(w)))).length, n]; })
    .filter(h => h[0]).sort((a, b) => b[0] - a[0]).slice(0, max);
  return Promise.all(hits.map(async ([, n]) => ({key: n, ...await sample(n)})));
}

const asked = new Map(); // the search is shared by everyone, so never ask twice for the same words
async function online(text, used, max, db) {
  const k = low(text.trim());
  if (!asked.has(k)) asked.set(k, import('./online/find.js').then(m => m.find(db, text, 1)).catch(e => { asked.delete(k); throw e; }));
  return (await asked.get(k)).filter(p => !used.has(p.page)).slice(0, max)
    .map(p => ({key: p.page, w: 240, h: Math.round(240 / (p.r || 1)), tags: p.tags || [], url: p.thumb, full: p.url, title: p.title, credit: p.credit, license: p.license, page: p.page}));
}
/** The file behind an online picture, or behind any image or page link. */
export const grab = async (db, url) => (await import('./online/find.js')).grab(db, url);
