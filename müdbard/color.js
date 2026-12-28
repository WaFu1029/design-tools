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

/** k-means in OKLab over RGBA pixels. Starts from the farthest points, so the result is stable. */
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

/** Merge weighted colors that look alike; vivid colors get a lift so small accents survive. */
export function merge(list, max = 8, near = .085) {
  const out = [];
  for (const c of [...list].sort((a, b) => b.w - a.w)) {
    const p = lab(rgb(c.hex)), hit = out.find(o => dist(o.p, p) < near);
    if (hit) hit.w += c.w; else out.push({hex: c.hex, w: c.w, p});
  }
  const tot = out.reduce((s, c) => s + c.w, 0) || 1;
  const score = c => c.w / tot * (1 + 8 * Math.hypot(c.p[1], c.p[2]));
  return out.sort((a, b) => score(b) - score(a)).slice(0, max).map(c => ({hex: c.hex, w: c.w / tot}));
}

/** Paint, not light: a weighted geometric mean of reflectance, which goes brown the way real pigment does. */
export function mud(list) {
  const tot = list.reduce((s, c) => s + c.w, 0);
  if (!tot) return null;
  const s = [0, 0, 0];
  for (const c of list) rgb(c.hex).forEach((v, i) => { s[i] += c.w / tot * Math.log(Math.max(.02, lin(v))); });
  return hexOf(s.map(v => gam(Math.exp(v))));
}

const HUES = [ // upper hue bound, then names for dark, middle and light
  [20, 'wine', 'cherry', 'blush'], [45, 'brick', 'tomato', 'peach'], [68, 'umber', 'tangerine', 'apricot'],
  [92, 'bronze', 'amber', 'honey'], [115, 'olive', 'mustard', 'butter'], [140, 'moss', 'fern', 'pear'],
  [165, 'pine', 'clover', 'mint'], [200, 'spruce', 'teal', 'sea glass'], [240, 'petrol', 'lagoon', 'ice'],
  [275, 'navy', 'cobalt', 'sky'], [300, 'indigo', 'violet', 'lilac'], [335, 'plum', 'orchid', 'mauve'],
  [361, 'wine', 'raspberry', 'rose']];
export function nameOf(hex) {
  const {L, C, H} = lch(hex);
  if (C < .025) return L < .25 ? 'ink' : L < .42 ? 'coal' : L < .6 ? 'slate' : L < .78 ? 'ash' : L < .93 ? 'bone' : 'chalk';
  const n = HUES.find(h => H < h[0]);
  return n[L < .42 ? 1 : L < .76 ? 2 : 3];
}
