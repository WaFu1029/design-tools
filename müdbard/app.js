import * as store from './store.js';
import {lch, inkOn, nameOf, pull, merge, mud} from './color.js';
import {sing} from './verse.js';
import {pictures} from './example.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const uid = () => crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const GAP = 10, IMG_W = 280, ZMIN = .08, ZMAX = 6;
const FONTS = ['BDO Grotesk', 'DM Mono', 'Archivo Black', 'Bricolage Grotesque', 'Caveat', 'Fraunces', 'Gloock', 'Instrument Serif', 'Pixelify Sans', 'Playfair Display', 'Rubik Mono One', 'Space Grotesk', 'Syne', 'UnifrakturMaguntia'];
const LOCAL = {'BDO Grotesk': 'bdoGrotesk', 'DM Mono': 'DM Mono'};
const fam = f => `"${LOCAL[f] || f}", ${f === 'DM Mono' ? 'monospace' : 'sans-serif'}`;

const canvas = $('canvas'), world = $('world');
let boards = [], board = null, view = {x: 0, y: 0, z: 1};
let sel = new Set(), editing = null, turn = 0, palette = [], mudHex = null;
let past = [], future = [];
const els = new Map(), urls = new Map(), blobs = new Map();

/* ---------- Saving and undo ---------- */
let saveT = 0, saveWarned = false;
async function persist(b) {
  try { await store.put('boards', b); }
  catch (e) { if (!saveWarned) { saveWarned = true; toast('This browser would not save the board. Export a board file to keep it.'); } }
}
function save() { board.at = Date.now(); clearTimeout(saveT); const b = board; saveT = setTimeout(() => { saveT = 0; persist(b); }, 250); }
function flush() { if (saveT) { clearTimeout(saveT); saveT = 0; persist(board); } }
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => document.hidden && flush());

const snap = () => JSON.stringify(board.items);
function remember(before = snap()) { past.push(before); if (past.length > 100) past.shift(); future = []; }
function changed() { save(); render(); mood(); }
function travel(from, to) {
  if (!from.length) return;
  finishEdit();
  to.push(snap()); board.items = JSON.parse(from.pop());
  sel = new Set([...sel].filter(byId)); changed();
}
const undo = () => travel(past, future), redo = () => travel(future, past);
const byId = id => board.items.find(i => i.id === id);
const chosen = () => board.items.filter(i => sel.has(i.id));

/* ---------- Files ---------- */
async function urlFor(src) {
  if (!urls.has(src)) urls.set(src, (async () => { const f = await store.get('blobs', src); if (!f) return ''; blobs.set(src, f.blob); return URL.createObjectURL(f.blob); })());
  return urls.get(src);
}
async function loadImg(url) { const i = new Image(); i.src = url; await i.decode(); return i; }

/** Shrinks big pictures to 2000px, stores the file, and pulls its colors. */
async function keepImage(source) {
  let img = source, own = '';
  if (source instanceof Blob) { own = URL.createObjectURL(source); img = await loadImg(own).finally(() => setTimeout(() => URL.revokeObjectURL(own), 1000)); }
  const iw = img.naturalWidth || img.width || 800, ih = img.naturalHeight || img.height || 800;
  const k = Math.min(1, 2000 / Math.max(iw, ih)), w = Math.max(1, Math.round(iw * k)), h = Math.max(1, Math.round(ih * k));
  const c = el('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(img, 0, 0, w, h);
  const t = el('canvas'); t.width = t.height = 56;
  const g = t.getContext('2d', {willReadFrequently: true}); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, 56, 56);
  const px = g.getImageData(0, 0, 56, 56).data;
  let clear = false; for (let i = 3; i < px.length; i += 4) if (px[i] < 250) { clear = true; break; }
  const blob = await new Promise(r => c.toBlob(r, clear ? 'image/png' : 'image/jpeg', .9));
  const f = {id: uid(), blob, at: Date.now()};
  await store.put('blobs', f);
  blobs.set(f.id, blob); urls.set(f.id, Promise.resolve(URL.createObjectURL(blob)));
  return {type: 'image', src: f.id, w: IMG_W, h: Math.round(IMG_W * h / w), r: w / h, pal: pull(px)};
}

/* ---------- Adding things ---------- */
const box = items => items.length ? items.reduce((b, i) => ({x: Math.min(b.x, i.x), y: Math.min(b.y, i.y), X: Math.max(b.X, i.x + i.w), Y: Math.max(b.Y, i.y + i.h)}), {x: 1e9, y: 1e9, X: -1e9, Y: -1e9}) : null;
const toWorld = (cx, cy) => { const r = canvas.getBoundingClientRect(); return {x: (cx - r.left - view.x) / view.z, y: (cy - r.top - view.y) / view.z}; };
const middle = () => { const r = canvas.getBoundingClientRect(); return toWorld(r.left + r.width / 2, r.top + r.height / 2); };

/** Nearest free spot to a point, so new things never land on top of old ones. */
function spot(w, h, at) {
  const hit = (x, y) => board.items.some(i => x < i.x + i.w + GAP && x + w + GAP > i.x && y < i.y + i.h + GAP && y + h + GAP > i.y);
  for (let r = 0; r < 60; r++) for (let k = 0, n = r ? r * 8 : 1; k < n; k++) {
    const a = k / n * Math.PI * 2, x = Math.round(at.x - w / 2 + Math.cos(a) * r * 40), y = Math.round(at.y - h / 2 + Math.sin(a) * r * 40);
    if (!hit(x, y)) return {x, y};
  }
  return {x: at.x, y: at.y};
}
function add(list, at = middle()) {
  if (!list.length) return [];
  finishEdit(); remember();
  const out = list.map(i => { const it = {id: uid(), ...i}; Object.assign(it, spot(it.w, it.h, at)); board.items.push(it); return it; });
  sel = new Set(out.map(i => i.id)); changed(); reveal(out);
  return out;
}
function reveal(items) {
  const b = box(items), c = canvas.getBoundingClientRect(), p = {x: b.x * view.z + view.x, y: b.y * view.z + view.y, X: b.X * view.z + view.x, Y: b.Y * view.z + view.y};
  if (p.x < 0 || p.y < 0 || p.X > c.width || p.Y > c.height) fit();
}
const colorItem = hex => ({type: 'color', hex, w: 120, h: 120});
const noteItem = text => ({type: 'note', text, hex: '#ffffff', w: 240, h: 90});
async function addFiles(files, at) {
  const pics = [...files].filter(f => f.type.startsWith('image/'));
  if (!pics.length) { if (files.length) toast('Those files aren’t images, so nothing was added.'); return; }
  const target = board, got = []; let bad = 0;
  if (pics.length > 2) toast(`Adding ${pics.length} images…`, null, true);
  for (const f of pics) try { got.push(await keepImage(f)); } catch { bad++; }
  if (board !== target) return;
  add(got, at);
  if (bad) toast(`${bad} of ${pics.length} images couldn’t be read. Try saving ${bad > 1 ? 'them' : 'it'} as PNG or JPEG.`); else hideToast();
}
async function addUrl(url, at) {
  try {
    const r = await fetch(url); if (!r.ok) throw 0;
    const b = await r.blob(); if (!b.type.startsWith('image/')) throw 0;
    await addFiles([b], at); return true;
  } catch { return false; }
}
const HEX = /#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/gi;
const full = h => (h.length === 4 ? '#' + [...h.slice(1)].map(c => c + c).join('') : h).toLowerCase();
async function addText(t, at) {
  t = t.trim(); if (!t) return;
  const bare = /^(?:[0-9a-f]{6}|[0-9a-f]{3})$/i.test(t) && /\d/.test(t) ? ['#' + t] : null, hexes = bare || t.match(HEX);
  if (hexes && (bare || !t.replace(HEX, '').replace(/[\s,;|]/g, ''))) return void add([...new Set(hexes.map(full))].map(colorItem), at);
  if (/^https?:\/\/\S+$/.test(t) && /\.(png|jpe?g|webp|gif|avif|svg)(\?|$)/i.test(t)) {
    if (await addUrl(t, at)) return;
    return toast('That site doesn’t let other pages copy its images. Copy the image itself and paste it here.');
  }
  const [n] = add([noteItem(t.slice(0, 5000))], at); growNote(n); render();
}
function growNote(it) { // tall enough for its words
  const p = el('div', 'item note', it.text + (it.text.endsWith('\n') ? ' ' : '')); p.style.cssText = `width:${it.w}px;visibility:hidden`; world.append(p);
  it.h = Math.max(it.h, Math.ceil(p.offsetHeight)); p.remove();
}

/* ---------- Type ---------- */
const fontReady = new Map();
function useFont(f) {
  if (!fontReady.has(f)) fontReady.set(f, (async () => {
    if (!LOCAL[f]) await new Promise(ok => { const l = el('link'); l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(f).replaceAll('%20', '+')}&display=swap`; l.onload = l.onerror = ok; document.head.append(l); });
    await document.fonts.load(`40px ${fam(f)}`).catch(() => {});
  })());
  return fontReady.get(f);
}
function sizeType(it, keepWidth) {
  const g = sizeType.g ||= el('canvas').getContext('2d'), lines = it.text.split('\n');
  g.font = `100px ${fam(it.font)}`;
  const w = Math.max(20, ...lines.map(l => g.measureText(l).width)) / 100;
  if (keepWidth) it.size = clamp(it.w / (w + .1), 6, 600);
  const cx = it.x + it.w / 2;
  it.w = Math.ceil(it.size * (w + .1)); it.h = Math.ceil(it.size * 1.15 * lines.length + it.size * .15);
  if (!keepWidth && it.x != null) it.x = Math.round(cx - it.w / 2);
}
async function addTypeItem() {
  const it = {type: 'type', text: 'Say it in type', font: 'Fraunces', size: 56, hex: '#141414', w: 10, h: 10};
  const target = board; await useFont(it.font); if (board !== target) return;
  sizeType(it); const [n] = add([it]); edit(n.id);
}

/* ---------- Drawing the board ---------- */
function place(e, it) {
  Object.assign(e.style, {left: it.x + 'px', top: it.y + 'px', width: it.w + 'px', height: it.h + 'px'});
}
function make(it) {
  const e = el('div', 'item ' + it.type); e.dataset.id = it.id; e.tabIndex = 0; e.setAttribute('role', 'group');
  if (it.type === 'image') { const i = el('img'); i.alt = ''; i.draggable = false; urlFor(it.src).then(u => { if (u) i.src = u; }); e.append(i); }
  world.append(e); els.set(it.id, e); return e;
}
function render() {
  const live = new Set(board.items.map(i => i.id));
  for (const [id, e] of els) if (!live.has(id)) { e.remove(); els.delete(id); }
  board.items.forEach((it, n) => {
    const e = els.get(it.id) || make(it);
    place(e, it); e.style.zIndex = n; e.classList.toggle('on', sel.has(it.id));
    const label = it.type === 'image' ? 'Image' : it.type === 'color' ? `Color ${it.hex}, ${nameOf(it.hex)}` : `${it.type === 'note' ? 'Note' : 'Type'}: ${it.text.slice(0, 60)}`;
    e.setAttribute('aria-label', label + (sel.has(it.id) ? ', selected' : ''));
    if (it.type === 'image') e.firstChild.style.cssText = `filter:${it.gray ? 'grayscale(1)' : 'none'};transform:${it.flip ? 'scaleX(-1)' : 'none'}`;
    else if (it.type === 'color') { e.style.background = it.hex; e.style.color = inkOn(it.hex); e.textContent = it.hex; }
    else {
      if (it.type === 'note') { e.style.background = it.hex; e.style.color = inkOn(it.hex); }
      else { useFont(it.font); Object.assign(e.style, {color: it.hex, fontFamily: fam(it.font), fontSize: it.size + 'px'}); }
      if (editing !== it.id) e.textContent = it.text;
    }
    e.querySelectorAll('.h').forEach(h => h.remove());
    if (sel.size === 1 && sel.has(it.id) && editing !== it.id) for (const c of ['nw', 'ne', 'sw', 'se']) {
      const h = el('i', 'h ' + c); h.dataset.c = c; h.style.left = c[1] === 'w' ? 0 : '100%'; h.style.top = c[0] === 'n' ? 0 : '100%'; e.append(h);
    }
  });
  $('empty').hidden = board.items.length > 0;
  $('undo').disabled = !past.length; $('redo').disabled = !future.length;
  for (const id of ['tidy', 'byColor', 'stir']) $(id).disabled = board.items.length < 2;
  selBar();
}
function drawView() {
  world.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.z})`; world.style.setProperty('--z', view.z);
  $('zpct').textContent = Math.round(view.z * 100) + '%';
}
let viewT = 0;
const setView = v => { view = v; board.view = v; drawView(); clearTimeout(viewT); viewT = setTimeout(save, 400); };
function zoomAt(k, px, py) {
  const z = clamp(view.z * k, ZMIN, ZMAX), f = z / view.z;
  setView({x: px - (px - view.x) * f, y: py - (py - view.y) * f, z});
}
const zoomMid = k => zoomAt(k, canvas.clientWidth / 2, canvas.clientHeight / 2);
function fit() {
  const b = box(board.items), W = canvas.clientWidth, H = canvas.clientHeight;
  if (!b) return setView({x: W / 2, y: H / 2, z: 1});
  const z = clamp(Math.min((W - 48) / (b.X - b.x), (H - 48) / (b.Y - b.y)), ZMIN, 1.5);
  setView({x: W / 2 - (b.x + b.X) / 2 * z, y: H / 2 - (b.y + b.Y) / 2 * z, z});
}

/* ---------- Palette, mud and verse ---------- */
const GRAY = hex => { const L = lch(hex).L, v = Math.round(255 * L ** 1.15); return '#' + v.toString(16).padStart(2, '0').repeat(3); };
const colorsOf = it => it.type === 'image' ? it.gray ? it.pal.map(c => ({hex: GRAY(c.hex), w: c.w})) : it.pal
  : it.type === 'color' ? [{hex: it.hex, w: 1}] : it.type === 'type' ? [{hex: it.hex, w: .12}] : it.hex === '#ffffff' ? [] : [{hex: it.hex, w: 1}];
function mood() {
  const all = board.items.flatMap(i => colorsOf(i).map(c => ({hex: c.hex, w: c.w * i.w * i.h})));
  palette = merge(all); mudHex = mud(all);
  const p = $('pal'), key = palette.map(c => c.hex + c.w.toFixed(3)).join();
  $('palGrp').hidden = !palette.length;
  if (p.dataset.key !== key) {
    p.dataset.key = key;
    p.replaceChildren(...[...palette].sort((a, b) => lch(a.hex).L - lch(b.hex).L).map(c => {
      const b = el('button'); b.type = 'button'; b.title = `${nameOf(c.hex)} ${c.hex}`; b.setAttribute('aria-label', `Copy ${nameOf(c.hex)} ${c.hex}`);
      b.style.cssText = `--c:${c.hex};--on:${inkOn(c.hex)};--w:${Math.max(8, c.w * 100)}`; b.onclick = () => copy(c.hex, c.hex); return b;
    }));
  }
  if (mudHex) { $('mud').style.cssText = `--c:${mudHex};--on:${inkOn(mudHex)}`; $('mud').lastElementChild.textContent = mudHex; $('mud').setAttribute('aria-label', `All of it, stirred: copy ${mudHex}`); }
  const [a, b] = $('uu').querySelectorAll('i'), seen = palette.filter(c => lch(c.hex).L < .88);
  a.style.background = seen[0]?.hex || ''; b.style.background = (seen[1] || seen[0])?.hex || '';
  verse();
}
function verse() {
  const v = sing(palette, turn), q = $('verse'), t = v.lines.join('\n');
  if (q.dataset.t !== t) { q.dataset.t = t; q.replaceChildren(...v.lines.map(l => el('span', '', l))); }
  $('again').hidden = v.count < 2;
}

/* ---------- Arranging ---------- */
/** Packs everything into even columns that end on one line. Images are cropped slightly to make that true. */
function arrange(mode) {
  if (board.items.length < 2) return;
  finishEdit(); remember();
  let list = [...board.items], old = box(list);
  if (mode === 'stir') for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  else if (mode === 'color') {
    const key = i => { const c = [...colorsOf(i)].sort((a, b) => b.w * lch(b.hex).C - a.w * lch(a.hex).C)[0]; if (!c) return 1000; const {L, C, H} = lch(c.hex); return C < .03 ? 500 + L * 100 : (H + 20) % 360; };
    list = list.map(i => [key(i), i]).sort((a, b) => a[0] - b[0]).map(p => p[1]);
  } else list.sort((a, b) => (a.x + a.w / 2) - (b.x + b.w / 2) + ((a.y + a.h / 2) - (b.y + b.h / 2)) * 2);
  const n = clamp(Math.round(Math.sqrt(list.length * 1.5)), 2, 12), W = IMG_W, cols = Array.from({length: n}, () => ({h: 0, items: []}));
  for (const i of list) {
    i.w = W;
    if (i.type === 'image') i.h = W / i.r; else if (i.type === 'color') i.h = W * .45;
    else if (i.type === 'type') { sizeType(i, true); i.w = W; i.h += 24; } else { i.h = 60; growNote(i); }
  }
  const sum = list.reduce((s, i) => s + i.h + GAP, 0) / n; let c = 0;
  for (const i of list) {
    if (mode === 'color') { if (cols[c].h && cols[c].h + i.h / 2 > sum && c < n - 1) c++; } else c = cols.indexOf(cols.reduce((a, b) => b.h < a.h ? b : a));
    cols[c].items.push(i); cols[c].h += i.h + GAP;
  }
  const used = cols.filter(k => k.items.length), goal = used.reduce((s, k) => s + k.h, 0) / used.length;
  used.forEach((k, x) => {
    const bend = k.items.filter(i => i.type === 'image' || i.type === 'color'), stiff = k.items.filter(i => !bend.includes(i));
    const room = goal - k.items.length * GAP - stiff.reduce((s, i) => s + i.h, 0), have = bend.reduce((s, i) => s + i.h, 0);
    const f = have ? clamp(room / have, .6, 1.6) : 1; let y = 0;
    for (const i of k.items) { if (bend.includes(i)) i.h *= f; i.x = Math.round(x * (W + GAP)); const Y = y + i.h; i.y = Math.round(y); i.h = Math.round(Y) - i.y; y = Y + GAP; }
  });
  const now = box(list), dx = Math.round((old.x + old.X - now.x - now.X) / 2), dy = Math.round((old.y + old.Y - now.y - now.Y) / 2);
  for (const i of list) { i.x += dx; i.y += dy; }
  board.items = list; sel.clear();
  world.classList.add('moving'); setTimeout(() => world.classList.remove('moving'), 620);
  if (mode === 'stir') $('uu').classList.toggle('swap');
  changed(); fit();
}

/* ---------- Editing text and color ---------- */
function edit(id) {
  const it = byId(id); if (!it) return;
  if (it.type === 'color') return pickColor();
  if (it.type === 'image') return;
  finishEdit(); editing = id; sel = new Set([id]);
  const e = els.get(id), before = snap(), t = el('textarea'); t.value = it.text; t.setAttribute('aria-label', 'Text'); t.spellcheck = false;
  render(); e.replaceChildren(t);
  const size = () => { it.text = t.value; if (it.type === 'type') sizeType(it); else growNote(it); place(e, it); };
  t.oninput = size; t.focus(); t.select();
  t.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Escape' || (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey))) { ev.preventDefault(); finishEdit(); canvas.focus({preventScroll: true}); } };
  t.onblur = () => { if (editing === id) finishEdit(); };
  edit.before = before;
}
function finishEdit() {
  if (!editing) return;
  const it = byId(editing); editing = null;
  if (it && !it.text.trim()) { board.items = board.items.filter(i => i !== it); sel.delete(it.id); }
  if (snap() !== edit.before) remember(edit.before);
  changed();
}
let pickFor = null;
function pickColor(create) {
  const p = $('picker'); pickFor = create ? 'new' : [...sel];
  p.value = create ? mudHex || '#24408e' : chosen().find(i => i.hex)?.hex || '#24408e';
  pickColor.before = snap(); pickColor.moved = false;
  if (create) { pickFor = add([colorItem(p.value)]).map(i => i.id); pickColor.moved = true; }
  const at = els.get(pickFor[0])?.getBoundingClientRect(); if (at) { p.style.left = clamp(at.left, 0, innerWidth - 10) + 'px'; p.style.top = clamp(at.bottom, 0, innerHeight - 10) + 'px'; }
  try { p.showPicker(); } catch { p.click(); }
}
$('picker').oninput = e => {
  if (!pickColor.moved) { remember(pickColor.before); pickColor.moved = true; }
  for (const id of pickFor || []) { const i = byId(id); if (i?.hex) i.hex = e.target.value; }
  changed();
};

/* ---------- Selection actions ---------- */
let selKey = '';
function selBar() {
  const c = chosen(), one = c.length === 1 ? c[0] : null, key = c.map(i => i.id + i.gray + i.font).join() + (editing || '');
  if (key === selKey && $('sel').childElementCount) return; selKey = key;
  const b = (t, fn, on) => { const x = el('button', 'btn', t); x.type = 'button'; x.onpointerdown = e => e.preventDefault(); x.onclick = fn; if (on != null) x.setAttribute('aria-pressed', on); return x; };
  if (!c.length) return $('sel').replaceChildren(el('span', '', matchMedia('(pointer:coarse)').matches ? 'Tap something to edit it. Pinch to zoom.' : 'Double-click the canvas for a note. Hold Space to pan.'));
  const out = [];
  if (one && (one.type === 'type')) out.push(fontMenu(one));
  if (one && (one.type === 'type' || one.type === 'note')) out.push(b('Edit text', () => edit(one.id)));
  if (c.some(i => i.type === 'image')) {
    const pics = c.filter(i => i.type === 'image'), g = pics.every(i => i.gray);
    out.push(b('Pull colors', () => add(merge(pics.flatMap(colorsOf), 5).map(x => colorItem(x.hex)), {x: pics[0].x + pics[0].w + 70, y: pics[0].y + 60})));
    out.push(b('Grayscale', () => { remember(); pics.forEach(i => { i.gray = !g; }); changed(); }, g));
    out.push(b('Flip', () => { remember(); pics.forEach(i => { i.flip = !i.flip; }); changed(); }));
  }
  if (c.some(i => i.hex)) out.push(b('Color', () => pickColor()));
  if (one?.type === 'color') out.push(b('Copy hex', () => copy(one.hex, one.hex)));
  out.push(b('Duplicate', dupe), b('To front', () => order(true)), b('To back', () => order(false)), b('Delete', remove));
  $('sel').replaceChildren(...out);
}
function fontMenu(it) {
  const m = el('div', 'menu'), btn = el('button', 'dd-btn'), list = el('ul', 'dd-list'); btn.type = 'button'; list.hidden = true;
  btn.append(el('span', '', it.font), $('boardBtn').querySelector('svg').cloneNode(true)); m.append(btn, list);
  menu(m, () => FONTS.map(f => ({label: f, on: f === it.font, run: async () => { const id = it.id, tb = board; await useFont(f); if (board !== tb) return; const t = byId(id); if (!t) return; remember(); t.font = f; sizeType(t); changed(); }})), 'Font');
  return m;
}
function dupe() {
  if (!sel.size) return; remember();
  const n = chosen().map(i => ({...structuredClone(i), id: uid(), x: i.x + 20, y: i.y + 20}));
  board.items.push(...n); sel = new Set(n.map(i => i.id)); changed();
}
function order(front) { if (!sel.size) return; remember(); const a = chosen(), b = board.items.filter(i => !sel.has(i.id)); board.items = front ? [...b, ...a] : [...a, ...b]; changed(); }
function remove() { if (!sel.size) return; remember(); board.items = board.items.filter(i => !sel.has(i.id)); sel.clear(); changed(); canvas.focus({preventScroll: true}); }

/* ---------- Pointer ---------- */
const fingers = new Map(); let act = null, space = false, pinch = null;
const local = e => { const r = canvas.getBoundingClientRect(); return {x: e.clientX - r.left, y: e.clientY - r.top}; };
canvas.addEventListener('pointerdown', e => {
  if (e.target.closest('button,textarea')) return;
  if (editing) finishEdit();
  fingers.set(e.pointerId, local(e)); canvas.setPointerCapture(e.pointerId);
  if (fingers.size === 2) { cancelAct(); const [a, b] = [...fingers.values()]; pinch = {d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}; return; }
  if (fingers.size > 2) return;
  const p = local(e), w = toWorld(e.clientX, e.clientY), h = e.target.closest('.h'), id = e.target.closest('.item')?.dataset.id;
  if (space || e.button === 1) { e.preventDefault(); act = {k: 'pan', p, v: {...view}}; canvas.classList.add('pan'); return; }
  if (e.button) return;
  if (h) { act = {k: 'size', w, c: h.dataset.c, it: byId(id), o: {...byId(id)}, before: snap()}; return; }
  if (id) {
    const had = sel.has(id);
    if (e.shiftKey) { had ? sel.delete(id) : sel.add(id); } else if (!had) sel = new Set([id]);
    act = {k: 'move', w, p, had, id, shift: e.shiftKey, before: snap(), o: new Map(chosen().map(i => [i.id, {x: i.x, y: i.y}]))};
    els.get(id).focus({preventScroll: true}); render(); return;
  }
  canvas.focus({preventScroll: true});
  if (e.pointerType === 'touch') { act = {k: 'pan', p, v: {...view}, tap: true}; return; }
  act = {k: 'marq', p, w, keep: e.shiftKey ? new Set(sel) : new Set()}; sel = new Set(act.keep); render();
});
function cancelAct() { if (act && (act.k === 'move' || act.k === 'size') && act.moved) { board.items = JSON.parse(act.before); render(); } act = null; tidyUp(); }
function tidyUp() { $('marq').hidden = $('gx').hidden = $('gy').hidden = true; canvas.classList.toggle('pan', space); }
canvas.addEventListener('pointermove', e => {
  if (!fingers.has(e.pointerId)) return;
  const p = local(e); fingers.set(e.pointerId, p);
  if (pinch && fingers.size >= 2) {
    const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
    view = {...view, x: view.x + x - pinch.x, y: view.y + y - pinch.y}; zoomAt(d / (pinch.d || 1), x, y); pinch = {d, x, y}; return;
  }
  if (!act) return;
  if (!act.moved && act.p && Math.hypot(p.x - act.p.x, p.y - act.p.y) < 4) return;
  const w = toWorld(e.clientX, e.clientY), first = !act.moved; act.moved = true;
  if (act.k === 'pan') setView({...act.v, x: act.v.x + p.x - act.p.x, y: act.v.y + p.y - act.p.y});
  else if (act.k === 'marq') {
    const x = Math.min(act.w.x, w.x), y = Math.min(act.w.y, w.y), X = Math.max(act.w.x, w.x), Y = Math.max(act.w.y, w.y), m = $('marq'); m.hidden = false;
    Object.assign(m.style, {left: Math.min(act.p.x, p.x) + 'px', top: Math.min(act.p.y, p.y) + 'px', width: Math.abs(p.x - act.p.x) + 'px', height: Math.abs(p.y - act.p.y) + 'px'});
    sel = new Set([...act.keep, ...board.items.filter(i => i.x < X && i.x + i.w > x && i.y < Y && i.y + i.h > y).map(i => i.id)]); render();
  } else if (act.k === 'move') {
    if (first && !act.o.size) { act = null; return; }
    if (first && e.altKey) { const n = chosen().map(i => ({...structuredClone(i), id: uid()})); board.items.push(...n); sel = new Set(n.map(i => i.id)); act.o = new Map(n.map(i => [i.id, {x: i.x, y: i.y}])); }
    let dx = w.x - act.w.x, dy = w.y - act.w.y;
    const its = chosen(); for (const i of its) { const o = act.o.get(i.id); i.x = o.x + dx; i.y = o.y + dy; }
    const s = e.metaKey || e.ctrlKey ? {dx: 0, dy: 0} : snapTo(box(its));
    for (const i of its) { i.x = Math.round(i.x + s.dx); i.y = Math.round(i.y + s.dy); if (first) continue; place(els.get(i.id), i); }
    if (first) render();
    guides(s);
  } else if (act.k === 'size') {
    const {it, o, c} = act, sx = c[1] === 'w' ? -1 : 1, sy = c[0] === 'n' ? -1 : 1, dx = (w.x - act.w.x) * sx, dy = (w.y - act.w.y) * sy;
    let W = Math.max(24, o.w + dx), H = Math.max(24, o.h + dy);
    const lock = it.type === 'type' || (it.type === 'image') !== e.shiftKey;
    if (lock) { const f = Math.max(W / o.w, H / o.h); W = o.w * f; H = o.h * f; if (it.type === 'type') { it.size = o.size * f; els.get(it.id).style.fontSize = it.size + 'px'; } }
    it.w = Math.round(W); it.h = Math.round(H); it.x = sx < 0 ? Math.round(o.x + o.w - W) : o.x; it.y = sy < 0 ? Math.round(o.y + o.h - H) : o.y;
    place(els.get(it.id), it);
  }
});
function up(e) {
  if (!fingers.delete(e.pointerId)) return;
  if (pinch) { if (fingers.size < 2) pinch = null; act = null; return; }
  const a = act; act = null; tidyUp(); if (!a) return;
  if (e.type === 'pointercancel') { if (a.moved && a.before) { board.items = JSON.parse(a.before); render(); } return; }
  if (a.moved && (a.k === 'move' || a.k === 'size')) { if (a.it?.type === 'note') { growNote(a.it); } if (snap() !== a.before) remember(a.before); changed(); }
  else if (a.k === 'move' && a.had && !a.shift) { sel = new Set([a.id]); render(); }
  else if (a.tap && !a.moved) { sel.clear(); render(); }
}
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('dblclick', e => {
  if (e.target.closest('button,textarea')) return;
  const r = canvas.getBoundingClientRect(), id = document.elementsFromPoint(e.clientX, e.clientY).find(x => x.classList?.contains('item'))?.dataset.id;
  if (id) return edit(id);
  if (e.clientX < r.left) return;
  const w = toWorld(e.clientX, e.clientY), [n] = add([{...noteItem(''), h: 60}], {x: w.x + 120, y: w.y + 30}); edit(n.id);
});
canvas.addEventListener('wheel', e => {
  e.preventDefault(); const p = local(e), u = e.deltaMode === 1 ? 16 : 1;
  if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-clamp(e.deltaY * u, -60, 60) * .01), p.x, p.y);
  else setView({...view, x: view.x - (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * u, y: view.y - (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * u});
}, {passive: false});
/** Snaps to neighbours' edges, and to one gap away from them. */
function snapTo(b) {
  const near = 6 / view.z, best = {x: near, y: near, dx: 0, dy: 0, gx: null, gy: null};
  const t = (axis, from, to, line) => { const d = to - from; if (Math.abs(d) < best[axis]) { best[axis] = Math.abs(d); best['d' + axis] = d; best['g' + axis] = line; } };
  for (const i of board.items) if (!sel.has(i.id)) for (const [ax, p, s, a, z] of [['x', i.x, i.w, b.x, b.X], ['y', i.y, i.h, b.y, b.Y]]) {
    t(ax, a, p, p); t(ax, a, p + s + GAP, p + s + GAP); t(ax, z, p + s, p + s); t(ax, z, p - GAP, p - GAP); t(ax, (a + z) / 2, p + s / 2, p + s / 2);
  }
  return best;
}
function guides(s) {
  $('gx').hidden = s.gx == null; $('gy').hidden = s.gy == null;
  if (s.gx != null) $('gx').style.left = s.gx * view.z + view.x + 'px';
  if (s.gy != null) $('gy').style.top = s.gy * view.z + view.y + 'px';
}

/* ---------- Keyboard, paste, drop ---------- */
canvas.tabIndex = 0;
world.addEventListener('focusin', e => { const id = e.target.dataset?.id; if (id && e.target.matches(':focus-visible') && !sel.has(id) && !act && !editing) { sel = new Set([id]); render(); } });
const typing = e => e.target.closest?.('input[type=text],textarea');
addEventListener('keydown', e => {
  if (typing(e) || e.target.closest?.('.menu')) return;
  const m = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), onBtn = e.target.closest?.('button,a');
  const hit = fn => { e.preventDefault(); fn(); };
  if (k === ' ' && !onBtn) { e.preventDefault(); if (!space) { space = true; canvas.classList.add('pan'); } return; }
  if (m && k === 'z') return hit(e.shiftKey ? redo : undo);
  if (m && k === 'y') return hit(redo);
  if (m && k === 'd') return hit(dupe);
  if (m && k === 'a') return hit(() => { sel = new Set(board.items.map(i => i.id)); render(); });
  if (m && k === '0') return hit(fit);
  if (m && (k === '=' || k === '+')) return hit(() => zoomMid(1.25));
  if (m && k === '-') return hit(() => zoomMid(.8));
  if (m) return;
  if (k === 'delete' || k === 'backspace') return hit(remove);
  if (k === 'escape') { cancelAct(); sel.clear(); return render(); }
  if (k === ']') return order(true);
  if (k === '[') return order(false);
  if (k === 'enter' && !onBtn && sel.size === 1) return hit(() => edit([...sel][0]));
  const d = {arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1]}[k];
  if (d && sel.size) hit(() => { if (!e.repeat) remember(); const s = e.shiftKey ? GAP : 1; for (const i of chosen()) { i.x += d[0] * s; i.y += d[1] * s; } changed(); });
});
addEventListener('keyup', e => { if (e.key === ' ') { space = false; if (act?.k !== 'pan') canvas.classList.remove('pan'); } });
addEventListener('blur', () => { space = false; canvas.classList.remove('pan'); });
addEventListener('paste', e => {
  if (typing(e)) return;
  const f = [...e.clipboardData.files]; e.preventDefault();
  if (f.length) addFiles(f); else addText(e.clipboardData.getData('text/plain'));
});
let depth = 0;
addEventListener('dragenter', e => { e.preventDefault(); depth++; canvas.classList.add('over'); });
addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; canvas.classList.remove('over'); } });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', async e => {
  if (typing(e)) return;
  e.preventDefault(); depth = 0; canvas.classList.remove('over');
  const at = canvas.contains(e.target) ? toWorld(e.clientX, e.clientY) : middle(), d = e.dataTransfer, files = [...d.files], html = d.getData('text/html'), text = d.getData('text/uri-list') || d.getData('text/plain');
  const pack = files.find(f => /\.(json|mudbard)$/i.test(f.name)); if (pack) return openBoard(pack);
  if (files.length) return addFiles(files, at);
  const src = html && new DOMParser().parseFromString(html, 'text/html').querySelector('img')?.getAttribute('src');
  if (src && /^(https?:|data:image\/)/.test(src)) { if (!await addUrl(src, at)) toast('That site doesn’t let other pages copy its images. Copy the image itself and paste it here.'); return; }
  addText(text, at);
});

/* ---------- Menus ---------- */
function menu(wrap, options, label) {
  const btn = wrap.querySelector('button'), list = wrap.querySelector('ul'), id = uid(); let on = 0, opts = [];
  btn.setAttribute('aria-haspopup', 'menu'); btn.setAttribute('aria-expanded', 'false'); list.setAttribute('role', 'menu'); list.setAttribute('aria-label', label);
  const mark = i => { on = clamp(i, 0, opts.length - 1); [...list.children].forEach((l, j) => l.classList.toggle('on', j === on)); btn.setAttribute('aria-activedescendant', id + on); list.children[on]?.scrollIntoView({block: 'nearest'}); };
  const close = () => { list.hidden = true; delete wrap.dataset.open; btn.setAttribute('aria-expanded', 'false'); btn.removeAttribute('aria-activedescendant'); document.removeEventListener('pointerdown', away, true); };
  const away = e => { if (!wrap.contains(e.target)) close(); };
  const run = i => { close(); btn.focus(); opts[i]?.run(); };
  const open = () => {
    opts = options();
    list.replaceChildren(...opts.map((o, i) => {
      const l = el('li', 'dd-opt'), s = el('span', '', o.label); l.id = id + i; l.setAttribute('role', o.on == null ? 'menuitem' : 'menuitemradio'); if (o.on != null) l.setAttribute('aria-checked', o.on);
      if (o.note) s.append(el('small', '', o.note)); l.append(s); l.onpointermove = () => { if (on !== i) mark(i); }; l.onclick = () => run(i); return l;
    }));
    list.hidden = false; wrap.dataset.open = ''; btn.setAttribute('aria-expanded', 'true'); mark(Math.max(0, opts.findIndex(o => o.on))); document.addEventListener('pointerdown', away, true);
  };
  btn.onclick = () => list.hidden ? open() : close();
  btn.onkeydown = e => {
    const k = e.key;
    if (list.hidden) { if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); open(); } return; }
    const to = {ArrowDown: on + 1, ArrowUp: on - 1, Home: 0, End: opts.length - 1}[k];
    if (to != null) { e.preventDefault(); mark(to); } else if (k === 'Enter' || k === ' ') { e.preventDefault(); run(on); } else if (k === 'Escape' || k === 'Tab') close();
  };
}

/* ---------- Boards ---------- */
function show(b) {
  finishEdit(); flush();
  board = b; sel.clear(); past = []; future = []; turn = 0; selKey = '';
  for (const e of els.values()) e.remove(); els.clear();
  try { localStorage.setItem('mudbard', b.id); } catch {}
  $('boardBtn').firstElementChild.textContent = b.name;
  render(); mood();
  if (b.view) { view = b.view; drawView(); } else fit();
}
function freshName() { let n = boards.length + 1; while (boards.some(b => b.name === `Board ${n}`)) n++; return `Board ${n}`; }
function newBoard(name = freshName(), items = []) { const b = {id: uid(), name, items, at: Date.now()}; boards.push(b); show(b); save(); return b; }
function rename() {
  const i = $('boardName'); i.value = board.name; i.hidden = false; $('boardMenu').hidden = true; i.focus(); i.select();
  const end = keep => { if (i.hidden) return; i.hidden = true; $('boardMenu').hidden = false; if (keep && i.value.trim()) { board.name = i.value.trim(); $('boardBtn').firstElementChild.textContent = board.name; save(); } $('boardBtn').focus(); };
  i.onblur = () => end(true); i.onkeydown = e => { if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); };
}
async function dropBoard() {
  finishEdit(); clearTimeout(saveT); saveT = 0; clearTimeout(viewT);
  const gone = board, at = boards.indexOf(gone); boards.splice(at, 1);
  await store.del('boards', gone.id);
  let filler = null; if (boards.length) show(boards[Math.min(at, boards.length - 1)]); else filler = newBoard('Board 1');
  toast(`Deleted “${gone.name}”.`, {label: 'Undo', run: () => { if (filler && !filler.items.length) { boards = boards.filter(b => b !== filler); clearTimeout(saveT); saveT = 0; store.del('boards', filler.id); } boards.splice(at, 0, gone); show(gone); save(); }});
}
async function example(target) {
  const pics = []; for (const c of pictures()) pics.push(await keepImage(c));
  await Promise.all(['UnifrakturMaguntia', 'BDO Grotesk'].map(useFont));
  if (board !== target) return;
  const type = {type: 'type', text: 'Harvest\nMoon', font: 'UnifrakturMaguntia', size: 70, hex: '#24408e', w: 280, h: 160};
  const items = [pics[0], pics[3], type, pics[1], colorItem('#f0562b'), pics[2], pics[4], colorItem('#ffc53a'), {...noteItem('Poster for the autumn concert. Fruit, late light, printed in two inks on cheap paper.'), h: 60}, pics[5], colorItem('#24408e')];
  board.items = items.map((i, n) => ({...i, id: uid(), x: n * 10, y: n * 10}));
  arrange('tidy'); past = []; render();
}

/* ---------- Export ---------- */
const fileName = ext => (board.name.replace(/[\\/:*?"<>|]+/g, '').trim() || 'board') + ext;
function download(blob, name) { const a = el('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); }
function wrapText(g, text, w) {
  const out = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/(?<=\s)/)) {
      if (!line || g.measureText((line + word).trimEnd()).width <= w) line += word; else { out.push(line); line = word; }
      while (g.measureText(line.trimEnd()).width > w && line.length > 1) { let n = line.length - 1; while (n > 1 && g.measureText(line.slice(0, n)).width > w) n--; out.push(line.slice(0, n)); line = line.slice(n); }
    }
    out.push(line);
  }
  return out;
}
async function exportPng() {
  if (!board.items.length) return toast('This board is empty. Add something before exporting.');
  finishEdit();
  const pad = 40, b = box(board.items), W = b.X - b.x + pad * 2, H = b.Y - b.y + pad * 2, k = Math.min(2, 8000 / Math.max(W, H), Math.sqrt(4e7 / (W * H)));
  const c = el('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.scale(k, k); g.fillStyle = '#f3f3f3'; g.fillRect(0, 0, W, H); g.translate(pad - b.x, pad - b.y);
  await document.fonts.load('16px bdoGrotesk').catch(() => {});
  for (const i of board.items) {
    g.save(); g.textBaseline = 'alphabetic';
    if (i.type !== 'type') { g.beginPath(); g.roundRect(i.x, i.y, i.w, i.h, 4); g.clip(); }
    if (i.type === 'image') {
      const u = await urlFor(i.src); if (u) {
        const m = await loadImg(u), s = Math.max(i.w / m.naturalWidth, i.h / m.naturalHeight), sw = i.w / s, sh = i.h / s;
        g.translate(i.x + i.w / 2, i.y + i.h / 2); if (i.flip) g.scale(-1, 1);
        g.drawImage(m, (m.naturalWidth - sw) / 2, (m.naturalHeight - sh) / 2, sw, sh, -i.w / 2, -i.h / 2, i.w, i.h);
        if (i.gray) { g.globalCompositeOperation = 'saturation'; g.fillStyle = '#808080'; g.fillRect(-i.w / 2, -i.h / 2, i.w, i.h); }
      }
    } else if (i.type === 'type') {
      await useFont(i.font); g.font = `${i.size}px ${fam(i.font)}`; g.fillStyle = i.hex; g.textAlign = 'center'; g.textBaseline = 'middle';
      const ls = i.text.split('\n'), lh = i.size * 1.15; ls.forEach((t, n) => g.fillText(t, i.x + i.w / 2, i.y + i.h / 2 + (n - (ls.length - 1) / 2) * lh));
    } else {
      g.fillStyle = i.hex; g.fillRect(i.x, i.y, i.w, i.h); g.fillStyle = inkOn(i.hex);
      if (i.type === 'color') { g.font = '12px "DM Mono", monospace'; g.fillText(i.hex, i.x + 12, i.y + i.h - 14); }
      else { g.font = '16px bdoGrotesk, sans-serif'; try { g.letterSpacing = '-0.32px'; } catch {} wrapText(g, i.text, i.w - 32).forEach((t, n) => g.fillText(t.trimEnd(), i.x + 16, i.y + 14 + n * 23.2 + 17)); }
    }
    g.restore();
  }
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  if (!blob) return toast('This board is too large for one image. Move things closer together and try again.');
  download(blob, fileName('.png'));
}
function cssVars() {
  const seen = {}, rows = palette.map(c => { const n = nameOf(c.hex).replace(' ', '-'); seen[n] = (seen[n] || 0) + 1; return `  --${n}${seen[n] > 1 ? '-' + seen[n] : ''}: ${c.hex};`; });
  if (mudHex) rows.push(`  --mud: ${mudHex};`);
  return `:root {\n${rows.join('\n')}\n}`;
}
const dataUrl = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
async function exportBoard() {
  finishEdit(); const files = {};
  for (const s of new Set(board.items.map(i => i.src).filter(Boolean))) { await urlFor(s); if (blobs.has(s)) files[s] = await dataUrl(blobs.get(s)); }
  download(new Blob([JSON.stringify({mudbard: 1, name: board.name, items: board.items, files})], {type: 'application/json'}), fileName('.mudbard.json'));
}
/** Board files can come from anyone, so every field is checked before use. */
async function openBoard(file) {
  try {
    const d = JSON.parse(await file.text()); if (d.mudbard !== 1 || !Array.isArray(d.items)) throw 0;
    const num = (v, a, b) => { if (!Number.isFinite(v)) throw 0; return clamp(v, a, b); }, hex = v => /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : '#888888', ids = {}, items = [];
    for (const i of d.items.slice(0, 2000)) {
      const o = {id: uid(), type: i.type, x: num(i.x, -1e6, 1e6), y: num(i.y, -1e6, 1e6), w: num(i.w, 4, 2e4), h: num(i.h, 4, 2e4)};
      if (i.type === 'image') {
        const s = Object.hasOwn(d.files || {}, i.src) ? d.files[i.src] : null; if (typeof s !== 'string' || !/^data:image\/(png|jpeg|webp|gif);base64,/.test(s)) continue;
        ids[i.src] ||= await keepImage(await (await fetch(s)).blob());
        Object.assign(o, {src: ids[i.src].src, r: ids[i.src].r, pal: ids[i.src].pal, gray: !!i.gray, flip: !!i.flip});
      } else if (i.type === 'color') o.hex = hex(i.hex);
      else if (i.type === 'note' || i.type === 'type') { o.text = String(i.text ?? '').slice(0, 5000); o.hex = hex(i.hex); if (i.type === 'type') { o.font = FONTS.includes(i.font) ? i.font : FONTS[0]; o.size = num(i.size, 4, 2000); } }
      else continue;
      items.push(o);
    }
    newBoard(String(d.name || 'Opened board').slice(0, 60), items); toast(`Opened “${board.name}”.`);
  } catch { toast('That isn’t a müdbard board file. Choose one saved with Export, Board file.'); }
}
async function copy(text, what) {
  try { await navigator.clipboard.writeText(text); toast(`Copied ${what}.`); } catch { toast(`Copying was blocked. The value is ${text}`); }
}

/* ---------- Toast ---------- */
let toastT = 0;
function hideToast() { clearTimeout(toastT); $('toast').hidden = true; }
function toast(msg, action, stay) {
  const t = $('toast'); t.replaceChildren(el('span', '', msg));
  if (action) { const b = el('button', '', action.label); b.type = 'button'; b.onclick = () => { hideToast(); action.run(); }; t.append(b); }
  t.hidden = false; clearTimeout(toastT); if (!stay) toastT = setTimeout(hideToast, action ? 9000 : 4000);
}

/* ---------- Wiring ---------- */
$('addImage').onclick = () => $('file').click();
$('file').onchange = e => { addFiles([...e.target.files]); e.target.value = ''; };
$('addColor').onclick = () => pickColor(true);
$('addNote').onclick = () => { const [n] = add([{...noteItem(''), h: 60}]); edit(n.id); };
$('addType').onclick = addTypeItem;
$('tidy').onclick = () => arrange('tidy'); $('byColor').onclick = () => arrange('color'); $('stir').onclick = () => arrange('stir');
$('mud').onclick = () => mudHex && copy(mudHex, mudHex);
$('palAdd').onclick = () => { const b = box(board.items); add(palette.map(c => colorItem(c.hex)), {x: b.X + 80, y: (b.y + b.Y) / 2}); };
$('again').onclick = () => { turn++; verse(); };
$('undo').onclick = undo; $('redo').onclick = redo; $('fit').onclick = fit;
$('zin').onclick = () => zoomMid(1.25); $('zout').onclick = () => zoomMid(.8); $('zpct').onclick = () => zoomMid(1 / view.z);
$('newBoard').onclick = () => newBoard(); $('renBoard').onclick = rename; $('delBoard').onclick = dropBoard;
$('openFile').onclick = () => $('bfile').click(); $('bfile').onchange = e => { if (e.target.files[0]) openBoard(e.target.files[0]); e.target.value = ''; };
$('example').onclick = () => example(board);
menu($('boardMenu'), () => boards.map(b => ({label: b.name, on: b === board, run: () => b !== board && show(b)})), 'Boards');
menu($('exMenu'), () => [
  {label: 'PNG image', note: 'The whole board, double size', run: exportPng},
  {label: 'CSS variables', note: 'Copies the palette and its mud', run: () => palette.length ? copy(cssVars(), 'the palette as CSS') : toast('There are no colors on this board yet.')},
  {label: 'Board file', note: 'Opens again here, or on another computer', run: exportBoard},
], 'Export');

await store.open();
boards = await store.all('boards').catch(() => []);
boards.sort((a, b) => a.name.localeCompare(b.name, undefined, {numeric: true}));
let last = null; try { last = localStorage.getItem('mudbard'); } catch {}
await document.fonts.load('16px bdoGrotesk').catch(() => {});
if (boards.length) show(boards.find(b => b.id === last) || boards[0]);
else { const b = newBoard('Example'); await example(b); }
if (!store.persistent) toast('This browser isn’t saving boards. Export a board file to keep your work.');
store.sweep().catch(() => {});
