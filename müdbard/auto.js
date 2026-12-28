// What Müdbard does by itself: tags for a thing's own colors, and groups for things nobody has put in one. Both can be
// turned off in Settings. That only hides them: new things are still tagged, so turning them on again shows everything.
//
// An item's `tags` holds every tag. `auto` names the ones among them the page put there, so anything else is someone's
// own, or came from their AI app. A tag someone adds, or renames, by hand is theirs from then on.
import {looks, WORDS} from './color.js';

const low = s => s.toLowerCase(), has = (list, t) => list.some(x => low(x) === low(t));
const said = new WeakMap(), byHex = new Map(), none = {sure: [], maybe: []};
/** What an item's own colors say: {sure, maybe}. */
export function looksOf(i) {
  const [memo, key, pal] = i.type === 'color' ? [byHex, i.hex, [{hex: i.hex, w: 1}]] : [said, i.pal, i.pal]; if (!pal?.length) return none;
  if (!memo.has(key)) memo.set(key, looks(pal)); return memo.get(key);
}

const saved = k => { try { return localStorage.getItem('mudbard-' + k) !== 'off'; } catch { return true; } };
/** Whether each one shows. Remembered in this browser. */
export const showing = {tags: saved('autotags'), groups: saved('autogroups'),
  again() { this.tags = saved('autotags'); this.groups = saved('autogroups'); }};

/** The tags the page gave an item. Things from before `auto` existed are judged by how the page used to tag them. */
export function autoOf(i) {
  const tags = i.tags || []; if (!tags.length) return tags;
  if (Array.isArray(i.auto)) return tags.filter(t => has(i.auto, t));
  const {sure, maybe} = looksOf(i);
  if (i.type === 'color') { // the page put its own first, so a color word on its own further back is someone's
    let n = 0; while (n < tags.length && (has(sure, tags[n]) || has(maybe, tags[n]))) n++;
    return n >= Math.min(2, sure.length) ? tags.slice(0, n) : [];
  }
  if (i.type !== 'image' || i.credit || (i.from && i.title)) return []; // an AI app added it, and tagged it on purpose
  return tags.filter(t => has(sure, t) || has(maybe, t));
}
/** The tags to show. */
export function shownTags(i) {
  if (showing.tags || !i.tags?.length) return i.tags || [];
  const auto = autoOf(i); return i.tags.filter(t => !auto.includes(t));
}
/** An item's tags once someone has changed the ones they see to `seen`: {tags, auto}. Hidden ones stay, out of sight. */
export function byHand(i, seen) {
  const auto = autoOf(i); if (showing.tags) return {tags: seen, auto: auto.filter(t => has(seen, t))};
  const kept = auto.filter(t => !has(seen, t)); return {tags: [...seen, ...kept], auto: kept};
}

const FEW = 3, MOST = 8, moods = ['bright', 'dark', 'light', 'colorful', 'high contrast', 'warm', 'cool', 'muted', 'neutral'], words = new Set(WORDS.map(low));
const weight = k => moods.includes(k) ? .2 : words.has(k) ? .5 : 1;
/**
 * Groups for the things in no group, from the tags they share, hidden ones too: [{name, ids}], the biggest first.
 * Each thing is in one at most. A tag about what something is counts for more than one about its color, and a color
 * for more than a mood. A tag that nearly everything has doesn't tell things apart. Nothing is saved or moved: they are worked out whenever they show.
 */
export function autoGroups(items) {
  let left = items.filter(i => !i.group && !i.head && i.tags?.length); const all = left.length, out = [];
  while (out.length < MOST) {
    const by = new Map();
    for (const i of left) for (const t of i.tags) { const k = low(t), g = by.get(k); g ? g.of.push(i) : by.set(k, {name: t, k, of: [i]}); }
    const best = [...by.values()].filter(g => g.of.length >= FEW && (g.of.length <= all * .7 || out.length))
      .map(g => ({...g, score: g.of.length * weight(g.k)})).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))[0];
    if (!best) break;
    out.push({name: best.name, ids: new Set(best.of.map(i => i.id))}); left = left.filter(i => !best.of.includes(i));
  }
  return out.sort((a, b) => b.ids.size - a.ids.size || a.name.localeCompare(b.name));
}
