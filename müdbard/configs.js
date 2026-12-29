// Configurations, as plain functions. A configuration is a saved arrangement of one board: where each thing sits, its
// size and stacking, which groups exist and what is in them. The things themselves, their tags and their contents belong
// to the board, so every configuration shares them.
//
// {id, name, places}, where places has one row for each thing, back to front: [id, x, y, w, h, group, size, head, about].
// `group` is '' for none, `size` is the text size or 0, and `head` is 1 for a group's heading. `about` is the group's note,
// left out when there is none: headings come and go with configurations, so the note has to be kept with each. A configuration
// is never changed in place, only replaced, so the undo history can hold on to old ones.
import {heading, areas, box, touch, join, GAP, LABEL} from './groups.js';

export const MOST = 20; // on one board. The database has the same limit.

export const placesOf = items => items.map(i => [i.id, i.x, i.y, i.w, i.h, i.group || '', i.size || 0, i.head ? 1 : 0, ...i.head && i.about ? [i.about] : []]);
/** The configuration with a group's note changed. A note doesn't count as rearranging, so it goes into every configuration that has the group. */
export const annotate = (config, group, about) => config.places.some(p => p[7] && p[5] === group) ? {...config, places: config.places.map(p => p[7] && p[5] === group ? [...p.slice(0, 8), ...about ? [about] : []] : p)} : config;

/**
 * The board's things put the way a configuration has them, as a new list. The two can have drifted apart since:
 * a thing the configuration doesn't know stays as it is, and so does a group made only for such things,
 * and a group whose things have all been deleted since goes, unless it was saved empty.
 */
export function arrange(items, places, uid) {
  const now = new Map(items.filter(i => !i.head).map(i => [i.id, i])), known = new Set(), full = new Set(), live = new Set(), out = [];
  for (const [id, , , , , g, , head] of places) if (!head) { known.add(id); if (g) { full.add(g); if (now.has(id)) live.add(g); } }
  const strays = [...now.values()].filter(i => !known.has(i.id)), kept = new Set(strays.map(i => i.group).filter(Boolean)), heads = new Set(), used = new Set(), notes = new Map(items.filter(i => i.head).map(i => [i.group, i.about]));
  for (const [id, x, y, w, h, group, size, head, about] of places) {
    if (used.has(id)) continue;
    let i;
    if (head) { if (heads.has(group) || full.has(group) && !live.has(group) && !kept.has(group)) continue; heads.add(group); i = heading(id, group); const text = notes.get(group) || about; if (text) i.about = text; }
    else { if (!now.has(id)) continue; i = {...now.get(id)}; if (group) i.group = group; else delete i.group; }
    Object.assign(i, {x, y, w, h}); if (size) i.size = size; used.add(id); out.push(i);
  }
  for (const i of items) if (i.head && kept.has(i.group) && !heads.has(i.group)) { heads.add(i.group); out.push(used.has(i.id) ? {...i, id: uid()} : i); }
  return [...out, ...strays];
}

const key = items => items.map(i => JSON.stringify([i.head ? '' : i.id, i.group || '', i.x, i.y, i.w, i.h])).sort().join();
/** Whether things sit and are grouped the way a configuration has them. Stacking alone doesn't count as a difference. */
export const matches = (items, places, uid) => key(items) === key(arrange(items, places, uid));
/** Whether two lists have the same things in the same places and groups. */
export const alike = (a, b) => key(a) === key(b);
/** A short number that changes when the arrangement does. */
export function fingerprint(items) { let h = 0; for (const c of key(items)) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; return h; }

/** Things a configuration doesn't know can be in the way once the rest has moved. Gives them the nearest free place. */
export function settle(items, places, uid, spot) {
  const known = new Set(places.map(p => p[0])), saved = new Set(places.filter(p => p[7]).map(p => p[5])), blocks = new Map();
  for (const i of items) if (!known.has(i.id) && !i.head) { const k = i.group || i.id; blocks.has(k) ? blocks.get(k).push(i) : blocks.set(k, [i]); }
  for (const [g, list] of blocks) {
    if (saved.has(g)) { // its group is in this configuration too, so it goes where the group is
      for (const i of list) delete i.group; items = join(items, new Set(list.map(i => i.id)), g, uid, spot); continue;
    }
    const all = list[0].group ? items.filter(i => i.group === g) : list, rest = items.filter(i => !all.includes(i)), b = box(all);
    const taken = [...[...areas(rest).values()].map(a => ({x: a.x, y: a.y, w: a.X - a.x, h: a.Y - a.y})), ...rest.filter(i => !i.group)];
    if (!taken.some(t => touch(b, {x: t.x, y: t.y - (t.tags?.length ? LABEL : 0), X: t.x + t.w, Y: t.y + t.h}))) continue;
    const p = spot(b.X - b.x + 2 * GAP, b.Y - b.y + 2 * GAP, (b.x + b.X) / 2, (b.y + b.Y) / 2, taken), dx = Math.round(p.x + GAP - b.x), dy = Math.round(p.y + GAP - b.y);
    for (const i of all) { i.x += dx; i.y += dy; }
  }
  return items;
}

/** The configuration with places for things it didn't know yet, or null when it knows them all. Adding something isn't
    rearranging, so new things take their first place in the current configuration without it counting as a change. */
export function adopt(config, items) {
  const known = new Set(config.places.map(p => p[0])), saved = new Set(config.places.filter(p => p[7]).map(p => p[5]));
  const fresh = items.filter(i => !i.head && !known.has(i.id)), groups = new Set(fresh.map(i => i.group)); if (!fresh.length) return null;
  const more = items.filter(i => i.head ? groups.has(i.group) && !saved.has(i.group) : !known.has(i.id)), here = new Set(items.map(i => i.id));
  const old = config.places.length > 1200 ? config.places.filter(p => p[7] || here.has(p[0])) : config.places; // places of deleted things wait for an undo, up to a point
  return {...config, places: [...old, ...placesOf(more)]};
}

/** The configuration after one thing took a new shape by itself, such as a pin that has loaded. */
export function refit(config, item) {
  const n = config.places.findIndex(p => p[0] === item.id), p = config.places[n]; if (!p) return config;
  const h = Math.round(p[3] * item.h / item.w); return p[4] === h ? config : {...config, places: config.places.with(n, [...p.slice(0, 4), h, ...p.slice(5)])};
}

/** Checks a configuration that came from outside. Returns null when it can't be used. */
export function cleanConfig(c) {
  const num = (v, a, b) => Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : null, name = String(c?.name ?? '').trim().slice(0, 60); if (!name || !Array.isArray(c.places)) return null;
  const places = c.places.slice(0, 3000).filter(Array.isArray).map(([id, x, y, w, h, group, size, head, about]) =>
    [String(id), num(x, -1e6, 1e6), num(y, -1e6, 1e6), num(w, 4, 2e4), num(h, 4, 2e4), typeof group === 'string' ? group.slice(0, 60) : '', size ? num(size, 4, 2000) : 0, head && group ? 1 : 0, ...head && group && typeof about === 'string' && about.trim() ? [about.slice(0, 5000)] : []]).filter(p => !p.includes(null));
  return {id: String(c.id), name, places};
}
