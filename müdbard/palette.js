// Turns one picked color into every color of the page. The pick is the ground, and the rest is worked out from it.
import {rgb, hexOf, lab, unlab} from './color.js';

const lum = hex => { const [r, g, b] = rgb(hex).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
/** How well two colors stand apart, from 1 to 21. Small text needs 4.5. */
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const mix = (a, b, t) => { const p = lab(rgb(a)), q = lab(rgb(b)); return hexOf(unlab(p.map((v, i) => v + (q[i] - v) * t))); };
const shift = (hex, d) => { const [L, a, b] = lab(rgb(hex)); return hexOf(unlab([Math.min(1, Math.max(0, L + d)), a, b])); };
/** The first step from `from` towards `to` that reads on all of `on`, or `to` itself. */
function until(from, to, on, least) {
  for (let t = 0; t < 1; t += .05) { const c = mix(from, to, t); if (on.every(o => contrast(c, o) >= least)) return c; }
  return to;
}

export function palette(ground) {
  const dark = contrast('#ffffff', ground) > contrast('#000000', ground), pure = dark ? '#ffffff' : '#000000';
  // Panels lean towards the text, as in light and dark. On a middling color that would cost the text its contrast, so there they lean away.
  const to = dark ? 1 : -1, step = dark ? [.065, .125] : [.032, .075];
  const L = lab(rgb(ground))[0], least = [.2, .27]; // near black, a small step can't be seen
  let [paper, press] = step.map((d, i) => shift(ground, dark ? Math.max(d, least[i] - L) : -d));
  if (contrast(pure, press) < 8) [paper, press] = [.05, .1].map(d => shift(ground, -d * to));
  const on = [ground, paper, press], ink = until(mix(pure, ground, .1), pure, on, 7);
  const lit = mix(ink, ground, .15);
  return {dark, vars: {
    '--ground': ground, '--paper': paper, '--press': press, '--field': ground, '--ink': ink, '--on': ground,
    '--soft': until(mix(ground, ink, .6), ink, on, 4.5), '--mute': until(mix(ground, ink, .5), ink, on, 3),
    '--lit': contrast(lit, ground) >= 4.5 ? lit : ink, '--dot': mix(ground, ink, .19), '--rule': mix(ground, ink, .09),
    '--snap': ['#2f5bff', '#8fa4ff'].find(c => contrast(c, ground) >= 3) || ink,
  }};
}
