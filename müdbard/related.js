// What the focus view shows around a thing: the person's own things that have something in common with it, and tags that
// would likely fit. Everything comes from their boards. Nothing is looked up anywhere else.
import {low, hasTag, tagsOn} from './groups.js';
import {lab, rgb, looks, WORDS} from './color.js';

const colors = i => i.type === 'color' ? [{hex: i.hex, w: 1}] : (i.pal || []).slice(0, 4);
/** What an item's own colors say: {sure, maybe}. */
export const looksOf = i => looks(colors(i).length ? i.type === 'color' ? colors(i) : i.pal : []);
const points = new Map(), point = hex => { if (!points.has(hex)) points.set(hex, lab(rgb(hex))); return points.get(hex); };
/** How far a's main colors are from the nearest ones in b, weighted by how much of a they cover. */
function far(a, b) {
  let sum = 0, all = 0;
  for (const c of a) { const p = point(c.hex); sum += c.w * Math.min(...b.map(d => { const q = point(d.hex); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); })); all += c.w; }
  return all ? sum / all : 1;
}
const apart = (i, j) => { const a = colors(i), b = colors(j); return a.length && b.length ? (far(a, b) + far(b, a)) / 2 : 1; };
const CLOSE = .075;
const shared = (i, j) => (i.tags || []).filter(t => hasTag(j, t)).length;

/** Everything else someone has, as {i, b}: the open board first, no headings. */
export const others = (item, board, boards) => [board, ...boards.filter(b => b !== board)].flatMap(b => b.items.filter(i => i !== item && i.id !== item.id && !i.head).map(i => ({i, b})));

/** Up to `max` things in common, the most telling first: {kind: 'tag' | 'group' | 'color', name, here, found}.
    `found` lists matches with the open board's first, and `here` counts those. */
export function related(item, board, boards, max) {
  const all = others(item, board, boards), out = [];
  const make = (kind, name, found) => ({kind, name, found, here: found.filter(f => f.b === board).length});
  const best = l => l.sort((x, y) => (y.b === board) - (x.b === board) || shared(item, y.i) - shared(item, x.i));
  // A tag that few things have says more than one that everything has.
  const tags = (item.tags || []).map(t => make('tag', t, best(all.filter(o => hasTag(o.i, t))))).filter(r => r.found.length).sort((a, b) => a.found.length - b.found.length);
  const mates = item.group ? best(all.filter(o => o.b === board && o.i.group === item.group)) : [];
  if (mates.length) out.push(make('group', item.group, mates));
  const like = all.map(o => ({...o, d: apart(item, o.i)})).filter(o => o.d < CLOSE).sort((x, y) => x.d - y.d);
  if (like.length) out.push(make('color', 'Similar colors', like));
  return [...tags.slice(0, max - out.length), ...out];
}

/** Tags and groups to offer: what the item's own colors say, then every tag and every group on the open board, likeliest first, judged by the things most like this one. */
export function ideas(item, board, boards) {
  const tags = new Map(), groups = new Map(), all = others(item, board, boards);
  for (const [k, t] of tagsOn(all.map(o => o.i))) tags.set(k, {name: t.name, score: Math.min(t.n, 20) / 100});
  for (const {i, b} of all) {
    const like = shared(item, i) + (b === board && item.group && i.group === item.group ? 1.5 : 0) + (apart(item, i) < CLOSE ? .75 : 0);
    for (const t of i.tags || []) tags.get(low(t)).score += like;
    if (b === board && i.group) groups.set(i.group, (groups.get(i.group) || 0) + like);
  }
  for (const t of tagsOn(all.map(o => o.i)).values()) if (t.n === 1) tags.get(low(t.name)).score *= .1; // a tag on one thing is usually its own name
  for (const i of board.items) if (i.head && !groups.has(i.group)) groups.set(i.group, 0);
  const look = looksOf(item), seen = [...look.sure, ...look.maybe].filter(t => !hasTag(item, t)).map(t => tags.get(low(t))?.name || t);
  // Another thing's color says nothing about this one, so those words are found by typing them but never offered.
  const unlike = new Set(colors(item).length ? WORDS.filter(w => !seen.some(t => low(t) === low(w))).map(low) : []);
  return {
    unlike, tags: [...seen, ...[...tags.values()].filter(t => !hasTag(item, t.name) && !seen.includes(t.name)).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).map(t => t.name)],
    groups: [...groups].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(g => g[0]),
  };
}

/** Ids of things whose line of tags has something else lying over its place. Theirs is drawn inside instead. */
export function crowded(items) {
  const out = new Set();
  for (const i of items) if (i.tags?.length) {
    const X = i.x + Math.min(i.w, i.tags.join(', ').length * 6 + 12), y = i.y - 18;
    if (items.some(o => o !== i && o.x < X && o.x + o.w > i.x && o.y < i.y && o.y + o.h > y)) out.add(i.id);
  }
  return out;
}
