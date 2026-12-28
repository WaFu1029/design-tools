// The color picker: shades, hue, an eyedropper where the browser has one, and typed values.
import {rgb, hexOf} from './color.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const el = (tag, cls, more) => Object.assign(document.createElement(tag), {className: cls}, more);

/** Hue runs 0 to 360, everything else 0 to 1. */
export function hsv(hex) {
  const [r, g, b] = rgb(hex).map(v => v / 255), v = Math.max(r, g, b), d = v - Math.min(r, g, b);
  const h = !d ? 0 : v === r ? (g - b) / d : v === g ? 2 + (b - r) / d : 4 + (r - g) / d;
  return {h: (h * 60 + 360) % 360, s: v ? d / v : 0, v};
}
export function unhsv({h, s, v}) {
  const f = n => { const k = (n + h / 60) % 6; return 255 * (v - v * s * clamp(Math.min(k, 4 - k), 0, 1)); };
  return hexOf([f(5), f(3), f(1)]);
}
const toHsl = ({h, s, v}) => { const l = v * (1 - s / 2), m = Math.min(l, 1 - l); return {h, s: m ? (v - l) / m : 0, l}; };
const fromHsl = ({h, s, l}) => { const v = l + s * Math.min(l, 1 - l); return {h, s: v ? 2 * (1 - l / v) : 0, v}; };

/** Reads #abc, abcdef, rgb(1, 2, 3) or hsl(1 2% 3%). Returns null for anything else. */
export function read(text) {
  const t = text.trim().toLowerCase(), hex = t.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/)?.[1];
  if (hex) return hsv('#' + (hex.length === 3 ? hex.replace(/./g, '$&$&') : hex));
  const [, kind, a, b, c] = t.match(/^(rgb|hsl)a?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%?[\s,]+([\d.]+)%?\s*(?:[,/][^)]*)?\)$/) || [];
  if (kind === 'rgb') return hsv(hexOf([a, b, c].map(n => clamp(+n || 0, 0, 255))));
  if (kind === 'hsl') return fromHsl({h: (+a || 0) % 360, s: clamp(b / 100 || 0, 0, 1), l: clamp(c / 100 || 0, 0, 1)});
  return null;
}

const KINDS = {
  Hex: {names: ['Hex'], show: c => [unhsv(c)], take: ([t]) => /^\s*#?[0-9a-f]{6}\s*$/i.test(t) ? read(t) : null},
  RGB: {names: ['Red', 'Green', 'Blue'], max: [255, 255, 255], show: c => rgb(unhsv(c)), take: n => hsv(hexOf(n))},
  HSL: {names: ['Hue', 'Saturation', 'Lightness'], max: [360, 100, 100], show: c => { const {h, s, l} = toHsl(c); return [h, s * 100, l * 100].map(Math.round); }, take: ([h, s, l]) => fromHsl({h: h % 360, s: s / 100, l: l / 100})},
};
const DROPPER = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M11 5.500l3.500 3.500M12.200 6.700l-8 8L3.500 16.500l1.800-.7 8-8M10.200 4.700l5.100 5.100M12.600 5.300l1.900-1.900a1.500 1.500 0 0 1 2.100 2.100l-1.900 1.900"/></svg>';
let kind = 'Hex'; // the last way of typing a color, kept while the page is open

/** Builds a picker. `change` gets each new color as #rrggbb, `close` is called for Escape. */
export function picker(hex, {change, close}) {
  let c = hsv(hex), fields = [];
  const box = el('div', 'picker'), shade = el('div', 'shade', {tabIndex: 0}), knob = el('span', 'knob');
  const hue = el('input', 'hue', {type: 'range', min: 0, max: 360}), row = el('div', 'values'), typed = el('div', 'typed'), kinds = el('div', 'pick');
  box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Color picker');
  shade.setAttribute('role', 'slider'); shade.setAttribute('aria-label', 'Shade'); shade.setAttribute('aria-roledescription', 'two-way slider'); hue.setAttribute('aria-label', 'Hue');
  kinds.setAttribute('role', 'group'); kinds.setAttribute('aria-label', 'How to write the color');

  function draw(but) {
    const now = unhsv(c), s = Math.round(c.s * 100), v = Math.round(c.v * 100);
    box.style.setProperty('--hue', `hsl(${c.h} 100% 50%)`); box.style.setProperty('--now', now);
    knob.style.left = c.s * 100 + '%'; knob.style.top = (1 - c.v) * 100 + '%';
    shade.setAttribute('aria-valuenow', s); shade.setAttribute('aria-valuetext', `Saturation ${s}%, brightness ${v}%`);
    if (but !== hue) hue.value = c.h;
    if (!fields.includes(but)) KINDS[kind].show(c).forEach((t, i) => { fields[i].value = t; });
  }
  function move(next, but) { const was = unhsv(c); c = next; draw(but); const now = unhsv(c); if (now !== was) change(now); }
  /** Takes a color from outside. Gray has no hue and black has no saturation, so those stay where they were. */
  const set = (next, but) => move({h: next.s && next.v ? next.h : c.h, s: next.v ? next.s : c.s, v: next.v}, but);

  const slide = (s, v) => move({h: c.h, s: clamp(s, 0, 1), v: clamp(v, 0, 1)});
  const point = e => { const r = shade.getBoundingClientRect(); slide((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height); };
  shade.onpointerdown = e => { if (e.button) return; shade.setPointerCapture(e.pointerId); point(e); };
  shade.onpointermove = e => { if (shade.hasPointerCapture(e.pointerId)) point(e); };
  shade.onkeydown = e => {
    const d = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1]}[e.key]; if (!d) return;
    e.preventDefault(); const by = e.shiftKey ? .1 : .01; slide(c.s + d[0] * by, c.v + d[1] * by);
  };
  hue.oninput = () => move({...c, h: +hue.value % 360}, hue);

  function field(name, i) {
    const f = el('input', '', {maxLength: 40, autocomplete: 'off', spellcheck: false}), {max, take} = KINDS[kind];
    f.setAttribute('aria-label', name); if (max) f.inputMode = 'numeric';
    const live = () => {
      const whole = (max ? /[#a-z]/i : /\(/).test(f.value) && read(f.value); if (whole) return set(whole); // pasted
      if (!max) { const next = take([f.value]); if (next) set(next, f); return; }
      const n = fields.map(x => x.value.trim()); if (n.every(t => /^\d+$/.test(t))) set(take(n.map((t, j) => clamp(+t, 0, max[j]))), f);
    };
    f.oninput = live; f.onfocus = () => f.select();
    f.onchange = () => { const next = max ? null : read(f.value); if (next) set(next); draw(); }; // short hex waits for this, and anything unreadable goes back
    f.onkeydown = e => {
      if (e.key === 'Enter') { e.preventDefault(); f.onchange(); f.select(); }
      const d = {ArrowUp: 1, ArrowDown: -1}[e.key]; if (!d || !max || !/^\s*\d+\s*$/.test(f.value)) return;
      e.preventDefault(); f.value = clamp(+f.value + d * (e.shiftKey ? 10 : 1), 0, max[i]); live();
    };
    return f;
  }
  function write(k) {
    kind = k; fields = KINDS[k].names.map(field); typed.replaceChildren(...fields); draw();
    for (const b of kinds.children) b.setAttribute('aria-pressed', b.value === k);
  }
  for (const k of Object.keys(KINDS)) kinds.append(el('button', '', {type: 'button', value: k, textContent: k, onclick: () => write(k)}));

  if (window.EyeDropper) {
    const b = el('button', 'dropper', {type: 'button', title: 'Pick a color from the screen', innerHTML: DROPPER}); b.setAttribute('aria-label', b.title);
    b.onclick = async () => { try { const next = read((await new EyeDropper().open()).sRGBHex); if (next && box.isConnected) set(next); } catch {} }; // backing out isn't an error
    row.append(b);
  }
  box.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') close(); }; // Delete in here must not delete the thing being colored
  shade.append(knob); row.append(typed); box.append(shade, hue, row, kinds); write(kind);
  return {box, shade, /** Takes in a value still being typed. */ settle() { const f = fields.find(x => x === document.activeElement); if (f) f.onchange(); }};
}
