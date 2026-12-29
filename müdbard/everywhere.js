// Adding a tag to everything it fits. This says which tags are about color, and whether a thing has enough of one, which is
// sure enough to tag without asking. For any other word see.js looks at the pictures and only suggests. An AI app someone
// connected can look instead, and `request` is what to ask it.
import {looks, family, lch, WORDS, HUES} from './color.js';
import {low, MAX} from './groups.js';

const SAME = {grey: 'Gray', colourful: 'Colorful', vibrant: 'Bright', vivid: 'Bright', 'b&w': 'Black And White', 'black & white': 'Black And White'};
/** Colors with a name of their own, as ranges: lightness, strength (OKLCH's C) and hue. */
const SHADES = {
  lavender: [.68, .95, .025, .14, 285, 318], lilac: [.68, .92, .04, .15, 305, 335], violet: [.35, .7, .12, .4, 285, 308], indigo: [.22, .48, .09, .3, 268, 292],
  navy: [.12, .34, .04, .2, 250, 275], 'sky blue': [.7, .92, .05, .15, 215, 250], cyan: [.72, .95, .1, .2, 190, 215], turquoise: [.68, .92, .09, .2, 175, 200],
  mint: [.8, .97, .04, .15, 145, 178], lime: [.8, .97, .17, .3, 112, 138], olive: [.35, .65, .06, .15, 100, 125], 'forest green': [.2, .46, .04, .15, 135, 170],
  mustard: [.62, .83, .11, .18, 76, 98], cream: [.92, .99, .015, .06, 65, 105], tan: [.68, .86, .04, .1, 55, 88], rust: [.38, .6, .1, .18, 30, 52],
  coral: [.64, .8, .13, .2, 18, 45], salmon: [.68, .84, .08, .16, 15, 40], peach: [.8, .94, .045, .12, 38, 75], maroon: [.2, .42, .07, .18, 5, 35],
  burgundy: [.2, .42, .07, .16, 350, 382], magenta: [.5, .78, .2, .4, 318, 352], fuchsia: [.5, .75, .19, .4, 325, 362], crimson: [.42, .62, .17, .26, 10, 27],
};
/** Words that go in front of a color: Light Blue, Dark Green, Hot Pink. */
const HOW = {
  light: c => c.L > .75, pale: c => c.L > .8 && c.C < .1, pastel: c => c.L > .78 && c.C < .13, soft: c => c.L > .7 && c.C < .13, dark: c => c.L < .42, deep: c => c.L < .45,
  bright: c => c.C > .16 && c.L > .5, vivid: c => c.C > .16, hot: c => c.C > .17, neon: c => c.C > .2 && c.L > .6, electric: c => c.C > .2, muted: c => c.C < .09, dusty: c => c.C < .09 && c.L > .5,
};
const ENOUGH = .08; // how much of a picture a shade has to cover
const within = ([a, b, c, d, e, f], {L, C, H}) => L >= a && L <= b && C >= c && C <= d && (H >= e && H <= f || H + 360 <= f);

/** A test for a tag that is about color: it takes a palette of up to 16 colors, [{hex, w}], and says whether the tag is plainly true.
    Null for any other tag. */
export function judge(tag) {
  const t = low(tag).replace(/\bgrey\b/g, 'gray').trim(), word = Object.hasOwn(SAME, t) ? SAME[t] : WORDS.find(w => low(w) === t);
  if (word) return pal => looks(pal).sure.includes(word);
  const [first, ...rest] = t.split(/[\s-]+/), hue = HUES.find(h => low(h) === rest.join(' ')), how = Object.hasOwn(HOW, first) && HOW[first];
  const range = Object.hasOwn(SHADES, t) && SHADES[t], fits = range ? c => within(range, lch(c.hex)) : how && hue ? c => family(c.hex) === hue && how(lch(c.hex)) : null;
  if (!fits) return null;
  return pal => { const all = pal.reduce((s, c) => s + c.w, 0); return all > 0 && pal.filter(fits).reduce((s, c) => s + c.w, 0) / all >= ENOUGH; };
}

/** What to ask an AI app for a tag the page can't judge. tag_items replaces a thing's tags, so it has to be told to keep them. */
export const request = tag => `Use Müdbard to add the tag “${tag}” to everything it fits, on all of my boards.

Look at every picture first: view_board with look on shows up to 12 at a time, so use skip until you have seen them all. Add “${tag}” only where it’s plainly true, and leave out anything you aren’t sure of. Keep every tag a thing already has, because tag_items replaces the whole list, and pass over things that already have ${MAX} tags. Then tell me how many you tagged on each board.`;

/** The tags someone asked for that new things get too, as {tag, by}. `by` is the word it is judged by, which stays when the tag is renamed. Kept in this browser. */
export const asked = {
  get list() { try { const l = JSON.parse(localStorage.getItem('mudbard-asked')); return Array.isArray(l) ? l.filter(a => typeof a?.tag === 'string' && typeof a.by === 'string' && judge(a.by)) : []; } catch { return []; } },
  set list(l) { try { localStorage.setItem('mudbard-asked', JSON.stringify(l.slice(0, 200))); } catch {} },
  of(tag) { return this.list.find(a => low(a.tag) === low(tag)); },
  add(tag, by = tag) { this.list = [...this.list.filter(a => low(a.tag) !== low(tag)), {tag, by}]; },
  drop(tag) { this.list = this.list.filter(a => low(a.tag) !== low(tag)); },
  /** Follows a tag that was renamed. Merged into another one, it stops: that tag may mean more than the color did. */
  move(from, to, merged) { const a = this.of(from); if (!a) return; this.drop(from); if (!merged) this.add(to, a.by); },
  clear() { try { localStorage.removeItem('mudbard-asked'); } catch {} },
  /** Which of them a new thing should get, from its palette. */
  fitting(pal) { return pal?.length ? this.list.filter(a => judge(a.by)(pal)).map(a => a.tag) : []; },
};
