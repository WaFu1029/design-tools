// Tags and groups, as plain functions over a board's items. The connector (supabase/functions/mcp) reads and writes the
// same two fields: `tags`, up to MAX on each thing, and `group`, the one group a thing is in. A group's heading is an item
// of its own, with `head` set, so a group can also stand empty.
import {shownTags} from './auto.js';

export const GAP = 10, LABEL = 24, MAX = 20;
const HEAD = {type: 'type', head: true, hex: '#141414', font: 'BDO Grotesk', size: 40, h: 52};
const headWide = name => Math.max(280, Math.ceil(name.length * HEAD.size * .62));

export const low = s => s.toLowerCase();
export const tidyGroup = s => s.replace(/\s+/g, ' ').trim().slice(0, 60).trim();
export const hasTag = (i, tag) => shownTags(i).some(t => low(t) === low(tag));
export const heading = (id, name) => ({id, ...HEAD, group: name, text: name, w: headWide(name), x: 0, y: 0});

/** Every tag that shows on these items, with how many have it: Map of lowercase name to {name, n}. */
export function tagsOn(items) {
  const m = new Map();
  for (const i of items) for (const t of shownTags(i)) { const k = low(t), e = m.get(k); if (e) e.n++; else m.set(k, {name: t, n: 1}); }
  return m;
}
/** Every group on these items: Map of name to {name, n, head}. The heading isn't counted. */
export function groupsOn(items) {
  const m = new Map();
  for (const i of items) if (i.group) { const e = m.get(i.group) || {name: i.group, n: 0, head: null}; if (i.head) e.head = i; else e.n++; m.set(i.group, e); }
  return m;
}
/** A tag list with one tag renamed, merged into one already there, or, with no `to`, taken out. */
export function swapTag(tags, from, to) {
  const out = []; for (const t of tags) { const n = low(t) === low(from) ? to : t; if (n && !out.some(o => low(o) === low(n))) out.push(n); } return out;
}

export const box = items => ({
  x: Math.min(...items.map(i => i.x)), y: Math.min(...items.map(i => i.y - (i.tags?.length ? LABEL : 0))),
  X: Math.max(...items.map(i => i.x + i.w)), Y: Math.max(...items.map(i => i.y + i.h)),
});
/** The area each group covers: Map of name to {x, y, X, Y}. */
export function areas(items) {
  const m = new Map(), out = new Map();
  for (const i of items) if (i.group) m.has(i.group) ? m.get(i.group).push(i) : m.set(i.group, [i]);
  for (const [g, l] of m) { const b = box(l); out.set(g, {x: b.x - GAP, y: b.y - GAP, X: b.X + GAP, Y: b.Y + GAP}); }
  return out;
}
export const within = (a, x, y) => x >= a.x && x <= a.X && y >= a.y && y <= a.Y;
export const touch = (a, b) => a.x < b.X && a.X > b.x && a.y < b.Y && a.Y > b.y;

/** Puts items in rows from (0, 0) at the sizes they have, under the heading if there is one. */
export function pack(items, head) {
  const top = items.some(i => i.tags?.length) ? LABEL : 0;
  const wide = Math.max(head?.w || 0, ...items.map(i => i.w), Math.sqrt(items.reduce((s, i) => s + (i.w + GAP) * (i.h + GAP + top), 0) * 1.5));
  let x = 0, y = 0, row = 0;
  if (head) { head.x = head.y = 0; y = head.h + GAP; }
  for (const i of items) {
    if (x && x + i.w > wide) { x = 0; y += row + GAP; row = 0; }
    i.x = x; i.y = y + top; x += i.w + GAP; row = Math.max(row, top + i.h);
  }
}
const shift = (items, dx, dy) => { for (const i of items) { i.x = Math.round(i.x + dx); i.y = Math.round(i.y + dy); } };

/** Drops headings of groups that `was` had things in and that are empty now. A group made empty on purpose stays. */
export function prune(items, was) {
  const now = groupsOn(items); return items.filter(i => !(i.head && was.get(i.group)?.n && !now.get(i.group).n));
}

/** Puts things in a group, new or not, and returns the board's new list. New groups keep their arrangement when nothing
    else is in the way; otherwise the things move together. `spot(w, h, cx, cy, taken)` finds a free place,
    close to `near` for a group with nothing in it. */
export function join(items, ids, name, uid, spot, near) {
  const was = groupsOn(items), old = was.get(name), move = items.filter(i => ids.has(i.id) && !i.head && i.group !== name);
  if (!move.length && old) return items;
  for (const i of move) i.group = name;
  items = prune(items, was);
  let head = old?.head; if (!old) items = [...items, head = heading(uid(), name)];
  const own = items.filter(i => i.group === name && !i.head), rest = items.filter(i => i.group !== name);
  const taken = [...[...areas(rest).values()].map(a => ({x: a.x, y: a.y, w: a.X - a.x, h: a.Y - a.y})), ...rest.filter(i => !i.group)];
  const clear = b => !taken.some(t => touch({x: b.x - GAP, y: b.y - GAP, X: b.X + GAP, Y: b.Y + GAP}, {x: t.x, y: t.y - (t.tags?.length ? LABEL : 0), X: t.x + t.w, Y: t.y + t.h}));
  if (!old && own.length) { const b = box(own); head.x = b.x; head.y = b.y - GAP - head.h; if (clear(box([head, ...own]))) return items; }
  else if (old) {
    const mates = [...own.filter(i => !move.includes(i)), ...(head ? [head] : [])], m = box(mates), a = {x: m.x - GAP, y: m.y - GAP, X: m.X + GAP, Y: m.Y + GAP};
    const far = move.filter(i => !within(a, i.x + i.w / 2, i.y + i.h / 2)); if (!far.length) return items;
    pack(far); const k = box(far);
    for (const [x, y] of [[m.x, m.Y + GAP], [m.X + GAP, m.y]]) if (clear({x, y, X: x + k.X, Y: y + k.Y - k.y})) { shift(far, x, y - k.y); return items; }
  }
  const all = head ? [head, ...own] : own, c = !own.length && near ? {x: near.x, X: near.x, y: near.y, Y: near.y} : box(own.length ? own : all); pack(own, head);
  const k = box(all), p = spot(k.X + 2 * GAP, k.Y + 2 * GAP, (c.x + c.X) / 2, (c.y + c.Y) / 2, taken); shift(all, p.x + GAP, p.y + GAP);
  return items;
}
/** Takes things out of their groups, where they are. */
export function leave(items, ids) {
  const was = groupsOn(items); for (const i of items) if (ids.has(i.id) && !i.head) delete i.group; return prune(items, was);
}
/** Renames a group. The name of another group merges the two. */
export function renameGroup(items, from, to, uid, spot) {
  if (from === to) return items;
  if (groupsOn(items).has(to)) {
    const ids = new Set(items.filter(i => i.group === from && !i.head).map(i => i.id));
    return join(items, ids, to, uid, spot).filter(i => !(i.head && i.group === from));
  }
  for (const i of items) if (i.group === from) { i.group = to; if (i.head) { i.text = to; i.w = Math.max(headWide(to) * i.size / HEAD.size, 4); } }
  return items;
}
/** Breaks up a group: its things stay where they are and its heading goes. */
export function ungroup(items, name) {
  return items.filter(i => !(i.head && i.group === name)).map(i => { if (i.group === name) delete i.group; return i; });
}
/** Lines up one group's things under its heading, starting from where the group is. */
export function tidy(items, name) {
  const all = items.filter(i => i.group === name), b = box(all); pack(all.filter(i => !i.head), all.find(i => i.head)); const k = box(all); shift(all, b.x - k.x, b.y - k.y); return items;
}
