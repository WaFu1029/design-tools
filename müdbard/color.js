// Color math: OKLab conversion, palette pulling, merging, naming, and the mud mix.
const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
const gam = v => Math.round(255 * Math.min(1, Math.max(0, v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055)));

export const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
export const hexOf = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');

export function lab([r, g, b]) {
  r = lin(r); g = lin(g); b = lin(b);
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
  const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
  const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + .4505937099 * s,
    .0259040371 * l + .7827717662 * m - .808675766 * s];
}
export function unlab([L, a, b]) {
  const l = (L + .3963377774 * a + .2158037573 * b) ** 3;
  const m = (L - .1055613458 * a - .0638541728 * b) ** 3;
  const s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s,
    -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map(gam);
}
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
export const lch = hex => {
  const [L, a, b] = lab(rgb(hex));
  return {L, C: Math.hypot(a, b), H: (Math.atan2(b, a) * 180 / Math.PI + 360) % 360};
};
export const inkOn = hex => lch(hex).L > .64 ? '#000000' : '#ffffff';
/** The text color of a note or a swatch: the one someone picked, or else black or white, whichever reads better on it. */
export const inkOf = i => i.ink || inkOn(i.hex);

/** k-means in OKLab over RGBA pixels, into at most k colors. Starts from the farthest points, so the result is stable. */
export function pull(px, k = 6) {
  const pts = [];
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 128) pts.push(lab([px[i], px[i + 1], px[i + 2]]));
  if (!pts.length) return [];
  const mean = a => a.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map(v => v / a.length);
  let cen = [mean(pts)];
  while (cen.length < k) {
    let best = null, bd = .003;
    for (const p of pts) { const d = Math.min(...cen.map(c => dist(p, c))); if (d > bd) { bd = d; best = p; } }
    if (!best) break;
    cen.push(best);
  }
  let groups = [];
  for (let it = 0; it < 10; it++) {
    groups = cen.map(() => []);
    for (const p of pts) {
      let b = 0, bd = Infinity;
      cen.forEach((c, i) => { const d = dist(p, c); if (d < bd) { bd = d; b = i; } });
      groups[b].push(p);
    }
    cen = cen.map((c, i) => groups[i].length ? mean(groups[i]) : c);
  }
  return cen.map((c, i) => ({hex: hexOf(unlab(c)), w: groups[i].length / pts.length}))
    .filter(c => c.w > .01).sort((a, b) => b.w - a.w);
}

/** The plain word a person would use for a color. Hues are OKLab's: pure red is 29, and orange starts at orange-red, 31.5, or 34 when it is dark. */
export function family(hex) {
  const {L, C, H} = lch(hex);
  if (L < .16) return 'Black';
  if (C > .022 && C < .04 && H > 40 && H < 115 && L >= .55 && L < .95) return 'Beige'; // sand, sepia, warm paper
  if (C < .04) return L > .9 ? 'White' : L < .3 ? 'Black' : 'Gray';
  if (H >= 36 && H < 100) { if (L < .6 && C < .13) return 'Brown'; if (L >= .6 && C < .085) return 'Beige'; }
  if (H >= 100 && H < 115) { if (L < .6) return 'Green'; if (C < .07 && L < .9) return 'Beige'; } // olive, khaki
  if (H >= 25 && H < 36 && L >= .6 && C < .06) return 'Beige';
  if (H >= (L >= .6 ? 328 : 340) || H < (L >= .6 && C >= .17 ? 31.5 : 34)) {
    if (H >= 340 && H < 350 && L < .45) return 'Purple';
    const rosy = H >= 300 || H < 10 ? L >= .45 : H < 30 ? L >= .62 && C < .17 : L > .7 && C < .17;
    return rosy ? 'Pink' : 'Red';
  }
  return H < 76 ? 'Orange' : H < 115 ? 'Yellow' : H < 170 ? 'Green' : H < 220 ? 'Teal' : H < 278 ? 'Blue' : 'Purple';
}
const PLAIN = ['White', 'Gray', 'Black'];
const WARM = ['Red', 'Orange', 'Yellow', 'Brown', 'Pink'], COOL = ['Teal', 'Blue', 'Green', 'Purple'];
/** The words that name a color anyone would point at. */
export const HUES = [...WARM, ...COOL, 'Beige'];
/** Every word `looks` can say. */
export const WORDS = [...PLAIN, ...WARM, ...COOL, 'Beige', 'Colorful', 'Bright', 'Dark', 'Light', 'Black And White', 'High Contrast', 'Warm', 'Cool', 'Muted', 'Neutral'];
/** Tags a picture's colors stand for. `sure` ones are plainly true and can be added without asking; `maybe` ones are only worth offering.
    A strong color counts for more than the gray, white or black around it, as it does to the eye. A picture always gets at least one sure tag. */
export function looks(pal) {
  const all = pal?.reduce((s, c) => s + c.w, 0), sure = [], maybe = []; if (!all) return {sure, maybe};
  const names = new Map(); let L = 0, mean = 0, vivid = 0, soft = 0, dark = 0, light = 0, tinted = 0;
  const seen = pal.map(c => ({...c, ...lch(c.hex), w: c.w / all}));
  // The shaded side of something is a shade of the same color, not a color of its own.
  const lit = o => o.C < .1 ? o : seen.filter(p => p.w >= .015 && p.L > o.L && p.C > .1 && p.C >= o.C && Math.abs(p.H - o.H) < 14).sort((a, b) => b.C - a.C)[0] || o;
  for (const o of seen) {
    const of = lit(o), n = family(of.hex), was = names.get(n) || {n, w: 0, score: 0, strong: 0, clear: 0, H: of.H, top: 0};
    was.w += o.w; was.score += o.w * (o.C < .04 ? .036 : .03 + o.C); if (o.C > .15) was.strong += o.w; if (o.C > (o.L > .8 || of.H >= 170 && of.H < 340 ? .055 : .09)) was.clear += o.w; if (o.w > was.top) { was.top = o.w; was.H = of.H; } names.set(n, was);
    L += o.L * o.w; mean += o.C * o.w; if (o.C > .13) vivid += o.w; else if (o.C > .035 && o.C < .085) soft += o.w;
    if (o.C > .07) tinted += o.w; if (o.L < .35) dark += o.w; if (o.L > .85) light += o.w;
  }
  const list = [...names.values()].sort((a, b) => b.score - a.score), hues = list.filter(c => !PLAIN.includes(c.n) && c.n !== 'Beige');
  const most = Math.max(...seen.filter(o => o.w >= .03).map(o => o.C), 0); // the strongest color that covers more than a speck
  for (const [n, c] of list.entries()) {
    // One color that runs over the line between two names, such as an orange that leans red, gets the name most of it has.
    const same = !PLAIN.includes(c.n) && list.slice(0, n).some(o => !PLAIN.includes(o.n) && (d => Math.min(d, 360 - d))(Math.abs(o.H - c.H)) < 12);
    const mix = n && c.n === 'Red' && ['Pink', 'Orange'].every(t => names.get(t)?.w >= .05); // small orange dots on pink blur into a red that isn't there
    const yes = !same && !mix && (c.n === 'Gray' ? c.w >= .7 && most < .05 : PLAIN.includes(c.n) ? c.w >= .6 : c.n === 'Beige' || c.n === 'Brown' ? c.w >= .4 : c.w >= .5 || c.clear > c.w / 2 && (c.w >= .12 || c.strong >= .05));
    if (yes) sure.push(c.n); else if (c.w >= (PLAIN.includes(c.n) ? .35 : .05)) maybe.push(c.n);
  }
  const say = (word, yes, near) => { if (yes) sure.push(word); else if (near) maybe.push(word); };
  const gray = seen.every(o => o.C < .01), colored = hues.reduce((s, c) => s + c.w, 0), of = set => hues.filter(c => set.includes(c.n) && (set === WARM || c.H >= 140 && c.H < 310)).reduce((s, c) => s + c.score, 0) / (hues.reduce((s, c) => s + c.score, 0) || 1);
  say('Colorful', hues.filter(c => c.w >= .08 && c.clear > c.w / 2).length >= 3, hues.filter(c => c.w >= .05).length >= 3);
  say('Bright', vivid >= .25, vivid >= .15);
  say('Dark', L < .4, L < .48);
  say('Light', L > .88, L > .82);
  say('Black And White', gray && dark >= .1 && light >= .1);
  say('High Contrast', dark >= .2 && light >= .2 && dark + light >= .7, dark >= .1 && light >= .1);
  say('Warm', colored >= .2 && of(WARM) >= .85, colored >= .1 && of(WARM) >= .7);
  say('Cool', colored >= .2 && of(COOL) >= .85, colored >= .1 && of(COOL) >= .7);
  say('Muted', soft > .6 && most < .1, soft > .4 && vivid < .05);
  say('Neutral', mean < .03 && tinted < .04 && !gray, mean < .045 && tinted < .1);
  if (!sure.length) { const top = list.find(c => !PLAIN.includes(c.n) && c.w >= .25); sure.push(top ? top.n : tinted < .1 ? 'Neutral' : hues[0] && hues[0].w >= .08 ? hues[0].n : vivid < .1 ? 'Muted' : 'Colorful'); }
  return {sure, maybe: maybe.filter(t => !sure.includes(t))};
}
