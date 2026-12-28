// Snapping while things are moved or resized. Works on plain boxes {x, y, X, Y, top}, in board units; `top` is where the
// tag line above a thing starts, so stacked things leave room for it. Each target box says what it is good for:
// `line` to line up with its edges and center, `near` to sit beside it with the usual gap.
import {GAP, LABEL, areas, within} from './groups.js';

const LINE = 6, NEAR = 10; // how close counts, in screen pixels
const boxOf = i => ({x: i.x, y: i.y, X: i.x + i.w, Y: i.y + i.h, top: i.y - (i.tags?.length ? LABEL : 0)});
const flat = a => ({...a, top: a.y});
const meet = (a, A, b, B) => a < B && b < A;

/** The box around what is being moved. Whole groups count with the space around them. */
export function holding(items, whole) {
  const all = areas(items.filter(i => whole.has(i.group))), loose = items.filter(i => !whole.has(i.group)), list = [...[...all.values()].map(flat), ...loose.map(boxOf)];
  const at = (k, f) => f(...list.map(b => b[k]));
  return {x: at('x', Math.min), y: at('y', Math.min), top: at('top', Math.min), X: at('X', Math.max), Y: at('Y', Math.max)};
}
/** What it can snap to. `rest` is everything on screen that stays put, `from` the groups the moving things belong to. */
export function targets(rest, moving, whole, from) {
  const all = areas(rest), cx = (moving.x + moving.X) / 2, cy = (moving.y + moving.Y) / 2, out = [];
  for (const [g, a] of all) if (whole) out.push({...flat(a), line: true, near: true}); else if (!from.has(g) && !within(a, cx, cy)) out.push({...flat(a), near: true});
  for (const i of rest) {
    if (whole && i.group) continue;
    out.push({...boxOf(i), line: true, near: !i.group || from.has(i.group) || within(all.get(i.group), cx, cy)});
  }
  return out;
}
/** The best nudge from a list of [distance, reach], or 0. */
function best(list) {
  let d = 0, score = 1; for (const [n, reach] of list) { const s = Math.abs(n) / reach; if (s < score) { score = s; d = n; } } return d;
}
/** How far to nudge a box that is being moved. */
export function nudge(m, list, z) {
  const xs = [], ys = [], line = LINE / z, near = NEAR / z;
  for (const t of list) {
    if (t.near && meet(m.y, m.Y, t.y, t.Y)) xs.push([t.X + GAP - m.x, near], [t.x - GAP - m.X, near]);
    if (t.near && meet(m.x, m.X, t.x, t.X)) ys.push([t.Y + GAP - m.top, near], [t.top - GAP - m.Y, near]);
    if (!t.line) continue;
    xs.push([t.x - m.x, line], [t.X - m.X, line], [(t.x + t.X - m.x - m.X) / 2, line]);
    ys.push([t.y - m.y, line], [t.Y - m.Y, line], [(t.y + t.Y - m.y - m.Y) / 2, line]);
  }
  return {x: best(xs), y: best(ys)};
}
/** How far to nudge the right and bottom edges of a box that is being resized. */
export function stretch(m, list, z) {
  const xs = [], ys = [], line = LINE / z, near = NEAR / z;
  for (const t of list) {
    if (t.near && meet(m.y, m.Y, t.y, t.Y)) xs.push([t.x - GAP - m.X, near]);
    if (t.near && meet(m.x, m.X, t.x, t.X)) ys.push([t.top - GAP - m.Y, near]);
    if (t.line) { xs.push([t.X - m.X, line]); ys.push([t.Y - m.Y, line]); }
  }
  return {x: best(xs), y: best(ys)};
}
/** What to draw for a box where it ended up: lines [x, y, X, Y] it shares, and the gaps {x, y, X, Y} it keeps. */
export function guides(m, list, sizing) {
  const same = (a, b) => Math.abs(a - b) < .75, lines = [], gaps = [];
  const line = (at, hit, down) => {
    const on = list.filter(t => t.line && hit(t)); if (!on.length) return;
    const [a, A] = down ? ['y', 'Y'] : ['x', 'X'], from = Math.min(m[a], ...on.map(t => t[a])), to = Math.max(m[A], ...on.map(t => t[A]));
    lines.push(down ? [at, from, at, to] : [from, at, to, at]);
  };
  const mx = (m.x + m.X) / 2, my = (m.y + m.Y) / 2;
  line(m.X, t => same(t.X, m.X), true); line(m.Y, t => same(t.Y, m.Y));
  if (!sizing) {
    line(m.x, t => same(t.x, m.x), true); line(m.y, t => same(t.y, m.y));
    line(mx, t => same((t.x + t.X) / 2, mx), true); line(my, t => same((t.y + t.Y) / 2, my));
  }
  for (const t of list) if (t.near) {
    if (meet(m.y, m.Y, t.y, t.Y)) { const y = Math.max(m.y, t.y), Y = Math.min(m.Y, t.Y); if (same(t.x - GAP, m.X)) gaps.push({x: m.X, y, X: t.x, Y}); else if (!sizing && same(t.X + GAP, m.x)) gaps.push({x: t.X, y, X: m.x, Y}); }
    if (meet(m.x, m.X, t.x, t.X)) { const x = Math.max(m.x, t.x), X = Math.min(m.X, t.X); if (same(t.top - GAP, m.Y)) gaps.push({x, y: m.Y, X, Y: t.top}); else if (!sizing && same(t.Y + GAP, m.top)) gaps.push({x, y: t.Y, X, Y: m.top}); }
  }
  return {lines, gaps};
}
