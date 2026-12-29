import {offerApp} from './download.js';
import * as store from './online/store.js';
import {sync} from './online/sync.js';
import {CONNECTOR, API, supabase} from './online/config.js';
import {pull, inkOn, inkOf, lch, family, HUES} from './color.js';
import {firstBoard, sample} from './samples.js';
import {related, ideas, crowded} from './related.js';
import {looksOf, shownTags, autoOf, byHand, showing} from './auto.js';
import {MAX, KEEP, LONG, most, areas, within, touch, hasTag, groupsOn, prune, swapTag, join, leave, heading, tidyGroup, nextName, regrouped} from './groups.js';
import {holding, targets, nudge, stretch, guides} from './snap.js';
import {organizer} from './organize.js';
import {judge, asked} from './everywhere.js';
import * as see from './see.js';
import {MOST, annotate, placesOf, arrange, matches, alike, fingerprint, settle, adopt, refit, cleanConfig} from './configs.js';
import {configurator} from './configure.js';
import {picker} from './picker.js';
import {palette, contrast} from './palette.js';
import {boardsPage} from './boards.js';
import {connectSteps} from './apps.js';
import {linkedApps} from './online/linked.js';
import {deleteAccount} from './online/leave.js';
import {openPage, pageOpen, onPage, startPages} from './pages.js';
import {figmaOf, isFigma, pageOf, embedOf, isSvg, isLayers} from './figma.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (cls, text, run) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = run; return b; };
const uid = () => crypto.randomUUID();
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const kept = (k, or) => { try { return localStorage.getItem(k) || or; } catch { return or; } };
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const EASE = {duration: 350, easing: 'cubic-bezier(.4,0,.2,1)'};
const GAP = 10, LABEL = 24, SEED = 2; // the sample board's version: raise it to show everyone a new one

const canvas = $('canvas'), world = $('world'), page = $('page');
let boards = [], board = null, view = {x: 0, y: 0, z: 1}, past = [], future = [], cloud = null, db = null, user = null;
const sel = new Set(), els = new Map(), grounds = new Map(), urls = new Map(), blobs = new Map();
const byId = id => board.items.find(i => i.id === id);

/* ---------- Saving and undo ---------- */
let saveT = 0;
const persist = b => store.put('boards', b).catch(() => toast('This browser is out of room, so the last change isn’t saved.'));
function save() { cloud?.push(); board.at = Date.now(); clearTimeout(saveT); saveT = setTimeout(flush, 250); }
function flush() { if (saveT) { clearTimeout(saveT); saveT = 0; persist(board); } }
const snap = () => JSON.stringify(board.items);
/** The board's configurations and which one it is in. They are replaced, never changed, so a step can just hold on to them. */
const setup = () => ({configs: board.configs || [], config: board.config || null});
/** Each step back is the board's items as text, its configurations, plus `also`: tags it changed on other boards,
    and `ask`: the tags new things got by themselves, if it changed those. */
let edit = null; // the board before the person's latest edit, until changed() has looked at it
function remember(before = snap(), also = [], ask) { delete board.sample; edit = before; past.push({items: before, also, ask, ...setup()}); if (past.length > 100) past.shift(); future = []; }
function changed() { keepUp(); save(); render(); }
/** Sets tags on other boards, and returns what puts them back. */
function elsewhere(list) {
  const back = [];
  for (const {board: id, tags} of list) {
    const b = boards.find(x => x.id === id), was = []; if (!b) continue;
    for (const [i, t] of tags) { const it = b.items.find(x => x.id === i); if (it) { was.push([i, {tags: it.tags || [], auto: autoOf(it)}]); putTags(it, t); } }
    if (was.length) { delete b.sample; b.at = Date.now(); persist(b); back.push({board: id, tags: was}); }
  }
  return back;
}
function travel(from, to) { if (!from.length || focus) return; const s = from.pop(); to.push({items: snap(), also: elsewhere(s.also), ask: s.ask && asked.list, ...setup()}); if (s.ask) asked.list = s.ask; board.items = JSON.parse(s.items); board.configs = s.configs; board.config = s.config; takeIn(board); for (const id of sel) if (!byId(id)) sel.delete(id); hideToast(); changed(); }
const undo = () => travel(past, future), redo = () => travel(future, past);
/** Folds a change that isn't the person's own into the undo history, so undoing never takes it back. */
function fold(b, put, del = []) {
  if (b !== board) return;
  const into = s => { const m = new Map(JSON.parse(s.items).map(i => [i.id, i])); for (const i of put) m.set(i.id, i); for (const id of del) m.delete(id); return {...s, items: JSON.stringify([...m.values()])}; };
  past = past.map(into); future = future.map(into);
}
/** Changes a board's list of configurations, in the undo history too. */
function eachSetup(b, run) {
  b.configs = run(b.configs || []); if (b !== board) return;
  const into = s => ({...s, configs: run(s.configs)}); past = past.map(into); future = future.map(into);
}

/* ---------- Images ---------- */
async function urlFor(src) {
  if (!urls.has(src)) urls.set(src, (async () => { const f = await store.get('blobs', src) || await cloud?.fetch(src).catch(() => null); if (!f) { urls.delete(src); return ''; } blobs.set(src, f.blob); return URL.createObjectURL(f.blob); })());
  return urls.get(src);
}
/** Shrinks big pictures to 1600px and pulls their colors. */
async function digest(blob) {
  const own = URL.createObjectURL(blob), img = new Image(); img.src = own;
  try { await img.decode(); } finally { setTimeout(() => URL.revokeObjectURL(own), 1000); }
  const iw = img.naturalWidth || 800, ih = img.naturalHeight || 800, k = blob.type.startsWith('image/svg') ? 1200 / Math.max(iw, ih) : Math.min(1, 1600 / Math.max(iw, ih)); // a drawing stays sharp at any size
  const c = el('canvas'), t = el('canvas'); c.width = Math.max(1, Math.round(iw * k)); c.height = Math.max(1, Math.round(ih * k)); t.width = t.height = 56;
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const g = t.getContext('2d', {willReadFrequently: true}); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, 56, 56);
  const px = g.getImageData(0, 0, 56, 56).data;
  let clear = false; for (let i = 3; i < px.length; i += 4) if (px[i] < 250) { clear = true; break; }
  const fine = pull(px, 16), out = await new Promise(r => c.toBlob(r, clear ? 'image/webp' : 'image/jpeg', .88)); // Safari makes a PNG instead of WebP
  return {blob: out, r: c.width / c.height, pal: pull(px), fine, sure: looksOf({pal: fine}).sure}; // small strong colors blur away in the short palette
}
/** A stored picture's colors in detail, read from the picture itself, since the palette kept with it is too short to show small areas. */
const tints = new Map();
function tintsOf(i) {
  if (i.type === 'color') return [{hex: i.hex, w: 1}]; if (i.type !== 'image') return null;
  if (!tints.has(i.src)) tints.set(i.src, (async () => {
    const url = await urlFor(i.src); if (!url) throw 0;
    const img = new Image(), c = el('canvas'); img.src = url; await img.decode(); c.width = c.height = 56;
    const g = c.getContext('2d', {willReadFrequently: true}); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, 56, 56); return pull(g.getImageData(0, 0, 56, 56).data, 16);
  })().catch(() => { tints.delete(i.src); return null; }));
  return tints.get(i.src);
}
/** Gives a new thing the tags someone asked to have on everything they fit. They asked, so these count as their own, not automatic. */
const alsoAsked = (it, pal) => { const want = asked.fitting(pal), auto = autoOf(it).filter(t => !want.some(w => w.toLowerCase() === t.toLowerCase())); return want.length ? putTags(it, most({tags: cleanTags([...it.tags || [], ...want]), auto}, it.tags?.length)) : it; };
/** `known` tags it with what its colors plainly say. The less certain tags are only offered, in the focus view and the Tag menu. */
async function keepImage(blob, wide = 280, known = true) {
  const d = await digest(blob), f = {id: uid(), blob: d.blob, at: Date.now()};
  await store.put('blobs', f); blobs.set(f.id, f.blob); urls.set(f.id, Promise.resolve(URL.createObjectURL(f.blob)));
  readSoon(); const sure = known ? d.sure.slice(0, MAX) : [], it = putTags({id: uid(), type: 'image', src: f.id, w: wide, h: Math.round(wide / d.r), r: d.r, pal: d.pal, named: true}, {tags: sure, auto: sure});
  return known ? alsoAsked(it, d.fine) : it;
}
/** Images an AI app added arrive as plain files. Pulls their colors, and lightens the heavy ones for next time. */
async function finishImages(b) {
  readSoon();
  for (const it of b.items.filter(i => i.type === 'image' && !i.pal)) try {
    if (!await urlFor(it.src)) continue;
    const old = blobs.get(it.src), {blob, r, pal, fine} = await digest(old);
    if (old.size > 6e5 && old.type !== 'image/gif' && blob.size < old.size * .8) { await store.put('blobs', {id: it.src, blob, at: Date.now()}); blobs.set(it.src, blob); cloud?.replace(it.src, blob).catch(() => {}); }
    const now = b.items.find(i => i.id === it.id); if (!now || now.pal) continue;
    if (Math.abs(r / now.r - 1) > .02 && Math.abs(now.w / now.h / now.r - 1) < .02) { now.h = Math.round(now.w / r); eachSetup(b, l => l.map(c => refit(c, now))); } // turned by its camera data
    now.r = r; now.pal = pal; now.auto ||= []; alsoAsked(now, fine); fold(b, [now]); nameColors(b); if (b === board) render();
    persist(b); cloud?.push();
  } catch { /* An image that can't be read stays as it is. */ }
}

/** A picture's file, for see.js to look at. A drawing is painted first, because its reader can't open those. */
async function pictureOf(src) { if (!await urlFor(src)) return null; const b = blobs.get(src); return b.type.startsWith('image/svg') ? (await digest(b)).blob : b; }
/** Reads new pictures on the open board while nobody waits, for people who downloaded what that takes. Searching for a word is quick then. */
let readT = 0;
function readSoon() {
  clearTimeout(readT); readT = setTimeout(async () => {
    try { if (await see.here()) await see.look(board.items.filter(i => i.type === 'image').map(i => ({id: i.src, blob: () => pictureOf(i.src)})), {few: true}); } catch { /* It is tried again when someone searches. */ }
  }, 4000);
}

/* ---------- Tags ---------- */
/** The shape shared with Claude's connector: up to KEEP short tags in Title Case, no brackets. */
function cleanTags(list) {
  const out = []; if (!Array.isArray(list)) return out;
  for (const t of list) {
    const s = typeof t === 'string' ? t.replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24).trim().replace(/(^|[\s-])\p{Ll}/gu, c => c.toUpperCase()) : '';
    if (s && !out.some(o => o.toLowerCase() === s.toLowerCase())) out.push(s);
  }
  return out.slice(0, KEEP);
}
const setTags = (it, tags) => { const t = cleanTags(tags); if (t.length) it.tags = t; else delete it.tags; return it; };
/** The same, keeping track of which ones the page added itself. */
const putTags = (it, {tags, auto}) => { setTags(it, tags); if (it.auto || it.type === 'image' || it.type === 'color') it.auto = auto.filter(t => it.tags?.includes(t)); return it; };
/** Changes the tags someone sees on a thing. */
const tagged = (it, seen) => putTags(it, most(byHand(it, cleanTags(seen)), it.tags?.length));
const label = it => { const t = shownTags(it); return t.length ? `[${t.join(', ')}]` : ''; };

/* ---------- Drawing the board ---------- */
function fill(body, it) {
  if (it.type === 'image') {
    let img = body.querySelector('img'); if (!img) { img = el('img'); img.alt = ''; img.draggable = false; body.append(img); }
    if (img.dataset.src !== it.src) { img.dataset.src = it.src; if (it.pal?.[0]) body.style.background = it.pal[0].hex; urlFor(it.src).then(u => { if (u && img.dataset.src === it.src) img.src = u; }); }
    return;
  }
  if (it.type === 'pin') {
    let f = body.querySelector('iframe');
    if (!f) { f = el('iframe'); f.src = `pin.html?id=${it.pin}`; f.title = 'Pin from Pinterest'; f.tabIndex = -1; f.setAttribute('scrolling', 'no'); f.setAttribute('sandbox', 'allow-scripts allow-popups allow-popups-to-escape-sandbox'); body.append(f); }
    f.style.transform = `scale(${it.w / 600})`; f.style.height = it.h / it.w * 600 + 'px'; return;
  }
  if (it.type === 'figma') {
    let f = body.querySelector('iframe');
    if (!f) { f = el('iframe'); f.loading = 'lazy'; f.title = 'Frame from Figma'; f.tabIndex = -1; f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-storage-access-by-user-activation'); f.src = embedOf(it); body.append(f); }
    const r = (it.w / it.h).toFixed(2); if (act?.k !== 'size' && f.dataset.r !== r) { if (f.dataset.r) f.src = embedOf(it); f.dataset.r = r; } // Figma only fits a frame to its box while loading
    f.style.transform = `scale(${it.w / 800})`; f.style.height = it.h / it.w * 800 + 'px'; return;
  }
  if (it.type === 'type') Object.assign(body.style, {color: readable(it.hex), fontFamily: `"${it.font}", Geist, sans-serif`, fontSize: it.size + 'px'});
  else Object.assign(body.style, {background: it.hex, color: inkOf(it)});
  if (it.type === 'note') body.style.fontSize = pxOf(it) + 'px';
  if (it.type === 'color') body.replaceChildren(el('span', 'hex', it.hex)); else body.textContent = it.text;
}
/** Loose text sits on the canvas itself, so black text turns light in dark mode, and the other way round. */
function readable(hex) {
  if (chosen.theme === 'custom') return contrast(hex, chosen.custom.vars['--ground']) < 3 ? 'var(--ink)' : hex;
  const {L, C} = lch(hex); return C < .06 && (dark() ? L < .5 : L > .85) ? 'var(--ink)' : hex;
}
const looks = it => `is-${it.type}${it.flip ? ' flip' : ''}${it.gray ? ' gray' : ''}`;
function make(it) {
  const e = el('div'), body = el('div', 'body'), grip = el('div', 'grip');
  e.tabIndex = 0; e.setAttribute('role', 'button'); e.dataset.id = it.id; grip.dataset.grip = 1; e.append(body, el('div', 'tags'), grip); els.set(it.id, e); return e;
}
function render() {
  const here = new Set(board.items.map(i => i.id)), lit = org.shown();
  if (lit) for (const id of sel) if (!lit.has(id)) sel.delete(id); // never act on something hidden by the filter
  for (const [id, e] of els) if (!here.has(id)) { e.remove(); els.delete(id); }
  if (focus?.place) focus.it = byId(focus.it.id) || focus.it; let z = 0; const tight = crowded(board.items);
  for (const it of board.items) {
    const e = els.get(it.id) || world.appendChild(make(it)), land = e.classList.contains('land'), on = focus?.it.id === it.id, writing = on && focus.place;
    e.className = `item ${looks(it)}${sel.has(it.id) ? ' sel' : ''}${land ? ' land' : ''}${it.head ? ' head' : ''}${it.about ? ' noted' : ''}${tight.has(it.id) ? ' tight' : ''}${lit && !lit.has(it.id) ? ' dim' : ''}${on ? focus.place ? ' writing' : ' away' : ''}`;
    e.style.transform = `translate(${it.x}px,${it.y}px)`; e.style.width = it.w + 'px'; e.style.height = it.h + 'px'; e.style.setProperty('--h', it.h + 'px');
    e.children[1].textContent = label(it); e.tabIndex = lit && !lit.has(it.id) ? -1 : 0;
    e.setAttribute('aria-label', it.head ? `Group ${it.group}` : [it.title || (it.type === 'note' || it.type === 'type' ? it.text.slice(0, 80) || 'Empty note' : it.type === 'color' ? it.hex : it.type === 'pin' ? 'Pin from Pinterest' : it.type === 'figma' ? 'Frame from Figma' : 'Image'), shownTags(it).join(', ')].filter(Boolean).join('. ') + (it.about ? `. Note: ${it.about}` : ''));
    e.setAttribute('role', writing ? 'group' : 'button'); if (writing) sizeField(); else fill(e.firstChild, it);
    e.style.zIndex = z++; // not page order, since moving a pin in the page would load it again
  }
  if (peeked && !byId(peeked)?.about) peek();
  drawGrounds(lit); if (!act?.moved) { org.draw(); conf.draw(); }
  $('empty').hidden = !!board.items.length;
  if (!sel.size && ['tag', 'group'].includes(opened())) drawer(''); if (focus?.place) perch();
  $('picked').hidden = !sel.size || !!focus?.place; $('tag').hidden = $('group').hidden = !board.items.some(i => sel.has(i.id) && !i.head); $('remove').textContent = `Delete ${sel.size}`; $('remove').setAttribute('aria-label', `Delete ${sel.size} selected`);
}
/** Shows the note on whatever the mouse rests on, beside it, or lets go of it. Opening the thing shows its note too, so touch and keys don't need this. */
let peeked = null, peekT = 0;
function peek(id, now) {
  clearTimeout(peekT); if (id && !now) { peekT = setTimeout(() => peek(id, true), 250); return; }
  const it = id && !focus && !act && byId(id), card = $('peek'); peeked = it?.about ? id : null; card.hidden = !peeked; if (!peeked) return;
  card.textContent = it.about; const r = els.get(id).getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight, right = r.right + GAP + w <= innerWidth - GAP, left = r.left - GAP - w >= GAP;
  const x = it.head || !right && !left ? r.left : right ? r.right + GAP : r.left - GAP - w, y = it.head ? r.bottom + GAP : r.top;
  card.style.left = clamp(x, GAP, innerWidth - w - GAP) + 'px'; card.style.top = clamp(y, 62, Math.max(62, innerHeight - h - 76)) + 'px';
}
/** The quiet area behind each group. While things are dragged it stays put, and shows where they would land. */
function drawGrounds(lit) {
  const at = act?.areas || areas(board.items), shown = lit && new Set(board.items.filter(i => lit.has(i.id)).map(i => i.group));
  for (const [g, e] of grounds) if (!at.has(g)) { e.remove(); grounds.delete(g); }
  for (const [g, a] of at) {
    let e = grounds.get(g); if (!e) { e = el('div', 'ground'); grounds.set(g, e); world.prepend(e); }
    e.className = `ground${act?.over === g ? ' over' : ''}${shown && !shown.has(g) ? ' dim' : ''}`;
    e.style.transform = `translate(${a.x}px,${a.y}px)`; e.style.width = a.X - a.x + 'px'; e.style.height = a.Y - a.y + 'px';
  }
}
/** The group whose area a point is in. The smallest wins where two overlap. */
function groupAt(x, y, at, not) { return [...at].filter(([g, a]) => g !== not && within(a, x, y)).sort(([, a], [, b]) => (a.X - a.x) * (a.Y - a.y) - (b.X - b.x) * (b.Y - b.y))[0]?.[0]; }
/** After a drag: things dropped on a group join it, and things dragged clear of their own leave it. */
function regroup(a) {
  const was = groupsOn(board.items), into = new Set(), out = new Set(); let n = 0;
  for (const i of board.items) {
    if (!a.from.has(i.id) || i.head || a.whole.has(i.group)) continue;
    const x = i.x + i.w / 2, y = i.y + i.h / 2, own = i.group && a.areas.get(i.group); if (own && within(own, x, y)) continue;
    const g = groupAt(x, y, a.areas, i.group); if (!g && (!own || touch(own, {x: i.x, y: i.y, X: i.x + i.w, Y: i.y + i.h}))) continue;
    if (g) { i.group = g; into.add(g); } else { out.add(i.group); delete i.group; } n++;
  }
  if (!n) return; board.items = prune(board.items, was);
  const names = l => [...l].map(g => `“${g}”`).join(', '), it = n === 1 ? 'It’s' : 'They’re';
  if (into.size || !a.copy) toast(into.size ? `${it} in ${names(into)} now.` : `Taken out of ${names(out)}.`, {label: 'Undo', run: undo});
}
let viewT = 0;
function drawView() {
  peek();
  const {x, y, z} = view; const step = 60 * (8 / 60) ** (chosen.step / 100); let s = step * z; while (s < step * .64) s *= 2;
  world.style.transform = `translate(${x}px,${y}px) scale(${z})`; world.style.setProperty('--k', 1 / clamp(z, .85, 3)); world.style.setProperty('--m', 1 / clamp(z, .35, 3));
  canvas.style.backgroundSize = `${s}px ${s}px`; canvas.style.backgroundPosition = `${x}px ${y}px`;
  clearTimeout(viewT); const b = board; viewT = setTimeout(() => { b.view = {...view}; if (boards.includes(b)) persist(b); }, 500); if (focus?.place) perch();
}
const toWorld = (cx, cy) => ({x: (cx - view.x) / view.z, y: (cy - view.y) / view.z});
function zoomAt(k, px = innerWidth / 2, py = innerHeight / 2) { const z = clamp(view.z * k, .08, 6), f = z / view.z; view = {x: px - (px - view.x) * f, y: py - (py - view.y) * f, z}; drawView(); }
const box = a => ({x: Math.min(...a.map(i => i.x)), y: Math.min(...a.map(i => i.y)) - LABEL, X: Math.max(...a.map(i => i.x + i.w)), Y: Math.max(...a.map(i => i.y + i.h))});
/** Shows everything, or just some items. With `least`, stays at least that close and lets the edges run off the screen. */
function fit(least = 0, some = board.items) {
  if (!board.items.length) { view = {x: innerWidth / 2, y: innerHeight / 2, z: 1}; return drawView(); }
  const b = box(some), {l: left, r: right} = org.inset, wide = innerWidth - left - right, top = $('changed').hidden ? 66 : 106, h = innerHeight - top - 86, z = clamp(Math.min((wide - 40) / (b.X - b.x), h / (b.Y - b.y)), Math.max(.08, least), 1);
  view = {x: left + wide / 2 - (b.x + b.X) / 2 * z, y: top + h / 2 - (b.y + b.Y) / 2 * z, z}; drawView();
}

/* ---------- Adding ---------- */
/** The free place nearest to (cx, cy) for a w by h item, leaving room for tag lines. */
function spot(w, h, cx, cy, taken) {
  const hits = (x, y) => taken.some(i => x < i.x + i.w + GAP && x + w + GAP > i.x && y - LABEL < i.y + i.h + GAP && y + h + GAP > i.y - LABEL);
  for (let r = 0; r < 6000; r += 24) { const n = Math.max(1, Math.round(r / 9)); for (let k = 0; k < n; k++) { const a = k / n * 6.2832, x = Math.round(cx + Math.cos(a) * r - w / 2), y = Math.round(cy + Math.sin(a) * r - h / 2); if (!hits(x, y)) return {x, y}; } }
  return {x: cx, y: cy};
}
function add(list, at) {
  if (!list.length) return [];
  org.clear(); at ||= middle(); remember();
  for (const it of list) { Object.assign(it, spot(it.w, it.h, at.x, at.y, board.items)); board.items.push(it); }
  takeIn(board); changed(); for (const it of list) els.get(it.id).classList.add('land');
  return list;
}
const middle = () => toWorld((innerWidth + org.inset.l - org.inset.r) / 2, innerHeight / 2);
const countOf = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
function reveal(items) { // only move the view when something landed out of sight
  const b = box(items), a = {x: b.x * view.z + view.x, y: b.y * view.z + view.y, X: b.X * view.z + view.x, Y: b.Y * view.z + view.y};
  if (a.x < 0 || a.y < 56 || a.X > innerWidth || a.Y > innerHeight - 76) fit();
}
async function addFiles(files, at) {
  const pics = files.filter(f => f.type.startsWith('image/')), made = []; let bad = files.length - pics.length;
  for (const f of pics) try { const it = await keepImage(f); it.title = f.name.replace(/\.\w+$/, '').slice(0, 200); made.push(it); } catch { bad++; }
  if (made.length) reveal(add(made, at));
  if (bad) toast(`${countOf(bad, 'file')} couldn’t be opened as an image.`);
}
/** A swatch's tags follow its color: what the old one said comes off, what the new one says goes on, and the person's own stay. */
const swatch = (it, hex) => {
  const fits = () => asked.fitting([{hex: it.hex, w: 1}]), old = it.hex ? [...autoOf(it), ...fits()] : [], own = (it.tags || []).filter(t => !old.includes(t));
  it.hex = hex; it.named = true; const mine = [...fits(), ...own], auto = looksOf(it).sure.filter(t => !mine.some(m => m.toLowerCase() === t.toLowerCase())); return putTags(it, most({tags: cleanTags([...auto, ...mine]), auto}, own.length));
};
/** Swatches and pictures from an AI app, or from before colors were named, get the names of their colors once. `named` marks them, so a name taken off after that stays off. */
function nameColors(b) {
  const list = b.items.filter(i => !i.named && (i.type === 'color' || i.type === 'image' && i.pal)); if (!list.length) return;
  for (const i of list) {
    const auto = autoOf(i), had = i.tags || [], names = i.type === 'color' ? [family(i.hex)] : looksOf(i).sure.filter(t => HUES.includes(t)), fresh = names.filter(t => !had.some(x => x.toLowerCase() === t.toLowerCase()));
    i.named = true; putTags(i, most({tags: [...had, ...fresh], auto: [...auto, ...fresh]}, had.length));
  }
  fold(b, list); persist(b); cloud?.push();
}
/** How new notes look: {hex, ink, px}, where no `ink` means black or white, whichever reads better, and no `px` the usual text size. Kept in this browser. */
const PLAIN = {hex: '#ffe27a'}, SIZES = [5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64, 80, 96], pxOf = i => i.px || 16, isPx = v => SIZES.includes(v) && v !== 16, isHex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const noteLook = {
  get now() { try { const c = JSON.parse(localStorage.getItem('mudbard-note')); return isHex(c?.hex) ? {hex: c.hex, ...isHex(c.ink) && {ink: c.ink}, ...isPx(c.px) && {px: c.px}} : PLAIN; } catch { return PLAIN; } },
  set now(c) { try { sameLook(c, PLAIN) ? localStorage.removeItem('mudbard-note') : localStorage.setItem('mudbard-note', JSON.stringify({hex: c.hex, ink: c.ink, px: c.px})); } catch {} },
};
const sameLook = (a, b) => a.hex === b.hex && (a.ink || '') === (b.ink || '') && pxOf(a) === pxOf(b);
const noteItem = text => ({id: uid(), type: 'note', w: 240, h: 120, text, ...noteLook.now});
/** Pinterest's terms bar copying pins, so a pin stays a link and is shown through Pinterest's own embed. */
async function addPin(link, at) {
  let u; try { u = new URL(/^https?:/i.test(link) ? link : 'https://' + link); } catch { u = null; }
  let id = u && /(^|\.)pinterest(\.[a-z]{2,3}){1,2}$/.test(u.hostname) && u.pathname.match(/^\/pin\/(?:.*--)?(\d{5,25})(?:\/|$)/)?.[1];
  if (u?.hostname === 'pin.it') { // only a server can see where a short link leads
    if (!db) { toast('Short links need you signed in. The full pinterest.com address works without.', {label: 'Sign in', run: () => openDialog()}); return false; }
    try { id = await (await import('./online/find.js')).pinOf(db, u.href); } catch (e) { toast(e instanceof TypeError ? 'That short link couldn’t be opened. Try the pin’s full address.' : e.message); return false; }
  }
  if (!id) { toast('That isn’t a link to a pin. It should look like pinterest.com/pin/123456.'); return false; }
  reveal(add([{id: uid(), type: 'pin', pin: id, from: `https://www.pinterest.com/pin/${id}/`, w: 276, h: 440}], at)); return true;
}
/** A pin's frame says how tall it came out, once, so the item takes its shape. That isn't an undo step. */
addEventListener('message', e => {
  const f = [...document.querySelectorAll('.is-pin iframe')].find(f => f.contentWindow === e.source), h = f && e.data?.h, it = f && byId(f.closest('.item')?.dataset.id);
  if (!it || it.type !== 'pin' || e.data.pin !== it.pin || !(h > 60 && h < 6000)) return;
  const r = 600 / h; if (it.r && Math.abs(it.r / r - 1) < .01) return;
  it.r = r; it.h = Math.round(it.w / r); fold(board, [it]); eachSetup(board, l => l.map(c => refit(c, it))); save(); render();
});
/** A Figma link stays a link too, and is shown through Figma's own embed, so it follows the file as it changes. */
function addFigma(link, at) {
  const f = figmaOf(link.trim());
  if (!f) { toast('That isn’t a link to a Figma file. In Figma, right-click a frame and choose Copy link to selection.'); return false; }
  const it = {id: uid(), type: 'figma', kind: f.kind, key: f.key, w: 360, h: 270}; if (f.node) it.node = f.node; if (f.title) it.title = f.title;
  it.from = pageOf(it); reveal(add([it], at));
  if (!f.node && f.kind === 'design') toast('That link shows the whole page. For one frame, right-click it in Figma and choose Copy link to selection.');
  return true;
}
const isFrame = t => /^(<iframe\s[^>]*>(\s*<\/iframe>)?|\S+)$/i.test(t) && figmaOf(t); // other figma.com pages, such as Community, give their preview picture
const PINTEREST = /^(https?:\/\/)?([\w-]+\.)?(pinterest(\.[a-z]{2,3}){1,2}|pin\.it)\/\S+$/i;
/** Adds the picture behind a link to an image, or to a page with one. Pins and Figma frames work too. */
async function addLink(link, at) {
  let t = link.trim(); if (isFrame(t)) return addFigma(t, at); if (PINTEREST.test(t)) return addPin(t, at);
  if (!/^https?:/i.test(t)) t = 'https://' + t;
  if (/\s/.test(t) || !URL.canParse(t) || !new URL(t).hostname.includes('.')) { toast('That isn’t a link. It should look like example.com/picture.jpg.'); return false; }
  if (/^https?:\/\/([\w-]+\.)?pinimg\.com\//i.test(t)) { toast('Pinterest doesn’t let other sites copy its pictures. Right-click the picture there, choose Copy image, and paste that here.'); return false; }
  try {
    const got = db ? await (await import('./online/find.js')).grab(db, t) : {blob: await (await fetch(t)).blob(), page: t}, it = await keepImage(got.blob);
    it.from = got.page || t; reveal(add([it], at)); return true;
  } catch { toast(db ? 'No image could be read from that link. Save the picture and drop it here.' : 'That site won’t share its picture with this page. Save it and drop the file here.'); return false; }
}
async function addText(text, at) {
  const t = text.trim(); if (!t) return;
  if (isSvg(t)) return void addFiles([new File([t], '', {type: 'image/svg+xml'})], at);
  if (isFrame(t)) return void addFigma(t, at);
  if (PINTEREST.test(t) || /^https?:\/\/\S+$/i.test(t)) return void addLink(t, at);
  if (/^#?[0-9a-f]{6}$/i.test(t)) return void reveal(add([swatch({id: uid(), type: 'color', w: 160, h: 160}, '#' + t.replace('#', '').toLowerCase())], at));
  reveal(add([noteItem(t.slice(0, 5000))], at));
}
function remove() {
  if (!sel.size) return; const was = groupsOn(board.items); remember();
  // A heading deleted on its own only breaks up its group.
  const gone = board.items.filter(i => sel.has(i.id)), n = gone.filter(i => !i.head).length, broken = gone.filter(i => i.head && board.items.some(o => o.group === i.group && !sel.has(o.id))).map(i => i.group);
  board.items = prune(board.items.filter(i => !sel.has(i.id)), was); for (const i of board.items) if (broken.includes(i.group)) delete i.group; sel.clear(); changed(); canvas.focus({preventScroll: true});
  toast(n ? `${countOf(n, 'item')} deleted.` : 'Group removed.', {label: 'Undo', run: undo});
}

/* ---------- Pointer ---------- */
const fingers = new Map(); let act = null, tool = 'select', space = false;
function setTool(t) { tool = t; canvas.classList.toggle('lasso', t === 'lasso'); for (const id of ['select', 'lasso']) $(id).setAttribute('aria-pressed', id === t); addMenu(false); }
function stopAct(undoIt) {
  if (act?.moved && undoIt && act.before) { if (act.copy) { sel.clear(); for (const id of act.held.keys()) sel.add(id); } board.items = JSON.parse(act.before); render(); }
  const had = act?.areas; act = null; guide(); if (had && undoIt) render(); $('loop').toggleAttribute('hidden', true); canvas.classList.remove('pan', 'copying');
}
const span = () => { const [a, b] = [...fingers.values()]; return {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1}; };
canvas.addEventListener('pointerdown', e => {
  if (e.button > 1 || focus?.place && e.target === focus.field && !e.button) return;
  const put = !!focus?.place && !e.button && !space && !focus.hero.contains(e.target) && (tool === 'lasso' || !!e.target.closest('.item')); if (put) closeFocus(true);
  peek(); addMenu(false); fingers.set(e.pointerId, {x: e.clientX, y: e.clientY}); canvas.setPointerCapture(e.pointerId);
  if (fingers.size === 2) { stopAct(true); act = {k: 'pinch', ...span()}; return; }
  if (fingers.size > 2) return;
  const at = {sx: e.clientX, sy: e.clientY, moved: false}, id = e.target.closest?.('.item')?.dataset.id, it = id && byId(id);
  if (e.button === 1 || space) { e.preventDefault(); act = {...at, k: 'pan', vx: view.x, vy: view.y}; canvas.classList.add('pan'); }
  else if (tool === 'lasso') act = {...at, k: 'lasso', pts: [[e.clientX, e.clientY]], keep: e.shiftKey};
  else if (it) act = {...at, k: e.target.dataset.grip ? 'size' : 'move', id, w: it.w, h: it.h, size: it.size, shift: e.shiftKey, put, before: snap()};
  else act = {...at, k: 'pan', vx: view.x, vy: view.y, empty: !e.shiftKey};
});
canvas.addEventListener('pointermove', e => {
  if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (!act) return;
  if (act.k === 'pinch') { if (fingers.size < 2) return; const s = span(); view.x += s.x - act.x; view.y += s.y - act.y; zoomAt(s.d / act.d, s.x, s.y); Object.assign(act, s); return; }
  const dx = e.clientX - act.sx, dy = e.clientY - act.sy;
  if (!act.moved) {
    if (Math.hypot(dx, dy) < (e.pointerType === 'touch' ? 8 : 4)) return;
    act.moved = true;
    if (act.k === 'pan') canvas.classList.add('pan');
    if (act.k === 'move' || act.k === 'size') {
      if (focus?.edited) step(() => {}); // what was typed before a drag is its own undo step
      if (!sel.has(act.id) || act.k === 'size') { if (!act.shift) sel.clear(); sel.add(act.id); }
      if (act.k === 'move') hold();
      act.order = new Map(board.items.map((i, n) => [i.id, n])); const on = i => sel.has(i.id); board.items = [...board.items.filter(i => !on(i)), ...board.items.filter(on)]; // what you hold is on top
      act.from = act.held = new Map(board.items.filter(on).map(i => [i.id, {x: i.x, y: i.y}])); render();
    }
  }
  if (act.k === 'pan') { view.x = act.vx + dx; view.y = act.vy + dy; drawView(); }
  else if (act.k === 'move') carry(e);
  else if (act.k === 'size') {
    const i = byId(act.id); if (!i) return; const free = !['image', 'type', 'pin'].includes(i.type), [w, h] = snapSize(e, i, act.w + dx / view.z, act.h + dy / view.z, free);
    if (!free) { const f = clamp(Math.max(w / act.w, h / act.h), 40 / Math.min(act.w, act.h), 2e4 / Math.max(act.w, act.h)); i.w = Math.round(act.w * f); i.h = Math.round(act.h * f); if (act.size) i.size = clamp(act.size * f, 4, 2000); }
    else { i.w = clamp(Math.round(w), 60, 2e4); i.h = clamp(Math.round(h), 40, 2e4); delete i.base; }
    if (act.near) guide(guides(holding([i], new Set()), act.near, true)); render();
  } else if (act.k === 'lasso') { act.pts.push([e.clientX, e.clientY]); $('loop').toggleAttribute('hidden', false); $('loop').firstElementChild.setAttribute('d', 'M' + act.pts.map(p => p.join(' ')).join('L') + 'Z'); }
});
/** Moves what is held to where the pointer is. */
function carry(e) {
  act.last = {clientX: e.clientX, clientY: e.clientY}; copying(e.altKey); const dx = e.clientX - act.sx, dy = e.clientY - act.sy;
  for (const [id, p] of act.from) { const i = byId(id); if (i) { i.x = Math.round(p.x + dx / view.z); i.y = Math.round(p.y + dy / view.z); } }
  snapMove(e);
  const all = areas(board.items), i = byId(act.id); if (!i) return render(); const x = i.x + i.w / 2, y = i.y + i.h / 2, own = i.group && act.areas.get(i.group);
  for (const g of act.whole) if (all.has(g)) act.areas.set(g, all.get(g));
  act.over = act.whole.has(i.group) || (own && within(own, x, y)) ? null : groupAt(x, y, act.areas, i.group); render();
}
/** With Alt (Option) held, a drag moves copies and what they were made from stays put. It can be pressed or let go at any point of the drag.
    A group held by its heading is copied as a new group; other copies start out in the group of what they came from. */
function copying(on) {
  if (on === !!act.copy) return; act.copy = on; canvas.classList.toggle('copying', on); act.areas = new Map(act.start);
  if (!act.made) {
    const taken = [...board.items.map(i => i.group), ...(board.configs || []).flatMap(c => c.places.map(p => p[5]))].filter(Boolean), names = new Map();
    for (const g of act.heads) { const n = nextName(g, taken); names.set(g, n); taken.push(n); }
    act.made = new Map(board.items.filter(i => act.held.has(i.id) && (!i.head || names.has(i.group))).map(i => { const c = {...structuredClone(i), id: uid()}, g = names.get(i.group); return [i.id, g ? regrouped(c, g) : c]; }));
    act.mine = {id: act.id, whole: act.whole, names: new Set(names.values())};
  }
  const {made, held, order, mine} = act, copies = [...made.values()], ids = new Set(copies.map(i => i.id)), rest = board.items.filter(i => !ids.has(i.id));
  if (on) {
    for (const i of rest) if (held.has(i.id)) Object.assign(i, held.get(i.id));
    board.items = [...rest.sort((a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity) || 0), ...copies];
    act.from = new Map([...made].map(([id, c]) => [c.id, held.get(id)])); act.id = made.get(mine.id).id; act.whole = mine.names;
    const lit = org.shown(); if (lit && copies.some(i => !lit.has(i.id))) org.clear(); // a copied group isn't in the group someone filtered by
  } else { board.items = [...rest.filter(i => !held.has(i.id)), ...rest.filter(i => held.has(i.id))]; act.from = held; act.id = mine.id; act.whole = mine.whole; }
  sel.clear(); for (const id of act.from.keys()) sel.add(id);
}
for (const k of ['keydown', 'keyup']) addEventListener(k, e => { if (e.key !== 'Alt' || act?.k !== 'move' || !act.from) return; e.preventDefault(); if (!e.repeat) carry({...act.last, altKey: k === 'keydown', metaKey: e.metaKey, ctrlKey: e.ctrlKey}); });
/* Snapping. Hold Cmd or Ctrl to place things freely, or turn it off in Settings. */
let snaps = kept('mudbard-snap', 'on') !== 'off';
const loose = e => !snaps || e.metaKey || e.ctrlKey;
/** Everything on screen that isn't moving. */
function still(moving) {
  const lit = org.shown(), x = -view.x / view.z, y = -view.y / view.z, X = x + innerWidth / view.z, Y = y + innerHeight / view.z;
  return board.items.filter(i => !moving.has(i.id) && (!lit || lit.has(i.id)) && i.x < X && i.x + i.w > x && i.y < Y && i.y + i.h > y);
}
function snapMove(e) {
  if (loose(e)) return guide();
  const held = board.items.filter(i => act.from.has(i.id)); if (!held.length) return;
  const m = holding(held, act.whole), near = targets(still(act.from), m, act.whole.size > 0, new Set(held.map(i => i.group).filter(Boolean))), d = nudge(m, near, view.z);
  for (const i of held) { i.x = Math.round(i.x + d.x); i.y = Math.round(i.y + d.y); }
  guide(guides(holding(held, act.whole), near));
}
/** The size a drag asks for, nudged. Things that keep their shape follow whichever edge is closer to a match. */
function snapSize(e, i, w, h, free) {
  act.near = null; if (loose(e)) { guide(); return [w, h]; }
  if (!free) { const f = Math.max(w / act.w, h / act.h); w = act.w * f; h = act.h * f; }
  const m = holding([{...i, w, h}], new Set()), near = act.near = targets(still(new Map([[i.id]])), m, false, new Set(i.group ? [i.group] : [])), d = stretch(m, near, view.z);
  if (free) return [w + d.x, h + d.y];
  const f = d.x && (!d.y || Math.abs(d.x) <= Math.abs(d.y)) ? (w + d.x) / w : (h + d.y) / h; return [w * f, h * f];
}
/** Draws the lines and gaps something snapped to, or clears them. */
function guide(g) {
  const s = $('guides'), on = !!g && g.lines.length + g.gaps.length > 0; s.toggleAttribute('hidden', !on); if (!on) return;
  const x = v => Math.round(v * view.z + view.x) + .5, y = v => Math.round(v * view.z + view.y) + .5;
  s.children[0].setAttribute('d', g.gaps.map(b => `M${x(b.x)} ${y(b.y)}H${x(b.X)}V${y(b.Y)}H${x(b.x)}Z`).join(''));
  s.children[1].setAttribute('d', g.lines.map(l => `M${x(l[0])} ${y(l[1])}L${x(l[2])} ${y(l[3])}`).join(''));
}
/** Starts a drag. A heading brings its whole group, and so does every last thing in one. */
function hold() {
  act.whole = new Set(); act.areas = areas(board.items); act.start = new Map(act.areas); act.heads = new Set(board.items.filter(i => i.head && sel.has(i.id)).map(i => i.group));
  for (const [g, {head}] of groupsOn(board.items)) {
    const own = board.items.filter(i => i.group === g && !i.head);
    if (head && sel.has(head.id) || own.length && own.every(i => sel.has(i.id))) { act.whole.add(g); own.forEach(i => sel.add(i.id)); if (head) sel.add(head.id); }
  }
}
function inside([x, y], pts) { let on = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [a, b] = pts[i], [c, d] = pts[j]; if (b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a) on = !on; } return on; }
/** A heading stands for its group: opening it selects the group and shows it in the organizer. */
function openItem(it, at) {
  if (!it.head) return openFocus(it, at);
  sel.clear(); for (const i of board.items) if (i.group === it.group) sel.add(i.id); if (!zen) org.manage(it.group); render();
}
function up(e) {
  if (!fingers.delete(e.pointerId)) return;
  const a = act; if (!a) return;
  if (a.k === 'pinch') { if (!fingers.size) act = null; return; }
  if (e.type === 'pointercancel') return stopAct(true);
  stopAct();
  if (a.k === 'lasso') {
    if (!a.keep) sel.clear();
    const lit = org.shown(); if (a.moved) for (const i of board.items) { if (lit && !lit.has(i.id)) continue; let n = 0; for (const u of [.15, .5, .85]) for (const v of [.15, .5, .85]) if (inside([(i.x + i.w * u) * view.z + view.x, (i.y + i.h * v) * view.z + view.y], a.pts)) n++; if (n > 3) sel.add(i.id); }
    if (sel.size) setTool('select'); return render();
  }
  if (a.k === 'move' || a.k === 'size') {
    if (a.moved) { remember(a.before); if (a.k === 'move') regroup(a); if (a.copy) takeIn(board); if (focus) { sel.clear(); focus.before = snap(); } return changed(); }
    if (a.shift) { sel.has(a.id) ? sel.delete(a.id) : sel.add(a.id); return render(); }
    sel.clear(); render(); const it = byId(a.id); if (it && (!a.put || it.type === 'note')) openItem(it, {x: e.clientX, y: e.clientY}); // a click that finishes a note doesn't open a picture too
  } else if (!a.moved && a.empty) { if (focus?.place) closeFocus('click'); else if (sel.size) { sel.clear(); render(); } else if (zen && e.pointerType !== 'mouse') tellZen(); }
}
canvas.addEventListener('pointerover', e => { const id = e.pointerType === 'mouse' && !e.buttons && e.target.closest('.item')?.dataset.id; if (!id || !byId(id)?.about) peek(); else if (id !== peeked) peek(id); });
canvas.addEventListener('pointerleave', () => { mouse = null; peek(); });
let mouse = null; canvas.addEventListener('pointermove', e => { mouse = e.pointerType === 'mouse' ? {x: e.clientX, y: e.clientY} : null; }); // where the mouse is on the board, if it is
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', e => {
  e.preventDefault(); const u = e.deltaMode ? 16 : 1;
  if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-clamp(e.deltaY * u, -60, 60) * .01), e.clientX, e.clientY);
  else { view.x -= (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * u; view.y -= e.shiftKey && !e.deltaX ? 0 : e.deltaY * u; drawView(); }
}, {passive: false});
let pinch = 1; // Safari on a trackpad
canvas.addEventListener('gesturestart', e => { e.preventDefault(); pinch = 1; });
canvas.addEventListener('gesturechange', e => { e.preventDefault(); if (fingers.size) return; zoomAt(e.scale / pinch, e.clientX, e.clientY); pinch = e.scale; });
canvas.addEventListener('focusin', e => { // tabbing to something off screen brings it into view
  canvas.scrollTo(0, 0); const it = e.target.matches('.item:focus-visible') && byId(e.target.dataset.id); if (!it) return;
  const x = (it.x + it.w / 2) * view.z + view.x, y = (it.y + it.h / 2) * view.z + view.y;
  if (x < 0 || y < 60 || x > innerWidth || y > innerHeight - 80) { view.x += innerWidth / 2 - x; view.y += innerHeight / 2 - y; drawView(); }
});

/* ---------- Keys, paste, drop ---------- */
const typing = e => e.target.matches?.('input,textarea') || !!document.querySelector('dialog[open]');
addEventListener('keydown', e => {
  if (pageOpen()) { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) openPage(''); return; }
  if ((e.metaKey || e.ctrlKey) && e.shiftKey && !e.altKey && /^[<>,.]$/.test(e.key) && (focus?.place || !focus && !typing(e))) { e.preventDefault(); return textSize(/[<,]/.test(e.key) ? -1 : 1, e.repeat); }
  if (typing(e)) return;
  const k = e.key.toLowerCase(), cmd = e.metaKey || e.ctrlKey, it = e.target.closest?.('.item');
  if (e.key === 'Escape' && !$('nav').classList.contains('open')) { if (near()) unzoom(); else if (focus) closeFocus(); else if (opened()) { const id = opened(); drawer(''); $(id).focus(); } else if (act) stopAct(true); else if (zen) zenMode(false); else if (!sel.size && tool === 'select' && org.clear()) return; else { sel.clear(); setTool('select'); render(); } return; }
  if (k === 'z' && !cmd && !e.altKey) { e.preventDefault(); if (!e.repeat) zenMode(!zen); return; }
  if (focus?.place) { // beside a note, with the caret out of it
    if (cmd && (k === 'z' || k === 'y')) closeFocus(); else if (!cmd || !'=+-0'.includes(k)) { const m = !cmd && !e.altKey && {t: 'tag', s: 'style', g: 'group'}[k]; if (m) { e.preventDefault(); zen ? tellZen() : press(m); } return; }
  }
  if (focus) { if ((e.key === 'Delete' || e.key === 'Backspace') && !cmd) { e.preventDefault(); bin(); } else if (!e.altKey && zoomKey(k, cmd)) e.preventDefault(); else if (!cmd && !e.altKey) { const m = {t: 'tag', n: 'note', s: 'style', g: 'group'}[k]; if (focus.buttons[m]) { e.preventDefault(); if (zen) tellZen(); else { if (near()) unzoom(); press(m); } } } return; }
  if (cmd && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if (cmd && k === 'y') { e.preventDefault(); redo(); }
  else if (cmd && k === 'a') { e.preventDefault(); { const lit = org.shown(); board.items.forEach(i => { if (!lit || lit.has(i.id)) sel.add(i.id); }); } render(); }
  else if (cmd && (k === '=' || k === '+')) { e.preventDefault(); zoomAt(1.25); }
  else if (cmd && k === '-') { e.preventDefault(); zoomAt(.8); }
  else if (cmd && k === '0') { e.preventDefault(); fit(); }
  else if (cmd || e.altKey) return;
  else if (zen && 'aoctg'.includes(k)) { e.preventDefault(); tellZen(); } // these open something zen mode hides
  else if (e.key === 'Delete' || e.key === 'Backspace') { if (it && !sel.size) sel.add(it.dataset.id); remove(); }
  else if (it && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openItem(byId(it.dataset.id)); }
  else if (e.key === ' ' && !e.target.closest('button,a')) { e.preventDefault(); space = true; }
  else if (/^arrow/.test(k) && (sel.size || it)) {
    e.preventDefault(); if (!sel.size) sel.add(it.dataset.id); if (e.repeat) edit = snap(); else remember(); const d = e.shiftKey ? 10 : 1;
    for (const i of board.items) if (sel.has(i.id)) { i.x += k === 'arrowleft' ? -d : k === 'arrowright' ? d : 0; i.y += k === 'arrowup' ? -d : k === 'arrowdown' ? d : 0; } changed();
  } else if (e.repeat && 'vlaocn'.includes(k)) return;
  else if (k === 'n') { e.preventDefault(); if (!act) newNote(mouse && toWorld(mouse.x, mouse.y)); }
  else if (k === 'v' || k === 'l' || k === 'a') {
    e.preventDefault(); bounce($({v: 'select', l: 'lasso', a: 'add'}[k])); if (k === 'a') addMenu(true); else setTool(k === 'v' ? 'select' : 'lasso');
  }
  else if (k === 'f' && !e.repeat) { e.preventDefault(); fullScreen(!isFull()); }
  else if (k === 'o') { e.preventDefault(); $('organize').click(); }
  else if (k === 'c') { e.preventDefault(); $('config').click(); }
  else if ((k === 't' || k === 'g') && !$('picked').hidden) { e.preventDefault(); const id = k === 't' ? 'tag' : 'group'; if (!$(id).hidden) $(id).click(); }
});
addEventListener('keyup', e => { if (e.key === ' ') space = false; }); addEventListener('blur', () => { space = false; });
addEventListener('paste', e => {
  const files = [...e.clipboardData.files], text = e.clipboardData.getData('text/plain');
  if (focus || pageOpen() || (typing(e) && !(files.length && e.target.id === 'linkUrl'))) return;
  if (files.length) addMenu(false);
  if (files.length) addFiles(files);
  else if (isLayers(e.clipboardData.getData('text/html'))) toast('Only Figma can read a plain copy. Right-click the frame there and choose Copy link to selection, or Copy as PNG, then paste that.', text.trim() ? {label: 'Paste the text', run: () => addText(text)} : null);
  else if (text) addText(text);
});
addEventListener('dragover', e => { e.preventDefault(); if ((!focus || focus.place) && !pageOpen()) canvas.classList.add('drop'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) canvas.classList.remove('drop'); });
addEventListener('drop', e => {
  e.preventDefault(); canvas.classList.remove('drop'); if (focus?.place) closeFocus(true); if (focus || pageOpen()) return;
  const at = toWorld(e.clientX, e.clientY), files = [...e.dataTransfer.files], text = e.dataTransfer.getData('text/uri-list').split('\n')[0] || e.dataTransfer.getData('text/plain');
  if (files.length) addFiles(files, at); else if (text) addText(text, at);
});

/* ---------- Toolbar ---------- */
/** The kinds of link the Add menu takes. The button pressed turns into the field. */
const LINKS = {
  addLink: {name: 'Link to an image', ask: 'Paste an image’s link', add: addLink, get tip() { return db ? 'A link to a page works too, and brings in its main picture.' : 'Many sites only share their pictures here once you’re signed in.'; }},
  addFigma: {name: 'Link to a Figma frame', ask: 'Paste a frame’s link', add: addFigma, tip: 'The file has to be open to anyone with the link. For a private one, right-click the frame in Figma, choose Copy as PNG, and paste it on the board.'},
};
const DRAWERS = ['add', 'view', 'config', 'tag', 'group'];
/** Opens one of the toolbar's drawers, or closes them all. */
function drawer(which) {
  if (which !== 'view') pickTheme(null);
  $('linkForm').hidden = $('linkTip').hidden = true; for (const k in LINKS) $(k).hidden = false;
  for (const id of DRAWERS) { $(id + 'Pop').hidden = id !== which; $(id).setAttribute('aria-expanded', id === which); }
  if (which === 'tag' || which === 'group') { org.menu(which, true); $(which + 'Field').focus({preventScroll: true}); }
  else if (which === 'config') { hideToast(); conf.open(); ($('configList').querySelector('[aria-pressed=true]') || $('configName')).focus({preventScroll: true}); }
  else if (which) ($(which + 'Pop').querySelector('button[aria-pressed=true]') || $(which + 'Pop').querySelector('button')).focus({preventScroll: true});
}
const addMenu = open => drawer(open ? 'add' : ''), opened = () => DRAWERS.find(id => !$(id + 'Pop').hidden);
/** A toolbar icon dips and springs back when it's used, by click or by key. */
function bounce(b) {
  const i = b?.querySelector('svg'); if (!i || calm.matches) return;
  for (const a of i.getAnimations()) a.cancel();
  i.animate({scale: [1, .78, 1.16, .95, 1], offset: [0, .22, .55, .8, 1], easing: 'ease-in-out'}, 380);
}
$('dock').addEventListener('click', e => bounce(e.target.closest('.box button')));
$('select').onclick = () => setTool('select'); $('lasso').onclick = () => setTool(tool === 'lasso' ? 'select' : 'lasso');
$('add').onclick = () => addMenu(opened() !== 'add'); $('view').onclick = () => drawer(opened() === 'view' ? '' : 'view');
for (const id of ['config', 'tag', 'group']) $(id).onclick = () => drawer(opened() === id ? '' : id);
$('addImage').onclick = () => { addMenu(false); $('file').click(); };
$('file').onchange = e => { addFiles([...e.target.files]); e.target.value = ''; };
let linkKind = '';
for (const k in LINKS) $(k).onclick = () => {
  for (const o in LINKS) $(o).hidden = o === k; linkKind = k; $(k).after($('linkForm'), $('linkTip'));
  const f = $('linkUrl'); $('linkForm').hidden = $('linkTip').hidden = false; f.value = ''; f.placeholder = LINKS[k].ask; f.setAttribute('aria-label', LINKS[k].name); $('linkTip').textContent = LINKS[k].tip; f.focus();
};
$('linkForm').onsubmit = async e => {
  e.preventDefault(); const v = $('linkUrl').value.trim(), go = $('linkForm').querySelector('button'); if (!v || go.disabled) return;
  go.disabled = true; let done; try { done = await LINKS[linkKind].add(v); } finally { go.disabled = false; }
  if (done && opened() === 'add') { addMenu(false); $('add').focus(); }
};
$('linkUrl').onkeydown = e => { if (e.key === 'Escape') { addMenu(false); $('add').focus(); } };
/** A new note, ready to type in. The key puts it near the mouse, so it lands by what it's about. */
function newNote(at) { addMenu(false); const [n] = add([noteItem('')], at); openFocus(n); focus.fresh = past.length; }
$('addNote').onclick = () => newNote();
$('addColor').onclick = () => { addMenu(false); const a = add([swatch({id: uid(), type: 'color', w: 160, h: 160}, '#2340e8')]); reveal(a); openFocus(a[0]); recolor(true); };
$('remove').onclick = remove;

/* ---------- Tags and groups ---------- */
const org = organizer({
  board: () => board, boards: () => boards, sel, uid, spot, cleanTags, setTags: tagged, undo, center: middle,
  toast: (...a) => toast(...a), close: () => drawer(''), open: b => { hideToast(); show(b); },
  changed: (kept = true) => kept ? changed() : render(),
  change(run) { remember(); run(board); changed(); },
  /** Changes tags on every board as one undo step. `edit` takes a tag list and returns the new one. `was` is what `asked` held, if that changed too.
      Returns how many things changed. */
  retag(edit, was) {
    const before = snap(), same = (a, b) => a.length === b.length && a.every((t, n) => t === b[n]); let n = 0; const others = [];
    for (const b of boards) {
      const hits = b.items.map(i => [i, shownTags(i)]).filter(([, t]) => t.length).map(([i, t]) => [i, t, edit(t)]).filter(([, was, t]) => !same(t, was)); if (!hits.length) continue;
      n += hits.length; if (b === board) hits.forEach(([i, , t]) => tagged(i, t)); else others.push({board: b.id, tags: hits.map(([i, , t]) => [i.id, byHand(i, t)])});
    }
    if (n) remember(before, elsewhere(others), was); return n;
  },
  /** Adds a tag to everything on every board that it's true of, as one undo step, and to new things from then on.
      Things that already have it are left alone. Returns {n, on, full, blind}: how many got it, on how many boards, and how many were full or can't be looked at. */
  async everywhere(tag, by, was, busy) {
    const is = t => t.toLowerCase() === tag.toLowerCase(), lacks = i => !(i.tags || []).some(is) || autoOf(i).some(is); // one the page put there itself becomes theirs
    const test = judge(by), all = boards.flatMap(b => b.items.filter(i => !i.head && lacks(i)).map(i => ({b: b.id, id: i.id, i}))), hits = new Set(); let blind = 0, done = 0;
    for (const {i, id} of all) {
      if (i.type === 'image' || i.type === 'color') { const pal = await tintsOf(i); if (!pal) blind++; else if (test(pal)) hits.add(id); }
      else if (i.type === 'pin' || i.type === 'figma') blind++;
      busy?.(++done, all.length);
    }
    return {...this.give(tag, hits, was), blind};
  },
  /** Adds a tag to the things with these ids, on any board, as one undo step. It counts as the person's own. Returns {n, on, full}. */
  give(tag, hits, was) {
    const is = t => t.toLowerCase() === tag.toLowerCase(), lacks = i => !(i.tags || []).some(is) || autoOf(i).some(is); let n = 0, full = 0;
    // Looking takes a moment, so what is on the boards by now is what counts.
    const before = snap(), others = [], on = new Set();
    for (const b of boards) {
      const add = b.items.filter(i => hits.has(i.id) && lacks(i)), room = add.filter(i => hasTag(i, tag) || shownTags(i).length < MAX), fresh = room.filter(i => !hasTag(i, tag)).length; full += add.length - room.length;
      const own = i => { const {tags, auto} = byHand(i, hasTag(i, tag) ? shownTags(i) : [...shownTags(i), tag]); return most({tags, auto: auto.filter(t => !is(t))}, i.tags?.length); };
      if (!room.length) continue; n += fresh; if (fresh) on.add(b.id);
      if (b === board) for (const i of room) putTags(i, own(i)); else others.push({board: b.id, tags: room.map(i => [i.id, own(i)])});
    }
    remember(before, elsewhere(others), was); if (focus && !focus.edited) focus.before = snap(); changed();
    return {n, on: on.size, full};
  },
  /** Puts a note on a group. It sits on the heading, and in every configuration that has the group. */
  write(group, text, first) {
    if (first) remember(); let head = board.items.find(i => i.head && i.group === group);
    if (!head) { const a = areas(board.items).get(group); if (!a) return; head = {...heading(uid(), group), x: a.x + GAP, y: a.y - 52}; board.items.push(head); }
    write(head, text); if (board.configs) board.configs = board.configs.map(c => annotate(c, group, head.about)); changed();
  },
  show(i) { const it = byId(i.id); if (!it) return; if (!inView(it)) fit(0, [it]); openItem(it); },
  pictureOf, urlFor,
  signedIn: () => !!user, connect: () => openDialog(),
  look: (items, all) => { if (all ? !items.every(inView) : items.length && !items.some(inView)) all ? fit() : fit(0, items); },
});
/** Whether an item's middle can be seen, clear of the bars and the organizer. */
const inView = i => { const x = (i.x + i.w / 2) * view.z + view.x, y = (i.y + i.h / 2) * view.z + view.y, {l, r} = org.inset; return x > l && x < innerWidth - r && y > 56 && y < innerHeight - 76; };

/* ---------- Configurations ---------- */
const current = (b = board) => b.configs?.find(c => c.id === b.config);
/** Gives things the current configuration doesn't know a place in it. Returns whether there were any. */
function takeIn(b) {
  const was = current(b), c = was && adopt(was, b.items); if (!c) return false;
  b.configs = b.configs.map(x => x === was ? c : x); return true;
}
/** With the switch in the menu on (`board.keep`, kept in this browser), what a person rearranges goes into the current configuration
    as part of the same step, so undo takes back both. What arrives from elsewhere doesn't come through here. */
function keepUp() {
  const was = edit, c = board.keep && current(); edit = null; if (!c || !was) return;
  if (alike(JSON.parse(was), board.items) || matches(board.items, c.places, uid)) return;
  board.configs = board.configs.map(x => x === c ? {...c, places: placesOf(board.items)} : x);
}
const byTitle = l => [...l].sort((a, b) => a.name.localeCompare(b.name, undefined, {numeric: true}));
const nameTaken = (name, but) => { const t = (board.configs || []).some(c => c !== but && c.name.toLowerCase() === name.toLowerCase()); if (t) toast(`There’s already a configuration called “${name}”.`); return t; };
const differs = () => { const c = current(), d = !!c && !matches(board.items, c.places, uid); if (!d) delete board.dismissed; return d; };
const shape = () => `${board.config} ${fingerprint(board.items)}`;
/** Puts the board the way a configuration has it. Everything glides to its place. */
let glideT = 0;
function useConfig(c) {
  remember(); board.items = settle(arrange(board.items, c.places, uid), c.places, uid, spot); board.config = c.id; takeIn(board); sel.clear();
  world.classList.add('glide'); clearTimeout(glideT); glideT = setTimeout(() => world.classList.remove('glide'), 400); changed();
  if (board.items.length && !board.items.some(inView)) fit();
}
const back = {label: 'Undo', run: undo};
const conf = configurator({
  list: () => byTitle(board.configs || []), current, changed: differs, close: () => drawer(''),
  /** Kept with the board in this browser. The bar comes back at the next change. */
  dismissed: () => board.dismissed === shape(), dismiss() { board.dismissed = shape(); persist(board); render(); },
  keeps: () => !!board.keep, keep(on) { if (on) board.keep = true; else delete board.keep; persist(board); render(); },
  unsaved: () => { const c = current(); return c ? differs() : board.items.length > 0 && !(board.configs || []).some(c => matches(board.items, c.places, uid)); },
  save(name) {
    if (nameTaken(name)) return false;
    if ((board.configs || []).length >= MOST) { toast(`A board can have ${MOST} configurations. Delete one to add another.`); return false; }
    const first = !board.configs?.length, c = {id: uid(), name, places: placesOf(board.items)}; remember(); board.configs = [...board.configs || [], c]; board.config = c.id; drawer(''); changed();
    toast(first ? `“${name}” saved. You can come back to it any time.` : `“${name}” saved.`, back);
  },
  update(quiet) {
    const c = current(); if (!c) return; remember(); board.configs = board.configs.map(x => x === c ? {...c, places: placesOf(board.items)} : x); changed();
    if (!quiet) toast(`“${c.name}” updated.`, back);
  },
  reset(quiet) { const c = current(); if (!c) return; useConfig(c); if (!quiet) toast(`Back to “${c.name}”.`, back); },
  use(c) { c = board.configs.find(x => x.id === c.id); if (!c) return; useConfig(c); toast(`Switched to “${c.name}”.`); },
  rename(c, name) {
    name = name.trim(); if (!name || name === c.name) return; if (nameTaken(name, c)) return false;
    remember(); board.configs = board.configs.map(x => x.id === c.id ? {...x, name} : x); changed();
  },
  drop(c) {
    remember(); board.configs = board.configs.filter(x => x.id !== c.id); if (board.config === c.id) board.config = null; changed();
    toast(`“${c.name}” deleted. Everything on the board stays where it is.`, back);
  },
});

const dark = () => document.documentElement.dataset.theme === 'dark';
const OS = matchMedia('(prefers-color-scheme:dark)');
/* Full screen. Older Safari has its own names for this, and iPhones can't do it, so there the choice is hidden. */
const root = document.documentElement, isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
async function fullScreen(on) {
  if (on === isFull() || $('full').hidden) return;
  try { await (on ? (root.requestFullscreen || root.webkitRequestFullscreen).call(root) : (document.exitFullscreen || document.webkitExitFullscreen).call(document)); }
  catch { toast('This browser didn’t allow full screen.'); }
}
const showFull = () => { for (const b of $('full').querySelectorAll('button')) b.setAttribute('aria-pressed', (b.value === 'on') === isFull()); };
$('full').hidden = !(document.fullscreenEnabled || document.webkitFullscreenEnabled); showFull();
$('full').onclick = e => { const b = e.target.closest('button'); if (b) fullScreen(b.value === 'on'); };
for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, showFull);
/* Zen mode: only the board. It isn't remembered, so opening the page again always brings the buttons back. */
let zen = false; const touchOnly = matchMedia('(hover:none) and (pointer:coarse)');
/** Says how to leave. A touch screen has no keys, so there it's a button, and tapping an empty spot brings it back. */
function tellZen() {
  if (touchOnly.matches) toast('Zen mode is on. Tap an empty spot to see this again.', {label: 'Turn off', run: () => zenMode(false)});
  else toast('Zen mode is on. Press Z to turn it off.', null, 5000);
}
function zenMode(on) {
  if (on === zen) return; if (on) { stopAct(true); setTool('select'); if ($('nav').classList.contains('open')) $('toggle').click(); if (focus) recolor(false); }
  zen = on; document.body.classList.toggle('zen', on); for (const id of ['nav', 'dock', 'panel', 'changed']) $(id).inert = on;
  for (const b of $('zen').querySelectorAll('button')) b.setAttribute('aria-pressed', (b.value === 'on') === on);
  if (focus) layout(); else canvas.focus({preventScroll: true});
  if (on) tellZen(); else hideToast();
}
$('zen').onclick = e => { const b = e.target.closest('button'); if (b) zenMode(b.value === 'on'); };
/** Theme and background: remembered here, and set before the first paint by theme.js and the script in index.html.
    Without a choice the page follows the device, and the button of the theme it shows is lit. */
const keptTheme = () => { const t = kept('mudbard-theme', ''); let c = null; try { c = JSON.parse(kept('mudbard-custom', 'null')); } catch {} c = /^#[0-9a-f]{6}$/.test(c?.hex) ? {hex: c.hex, ...palette(c.hex)} : null; return {theme: t === 'light' || t === 'dark' || (t === 'custom' && c) ? t : '', custom: c}; };
const chosen = {...keptTheme(), grid: kept('mudbard-grid', 'dots'), step: 50};
{ const s = kept('mudbard-step', ''), n = {fine: 80, coarse: 15}[s] ?? parseFloat(s); if (n >= 0 && n <= 100) chosen.step = n; } // 0 is 60px apart, 100 is 8px
// The View menu and the Settings page both have these.
const sliders = document.querySelectorAll('[data-look=step]');
function drawLook() {
  const at = root.dataset, look = () => root.style.getPropertyValue('--ground') + dark(), was = look();
  paintTheme(chosen.theme, chosen.custom);
  at.grid = chosen.grid; $('steps').hidden = $('stepRow').hidden = chosen.grid === 'none';
  const lit = {theme: chosen.theme || (dark() ? 'dark' : 'light'), grid: chosen.grid};
  for (const k in lit) for (const b of document.querySelectorAll(`[data-look=${k}] button`)) b.setAttribute('aria-pressed', b.value === lit[k]);
  for (const s of sliders) s.value = chosen.step;
  if (!board) return; drawView(); if (was !== look()) render();
}
const saveLook = (k, v) => { try { localStorage.setItem('mudbard-' + k, v); } catch {} }, keepLook = (k, v) => { chosen[k] = v; saveLook(k, v); drawLook(); };
for (const p of document.querySelectorAll('[data-look=grid]')) p.onclick = e => { if (e.target.value) keepLook('grid', e.target.value); };
for (const s of sliders) s.oninput = () => keepLook('step', +s.value);
/** The color the whole page is made from. Several can arrive between two frames while dragging, and only the last is drawn. */
let tinting = 0;
function tint(hex) {
  chosen.theme = 'custom'; chosen.custom = {hex, ...palette(hex)};
  tinting ||= requestAnimationFrame(() => { tinting = 0; if (chosen.theme === 'custom') { saveLook('custom', JSON.stringify(chosen.custom)); keepLook('theme', 'custom'); } });
}
/** Opens the picker under one of the Theme rows, or with nothing folds it. */
let themePicker = null; // {box, settle, row}
function pickTheme(row, back) {
  if (themePicker) {
    const {box, settle, row: was} = themePicker, b = was.querySelector('[value=custom]'); themePicker = null;
    settle(); box.remove(); b.setAttribute('aria-expanded', false); if (back) b.focus({preventScroll: true});
  }
  if (!row) return;
  themePicker = {...picker(chosen.custom.hex, {close: () => pickTheme(null, true), change: tint}), row};
  row.querySelector('[value=custom]').setAttribute('aria-expanded', true);
  (row.closest('.rows>div') || row).after(themePicker.box); themePicker.box.scrollIntoView({block: 'nearest'});
}
for (const row of document.querySelectorAll('[data-look=theme]')) row.onclick = e => {
  const v = e.target.value; if (!v) return;
  const open = themePicker?.row === row; pickTheme(null);
  if (v !== 'custom') return keepLook('theme', v);
  if (chosen.theme !== v) tint(chosen.custom?.hex || (dark() ? '#1d2a44' : '#dbe6f7')); // a color to start from, so the hue slider does something at once
  if (!open) pickTheme(row);
};
$('step').onkeydown = e => { if (e.key === 'Escape') { drawer(''); $('view').focus(); } };
OS.addEventListener('change', () => { drawLook(); if (board) render(); }); drawLook();
addEventListener('storage', e => { if (/^mudbard-(theme|custom)$/.test(e.key)) { pickTheme(null); Object.assign(chosen, keptTheme()); drawLook(); if (board) render(); } }); // picked in another tab

/* The switches in Settings. Turning automatic tags or groups off only hides them, so there is nothing to undo. */
function readSwitches() {
  const was = showing.tags + ' ' + showing.groups; showing.again(); snaps = kept('mudbard-snap', 'on') !== 'off';
  for (const p of document.querySelectorAll('[data-switch]')) for (const b of p.children) b.setAttribute('aria-pressed', b.value === (kept('mudbard-' + p.dataset.switch, 'on') === 'off' ? 'off' : 'on'));
  if (board && was !== showing.tags + ' ' + showing.groups) { if (focus) closeFocus(true); org.reset(); render(); }
}
for (const p of document.querySelectorAll('[data-switch]')) p.onclick = e => { if (!e.target.value) return; try { localStorage.setItem('mudbard-' + p.dataset.switch, e.target.value); } catch {} readSwitches(); };
addEventListener('storage', e => { if (e.key?.startsWith('mudbard-auto') || e.key === 'mudbard-snap') readSwitches(); }); // changed in another tab
readSwitches();
onPage('settings', async () => { $('seeingRow').hidden = !await see.here(); });
$('unsee').onclick = async () => { await see.remove(); $('seeingRow').hidden = true; toast('Removed. Your tags stay as they are.'); $('settingsTitle').focus(); };

/* ---------- Focus view ---------- */
let focus = null; // {it, hero, spots, ask, tray, input, chips, fits, foot, mode, guess}. mode: which button under the item is open, 'tag', 'note', 'style', 'group' or none
const small = () => innerWidth < 720, TRAY = 110;
function layout() {
  if (focus.place) return perch(); grow(); const {it, hero, ask, spots} = focus, W = innerWidth, H = innerHeight, tiny = small(), cx = W / 2, under = zen ? 0 : ask.offsetHeight + (focus.mode ? Math.max(0, TRAY - focus.tray.offsetHeight) : TRAY + GAP); // leaves room for what a button opens, so the item doesn't move
  const k = Math.min((tiny ? W * .56 : Math.min(400, W * .34)) / it.w, Math.max(80, Math.min(400, H * (tiny ? .28 : .4), H - under - (tiny ? 310 : 190))) / it.h, it.type === 'image' ? 3 : 1.6);
  const w = Math.round(it.w * k), h = Math.round(it.h * k), a = Math.max(w / 2, 90), b = h / 2;
  const cy = b + Math.max(tiny ? 158 : 130, 60 + (H - 80 - h - 22 - under - (tiny ? 90 : 0)) / 2);
  focus.rest = {cx, cy, w, h}; frame();
  if (it.type === 'type') hero.querySelector('.body').style.fontSize = it.size * k + 'px';
  if (it.type === 'figma') fill(hero.querySelector('.body'), {...it, w, h});
  ask.style.left = cx + 'px'; ask.style.top = cy + b + 22 + 'px';
  const at = tiny ? [[-W * .23, -b - 62], [W * .23, -b - 104], [-W * .23, b + under + 52], [W * .23, b + under + 94]]
    : [[-20, -b - 84], [-a - 170, -b * .5 - 10], [a + 190, -b * .55 - 20], [-Math.max(a, 150) - 170, b + 26], [Math.max(a, 150) + 190, b + 40]];
  const s = focus.s = tiny ? 84 : clamp(Math.min(W * .1, H * .15), 92, 136), edge = s * 1.25;
  spots.forEach((p, i) => { p.x = clamp(cx + at[i][0], edge, W - edge); p.y = clamp(cy + at[i][1], 80, H - 50); p.e.style.left = p.x + 'px'; p.e.style.top = p.y + 'px'; if (p.on) fan(p); });
  if (focus.picker) placePicker();
}
/* Zooming what is open. It only changes how the picture is seen, never the thing on the board, and starts over each time.
   `focus.lens` has the zoom, where 1 is the size it opens at, and how far its center is from there. Figma's embed zooms by itself. */
const LENS = [.25, 8], zooms = () => !!focus?.zoomer, near = () => zooms() && focus.lens.z > 1.001;
/** How much of each side the picture can be panned clear of: the navbar and the zoom buttons, or a margin in zen mode. */
const clear = () => zen ? 20 : 62;
/** Puts the picture where the zoom has it. It can be moved freely while it covers the middle of the window, so it's never lost. `snug` keeps it filling the window, or inside it. */
function frame(glide, snug) {
  const {hero, rest: {cx, cy, w, h}, lens: l, it} = focus, W = w * l.z, H = h * l.z, m = clear(), on = near();
  const keep = (c, s, all, m) => clamp(c - s / 2, snug ? Math.min(m, all - m - s) : all / 2 - s, snug ? Math.max(m, all - m - s) : all / 2) + s / 2;
  if (on) { l.x = keep(cx + l.x, W, innerWidth, 20) - cx; l.y = keep(cy + l.y, H, innerHeight, m) - cy; }
  hero.classList.toggle('glides', !!glide && it.type !== 'pin'); Object.assign(hero.style, {left: cx + l.x - W / 2 + 'px', top: cy + l.y - H / 2 + 'px', width: W + 'px', height: H + 'px'});
  if (!zooms()) return; if (it.type === 'pin') fill(hero.querySelector('.body'), {...it, w: W, h: H});
  const root = $('focus'), n = Math.round(l.z * 100) + '%', [out, now, more] = focus.zoomer.children; root.classList.toggle('near', on);
  now.textContent = n; now.setAttribute('aria-label', `${n}. Back to the size it opened at`); out.disabled = l.z <= LENS[0]; more.disabled = l.z >= LENS[1];
  if (on && root.querySelector('.ask :focus,.spot :focus,.name-tags:focus')) root.focus({preventScroll: true});
  for (const e of [focus.ask, hero.querySelector('.name-tags'), ...focus.spots.map(p => p.e)]) e.inert = on;
}
/** Zooms by `f`, keeping the point at x, y where it is. Without one, it zooms on the middle of what shows. */
function closer(f, x, y, glide, snug) {
  const {lens: l, rest: {cx, cy}} = focus, z = clamp(l.z * f, ...LENS); f = z / l.z; x ??= near() ? innerWidth / 2 : cx; y ??= near() ? innerHeight / 2 : cy;
  l.x = (x - cx) * (1 - f) + l.x * f; l.y = (y - cy) * (1 - f) + l.y * f; l.z = z; if (glide) rests(true, snug); else frame();
}
/** After zooming: a picture that isn't enlarged goes back to its place, and one that is almost the size it opened at goes back to that. */
function rests(glide, snug) { if (!zooms()) return; const l = focus.lens; if (Math.abs(l.z - 1) < .06) l.z = 1; if (l.z <= 1) l.x = l.y = 0; frame(glide, snug); }
function unzoom() { Object.assign(focus.lens, {z: 1, x: 0, y: 0}); frame(true); }
/** Double-click: as large as the window allows, or twice the size if that's more. Again: back. */
function closeUp(x, y) { const {w, h} = focus.rest; near() ? unzoom() : closer(Math.max(2, Math.min((innerWidth - 40) / w, (innerHeight - 2 * clear()) / h)) / focus.lens.z, x, y, true, true); }
function zoomBox() {
  const box = focus.zoomer = el('div', 'box zoomer'), add = (text, name, key, run) => { const b = btn('', text, run); b.setAttribute('aria-label', name); b.title = `${name} (${key})`; box.append(b); };
  box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Zoom');
  add('−', 'Zoom out', '−', () => closer(.8, null, null, true)); add('100%', 'Back to the size it opened at', '0', unzoom); add('+', 'Zoom in', '+', () => closer(1.25, null, null, true)); return box;
}
{ // The same gestures as on the board: pinch or Cmd/Ctrl and scroll to zoom, then drag or scroll to move around
  const f = $('focus'), tips = new Map(); let from = null, moved = false, tap = null, idle = 0, was = 1;
  const pair = () => { const [a, b] = [...tips.values()]; return {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1}; };
  const soon = () => { clearTimeout(idle); idle = setTimeout(() => { if (!tips.size) rests(true); }, 180); };
  f.addEventListener('pointerdown', e => {
    if (e.isPrimary) tips.clear(); if (!tips.size) moved = false; if (!zooms() || e.button || e.target.closest('.ask,.spot,.zoomer,.name-tags')) return;
    tips.set(e.pointerId, {x: e.clientX, y: e.clientY}); from = tips.size === 2 ? pair() : tips.size === 1 ? {x: e.clientX, y: e.clientY} : from;
    if (tips.size === 2) { moved = true; for (const id of tips.keys()) f.setPointerCapture(id); }
  });
  f.addEventListener('pointermove', e => {
    if (!tips.has(e.pointerId)) return; if (e.pointerType === 'mouse' && !e.buttons) return up(e); // let go outside the window
    tips.set(e.pointerId, {x: e.clientX, y: e.clientY}); if (!zooms()) return;
    if (tips.size > 1) { const s = pair(), l = focus.lens; l.x += s.x - from.x; l.y += s.y - from.y; closer(s.d / from.d, s.x, s.y); from = s; return; }
    if (!moved) { if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < (e.pointerType === 'touch' ? 8 : 4)) return; moved = true; if (near()) { f.setPointerCapture(e.pointerId); f.classList.add('pan'); } }
    if (near()) { focus.lens.x += e.clientX - from.x; focus.lens.y += e.clientY - from.y; frame(); } from = {x: e.clientX, y: e.clientY};
  });
  const up = e => {
    if (!tips.delete(e.pointerId)) return; f.classList.remove('pan');
    if (tips.size) { from = tips.size > 1 ? pair() : {...[...tips.values()][0]}; return; }
    if (!zooms()) return; if (moved) { tap = null; return rests(true); }
    if (e.type === 'pointercancel' || !e.target.closest('.hero')) return; const now = {t: e.timeStamp, x: e.clientX, y: e.clientY};
    if (tap && now.t - tap.t < 400 && Math.hypot(now.x - tap.x, now.y - tap.y) < 24) { tap = null; closeUp(now.x, now.y); } else tap = now;
  };
  f.addEventListener('pointerup', up); f.addEventListener('pointercancel', up);
  f.addEventListener('click', e => { if (moved) { moved = false; e.stopImmediatePropagation(); } }, true); // the end of a drag isn't a click
  f.addEventListener('wheel', e => {
    if (!zooms()) return; const u = e.deltaMode ? 16 : 1, l = focus.lens;
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); closer(Math.exp(-clamp(e.deltaY * u, -60, 60) * .01), e.clientX, e.clientY); soon(); }
    else if (near()) { e.preventDefault(); const side = e.shiftKey && !e.deltaX; l.x -= (side ? e.deltaY : e.deltaX) * u; l.y -= side ? 0 : e.deltaY * u; frame(); }
  }, {passive: false});
  f.addEventListener('gesturestart', e => { if (zooms()) e.preventDefault(); was = 1; });
  f.addEventListener('gesturechange', e => { if (!zooms()) return; e.preventDefault(); if (tips.size) return; closer(e.scale / was, e.clientX, e.clientY); was = e.scale; soon(); });
}
/** The keys for it. Says whether it used the key. */
function zoomKey(k, cmd) {
  if (!zooms()) return false;
  if (k === '=' || k === '+') closer(1.25, null, null, true); else if (k === '-' || k === '_') closer(.8, null, null, true); else if (k === '0') unzoom();
  else if (near() && !cmd && /^arrow/.test(k)) { const l = focus.lens; l.x += k === 'arrowleft' ? 80 : k === 'arrowright' ? -80 : 0; l.y += k === 'arrowup' ? 80 : k === 'arrowdown' ? -80 : 0; frame(true); }
  else return false; return true;
}
/** Opens or closes the color picker. A swatch has one color. A note has two, so `part` says which: 'hex' is its background and 'ink' its text. */
function recolor(on, back, part = 'hex') {
  const p = focus?.picker, note = focus?.it.type === 'note', b = note ? focus.paints[p ? focus.part : part] : focus?.hero.querySelector('.swatch'); if (!b || on === !!p || on && zen) return;
  b.setAttribute('aria-expanded', on);
  if (!on) { p.settle(); focus.picker = null; around(); p.box.remove(); for (const s of focus.spots) s.e.classList.remove('under'); if (back) b.focus({preventScroll: true}); return; }
  clearTimeout(overT); focus.spots.forEach(drop); focus.part = part;
  focus.picker = picker(part === 'ink' ? inkOf(focus.it) : focus.it.hex, {close: () => recolor(false, true), change(hex) {
    if (note) { focus.it[part] = hex; focus.edited = true; return paintNote(); }
    const {it, hero} = focus, body = hero.querySelector('.body'); swatch(it, hex); focus.edited = true;
    Object.assign(body.style, {background: hex, color: inkOn(hex)}); body.querySelector('.hex').textContent = hex;
  }});
  focus.place ? page.append(focus.picker.box) : focus.hero.after(focus.picker.box); layout(); focus.picker.shade.focus({preventScroll: true});
}
/** Beside the swatch, or over it where there is no room, leaving a strip of the color and its code. Never over the field below. */
function placePicker() {
  const {picker: {box}, hero} = focus, r = {x: hero.offsetLeft, y: hero.offsetTop, w: hero.offsetWidth, h: hero.offsetHeight}, w = 240; // its place at rest, even mid-flight
  const over = r.x + r.w + GAP + w > innerWidth - GAP, end = r.y + r.h - (over ? 40 : 0), tall = Math.min(clamp(over ? 0 : r.h, 256, 320), end - 62);
  const x = over ? clamp(r.x + r.w / 2 - w / 2, GAP, innerWidth - w - GAP) : r.x + r.w + GAP, y = end - tall;
  box.classList.toggle('over', over); Object.assign(box.style, {left: x + 'px', top: y + 'px', height: tall + 'px'});
  for (const s of focus.spots) { const t = s.e.querySelector('.tag'), a = t.offsetWidth / 2, b = t.offsetHeight / 2; s.e.classList.toggle('under', s.x + a > x - 4 && s.x - a < x + w + 4 && s.y + b > y - 4 && s.y - b < y + tall + 4); }
}
/** Opens one thing, growing from its place on the board, or from `at`. */
function openFocus(it, at) {
  if (focus) return; if (it.type === 'note') return writeNote(it, at); peek();
  const root = $('focus'), hero = el('div', `hero ${looks(it)}`), body = el('div', 'body'); fill(body, it); hero.append(body);
  const from = at || els.get(it.id).getBoundingClientRect();
  focus = {it, hero, spots: [], before: snap(), lens: {z: 1, x: 0, y: 0}};
  if (it.type === 'color') { const b = btn('swatch', null, () => recolor(!focus.picker)); b.setAttribute('aria-label', 'Change color'); b.setAttribute('aria-expanded', false); body.append(b); }
  hero.append(tagLine());
  root.replaceChildren(hero, organizeBox()); if (it.type === 'image' || it.type === 'pin') root.append(zoomBox()); root.classList.remove('near'); root.classList.toggle('zooms', zooms()); sources();
  root.hidden = false; root.classList.remove('out'); document.body.classList.add('focusing'); page.inert = true; els.get(it.id).classList.add('away');
  around();
  const to = hero.getBoundingClientRect();
  if (!calm.matches) hero.animate([{transform: `translate(${from.left - to.left}px,${from.top - to.top}px) scale(${from.width / to.width},${from.height / to.height})`}, {transform: 'none'}], EASE);
  root.focus({preventScroll: true});
}
function closeFocus(quick) {
  if (!focus) return; if (focus.place) return putDown(quick); recolor(false); const {it, hero, before, edited} = focus, root = $('focus'), e = els.get(it.id);
  document.activeElement?.blur?.();
  focus = null; if (edited) { remember(before); changed(); }
  clearTimeout(overT); page.inert = false; root.classList.add('out'); root.classList.remove('near'); document.body.classList.remove('focusing'); e.focus({preventScroll: true});
  const done = () => { e.classList.remove('away'); if (!focus) { root.hidden = true; root.replaceChildren(); } };
  if (quick || calm.matches || !e.isConnected) return done();
  const a = hero.getBoundingClientRect(), b = e.getBoundingClientRect();
  hero.animate([{transform: 'none'}, {transform: `translate(${b.left - a.left}px,${b.top - a.top}px) scale(${b.width / a.width},${b.height / a.height})`}], {...EASE, fill: 'forwards'}).finished.then(done, done);
}
/* ---------- Writing a note ---------- */
/* A note that stands on the board is written right there, at its real size, with everything around it in view. `focus` holds it like
   anything else that's open, plus `place`, the `field` with its words and the `side` its bar is on. Clicking elsewhere finishes. */
function writeNote(it, at) {
  setTool('select'); peek(); sel.clear(); const e = els.get(it.id), body = e.firstChild, n = at ? letterAt(body, at) : it.text.length, t = el('textarea');
  focus = {it, place: true, hero: e, field: t, spots: [], before: snap(), lens: {z: 1, x: 0, y: 0}};
  t.value = it.text; t.rows = 1; t.placeholder = 'Write a note'; t.maxLength = 5000; t.setAttribute('aria-label', 'Note'); body.replaceChildren(t);
  t.oninput = () => { focus.it.text = t.value; focus.edited = true; sizeField();
    const low = t.selectionEnd === t.value.length ? e.getBoundingClientRect().bottom - region().Y : 0; if (low > 0) { view.y -= low; drawView(); } else perch(); // the last line stays above the toolbar
  };
  t.onkeydown = k => {
    if (k.isComposing) return;
    if (k.key === 'Escape') { k.preventDefault(); k.stopPropagation(); closeFocus(); }
    else if (k.key === 'Tab' && !k.shiftKey && !zen) { k.preventDefault(); focus.buttons.tag.focus({preventScroll: true}); }
  };
  const bar = organizeBox(); bar.classList.add('perch'); bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'This note'); page.append(bar);
  render(); around(); bring(); t.focus({preventScroll: true}); t.setSelectionRange(n, n);
}
/** Which letter of a note was clicked, so the caret goes there. */
function letterAt(body, {x, y}) {
  const c = document.caretPositionFromPoint?.(x, y), r = !c && document.caretRangeFromPoint?.(x, y), node = c ? c.offsetNode : r?.startContainer;
  return node?.nodeType === 3 && body.contains(node) ? c ? c.offset : r.startOffset : body.textContent.length;
}
/** Keeps the field as tall as its words, or as the note. The note's own padding stays free to drag it by. */
function sizeField() { const {field: t, it, hero} = focus, own = it.base || it.h; hero.style.setProperty('--h', own + 'px'); t.style.height = '0'; t.style.height = Math.max(t.scrollHeight, own - 32) + 'px'; }
/** Ends the writing. `how` is true when something else comes next, 'click' for a click on an empty spot, and nothing for a key. */
function putDown(how) {
  recolor(false); const {it, hero, ask, before, edited, fresh, from, went} = focus; focus = null; ask.remove(); hero.firstChild.replaceChildren();
  if (!it.text.trim() && board.items.includes(it)) {
    if (fresh === past.length && !edited) board.configs = past.pop().configs; else remember(before); // a new note left empty was never there
    board.items = board.items.filter(i => i !== it); changed();
  } else if (edited) { if (fresh !== past.length) remember(before); changed(); hug(it); } else render(); // a new note and its first words are one undo step
  if (how !== true && from && went && ['x', 'y', 'z'].every(k => Math.abs(view[k] - went[k]) < .01)) glideTo(from);
  if (!how) els.get(it.id)?.focus({preventScroll: true}); if (document.activeElement === document.body) canvas.focus({preventScroll: true});
}
/** The part of the window that no bar, panel or on-screen keyboard covers. */
function region() {
  const {l, r} = org.inset, v = visualViewport, end = v && v.scale === 1 ? v.offsetTop + v.height : innerHeight;
  return {x: l + GAP, y: zen ? 20 : $('changed').hidden ? 62 : 102, X: innerWidth - r - GAP, Y: Math.min(innerHeight - (zen ? 20 : 66), end - GAP)};
}
/** Moves the board just enough to have the whole note in view, and closer, up to full size, if its words are too small to read. Finishing goes back. */
function bring() {
  const {it, hero} = focus, R = region(), px = pxOf(it), z = px * view.z < 11 ? Math.max(view.z, Math.min(1, 14 / px, (R.X - R.x) / it.w)) : view.z, top = zen ? 0 : LABEL, w = it.w * z, h = hero.offsetHeight * z + (zen ? 0 : 54);
  let x = (it.x + it.w / 2) * view.z + view.x - w / 2, y = (it.y + it.h / 2) * view.z + view.y - it.h * z / 2;
  if (w <= R.X - R.x) x = clamp(x, R.x, R.X - w); if (h + top <= R.Y - R.y) y = clamp(y, R.y + top, R.Y - h);
  const to = {x: x - it.x * z, y: y - it.y * z, z}; if (Math.hypot(to.x - view.x, to.y - view.y) < 1 && z === view.z) return;
  if (z !== view.z) focus.from ||= {...view}; focus.went = to; glideTo(to);
}
/** Moves the view there smoothly. Whoever moves the board meanwhile wins. */
let gliding = 0;
function glideTo(to) {
  cancelAnimationFrame(gliding); if (calm.matches) { view = {...to}; return drawView(); }
  const a = {...view}, was = {...view}, t0 = performance.now(), run = now => {
    if (['x', 'y', 'z'].some(k => view[k] !== was[k])) return;
    const t = clamp((now - t0) / 300, 0, 1), f = 1 - (1 - t) ** 3; view = t === 1 ? {...to} : {x: a.x + (to.x - a.x) * f, y: a.y + (to.y - a.y) * f, z: a.z + (to.z - a.z) * f}; Object.assign(was, view); drawView();
    if (t < 1) gliding = requestAnimationFrame(run);
  }; gliding = requestAnimationFrame(run);
}
/** The best place for a w by h box right beside `r`: on whichever side covers the least of the board. Keeps to `side` while it fits there. */
function beside(r, w, h, side, more = 0) {
  const R = region(), {x: vx, y: vy, z} = view, x = clamp(r.left, R.x, Math.max(R.x, R.X - w)), y = clamp(r.top, R.y, Math.max(R.y, R.Y - h));
  const all = [['below', x, r.bottom + GAP], ['above', x, r.top - LABEL - h], ['right', r.right + GAP, y], ['left', r.left - GAP - w, y]].map(([side, x, y]) => ({side, x, y})).filter(p => p.x >= R.x && p.y >= R.y && p.x + w <= R.X + .5 && p.y + h <= R.Y + .5);
  const same = all.find(p => p.side === side); if (same) return same;
  const cost = (p, n) => board.items.reduce((sum, i) => i === focus.it ? sum : sum + Math.max(0, Math.min(p.x + w, (i.x + i.w) * z + vx) - Math.max(p.x, i.x * z + vx)) * Math.max(0, Math.min(p.y + h, (i.y + i.h) * z + vy) - Math.max(p.y, i.y * z + vy)), n * 100)
    + (p.side === 'below' && p.y + h + more > R.Y || p.side === 'above' && p.y - more < R.y ? 3000 : 0); // `more` is how much it may still grow
  return all.map((p, n) => ({...p, n: cost(p, n)})).sort((a, b) => a.n - b.n)[0];
}
/** Puts the note's bar beside it, and the color picker beside both. */
function perch() {
  const {ask, hero, picker: p} = focus; if (zen) return; const r = hero.getBoundingClientRect(), R = region(), w = ask.offsetWidth, h = ask.offsetHeight;
  const gone = r.right < R.x || r.left > R.X || r.bottom < R.y || r.top > R.Y; ask.classList.toggle('gone', gone); p?.box.classList.toggle('gone', gone);
  const at = beside(r, w, h, focus.side, focus.mode ? 0 : 150) || {side: 'over', x: clamp(r.left, R.x, Math.max(R.x, R.X - w)), y: R.Y - h};
  focus.side = at.side; ask.dataset.side = at.side; ask.style.left = at.x + 'px'; ask.style.top = at.y + 'px'; if (!p) return;
  const W = 240, H = Math.min(288, R.Y - R.y), all = {left: Math.min(r.left, at.x), top: Math.min(r.top, at.y), right: Math.max(r.right, at.x + w), bottom: Math.max(r.bottom, at.y + h)};
  const b = beside(all, W, H, focus.pside) || beside(r, W, H) || {x: R.X - W, y: R.Y - H}; focus.pside = b.side; Object.assign(p.box.style, {left: b.x + 'px', top: b.y + 'px', height: H + 'px'});
}
{
  const outside = t => focus?.place && ![focus.hero, focus.ask, focus.picker?.box, $('toast')].some(x => x?.contains(t));
  addEventListener('pointerdown', e => { if (outside(e.target) && !canvas.contains(e.target)) closeFocus(true); }, true);
  addEventListener('focusin', e => { if (e.target !== canvas && e.target !== document && outside(e.target)) closeFocus(true); });
  canvas.addEventListener('mousedown', e => { if (focus?.place && e.target !== focus.field) e.preventDefault(); }); // moving around the board keeps the caret in the note
  canvas.addEventListener('scroll', () => { const {scrollLeft: x, scrollTop: y} = canvas; if (!x && !y) return; canvas.scrollTo(0, 0); if (focus?.place) { view.x -= x; view.y -= y; drawView(); } }); // the browser follows the caret, so the board does
  visualViewport?.addEventListener('resize', () => { if (focus?.place && document.activeElement === focus.field) bring(); });
}

/** Makes a note tall enough for its words, and lets it go back to the height someone gave it, its `base`, when they need less.
    That isn't rearranging, so the current configuration takes it in. */
function hug(it) {
  const body = it.type === 'note' && els.get(it.id)?.firstChild; if (!body) return;
  const own = it.base || it.h; body.style.minHeight = own + 'px'; const h = Math.round(body.offsetHeight); body.style.minHeight = ''; if (h === it.h) return;
  const c = current(), fits = c?.places.find(p => p[0] === it.id && p[3] === it.w && p[4] === it.h); it.h = h; if (h > own) it.base = own; else delete it.base;
  if (fits) board.configs = board.configs.map(x => x === c ? refit(c, it) : x); changed();
}
/** Deletes the item in focus and goes back to the board. */
function bin() {
  const {it, edited} = focus; if (edited) step(() => {}); // typing just before stays its own undo step
  focus.edited = false; closeFocus(); sel.clear(); if (byId(it.id)) { sel.add(it.id); remove(); }
}
/** Commits one change made in the focus view as its own undo step, along with any typing before it. */
function step(run) { remember(focus.before); focus.edited = false; run(); changed(); focus.before = snap(); }

/** The line of tags above the item. Clicking it goes to the field that adds more. */
function tagLine() { const b = btn('name-tags', label(focus.it) || '[Add tags]', () => { aim('tag'); layout(); }); b.title = 'Add a tag'; return b; }
const link = (text, href) => { const a = el('a', '', text); a.href = href; a.target = '_blank'; a.rel = 'noopener'; return a; };
/** The last line: where the item came from, if it came from somewhere. */
function sources() {
  const {foot, it} = focus; foot.replaceChildren();
  if (it.from) foot.append(it.type === 'pin' ? 'This pin: ' : it.type === 'figma' ? 'This frame: ' : 'This image: ', link(it.credit || new URL(it.from).hostname.replace(/^www\./, ''), it.from), it.type === 'figma' ? '. It shows if its file is open to anyone with the link.' : '');
}

/** The column under the item: its tags, one row of buttons, and what the one that's pressed opens. */
function organizeBox() {
  const ask = focus.ask = el('div', 'ask'), form = el('form'), input = focus.input = el('input'), go = btn('go', null), foot = focus.foot = el('p', 'foot');
  focus.mode = focus.it.about ? 'note' : ''; focus.form = form; focus.chips = el('div', 'chips'); focus.fits = el('div', 'chips fits');
  input.autocomplete = 'off'; input.enterKeyHint = 'done'; go.type = 'submit'; go.setAttribute('aria-label', 'Add'); go.innerHTML = '<svg viewBox="0 0 20 20"><path d="M10 4v12M4 10h12"/></svg>';
  form.onsubmit = e => { e.preventDefault(); const v = input.value.trim(); if (!v) return; const {mode} = focus; input.value = ''; mode === 'tag' ? tagIt(v) : groupIt(v); };
  input.oninput = fitting;
  input.onkeydown = e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (input.value) { input.value = ''; fitting(); } else press(focus.mode); }
    else if (e.key === 'Backspace' && !input.value && focus.mode === 'tag' && shownTags(focus.it).length) { e.preventDefault(); untag(shownTags(focus.it).at(-1)); }
  };
  const tools = el('div', 'tools2'), key = {tag: 'T', note: 'N', style: 'S', group: 'G'}; focus.buttons = {};
  for (const m of ['tag', focus.it.type === 'note' ? 'style' : 'note', 'group']) { const b = focus.buttons[m] = btn('do-' + m, {tag: 'Tag', note: 'Note', style: 'Style', group: ''}[m], () => press(m)); b.title = `${{tag: 'Add a tag', note: 'Write a note', style: 'Change the colors and text size', group: 'Move to a group'}[m]} (${key[m]})`; tools.append(b); }
  tools.append(btn('bin', 'Delete', bin));
  form.append(input, go); focus.tray = el('div', 'tray'); focus.full = el('p', 'limit'); focus.tray.append(focus.it.type === 'note' ? paintBox() : aboutBox());
  focus.tray.append(form, focus.fits, focus.full);
  if (focus.place) { focus.tray.prepend(focus.chips); ask.append(tools, focus.tray); } else ask.append(focus.chips, tools, focus.tray, foot); return ask;
}
/** Makes the text of the note being written, or of every selected note, one size smaller or larger. Holding the key down is one undo step. */
function textSize(by, more) {
  const next = i => SIZES[SIZES.indexOf(pxOf(i)) + by], set = i => { const to = next(i); if (to === 16) delete i.px; else i.px = to; };
  if (focus?.place) { if (!next(focus.it)) return; set(focus.it); focus.edited = true; paintNote(); return perch(); }
  const notes = board.items.filter(i => sel.has(i.id) && i.type === 'note' && next(i)); if (!notes.length) return;
  if (more) edit = snap(); else remember(); notes.forEach(set); changed(); notes.forEach(hug);
}
/** What Style opens for a note: its background, text color and text size, and how new notes look. */
function paintBox() {
  const box = focus.palette = el('div', 'paints'), row = el('div', 'chips'), row2 = el('div', 'chips'), p = focus.paints = {};
  for (const [part, name] of [['hex', 'Background'], ['ink', 'Text']]) {
    const b = p[part] = btn('', null, () => { const other = focus.part !== part || !focus.picker; recolor(false); if (other) recolor(true, false, part); else home(); });
    b.append(el('i', 'dab', part === 'ink' ? 'Aa' : ''), name); b.setAttribute('aria-expanded', false); row.append(b);
  }
  const size = (text, name, by) => { const b = btn('size', text, () => textSize(by)); b.setAttribute('aria-label', name); b.title = `${name} (${/Mac|iP/.test(navigator.platform) ? '⌘⇧' : 'Ctrl+Shift+'}${by < 0 ? '<' : '>'})`; return b; };
  p.less = size('−', 'Smaller text', -1); p.px = el('output', 'px'); p.more = size('+', 'Larger text', 1); const set = el('span', 'sizes'); set.append(p.less, p.px, p.more); row.append(set);
  p.keep = btn('', '', () => {
    const {it} = focus, was = noteLook.now; noteLook.now = it; paintNote(); toast('New notes will look like this.', {label: 'Undo', run() { noteLook.now = was; if (focus?.paints) paintNote(); }});
  });
  p.plain = btn('', 'Original look', () => { const {it} = focus; recolor(false); step(() => { it.hex = PLAIN.hex; delete it.ink; delete it.px; }); paintNote(); home(); });
  p.hint = el('p', 'foot', 'This text is hard to read on this background.'); p.hint.setAttribute('role', 'status');
  row2.append(p.keep, p.plain); box.append(row, row2, p.hint); return box;
}
/** Shows a note's colors and text size, on the note and in the buttons. */
function paintNote() {
  const {it, hero, paints: p} = focus, ink = inkOf(it), kept = sameLook(it, noteLook.now); Object.assign(hero.firstChild.style, {background: it.hex, color: ink, fontSize: pxOf(it) + 'px'});
  sizeField(); p.px.textContent = pxOf(it); p.px.setAttribute('aria-label', `Text size ${pxOf(it)}`); p.less.disabled = pxOf(it) === SIZES[0]; p.more.disabled = pxOf(it) === SIZES.at(-1);
  p.hex.firstChild.style.background = it.hex; Object.assign(p.ink.firstChild.style, {background: it.hex, color: ink});
  p.keep.textContent = kept ? 'New notes look like this' : 'Use for new notes'; p.keep.disabled = kept; p.plain.hidden = sameLook(it, PLAIN); p.hint.style.visibility = it.ink && contrast(it.hex, ink) < 4.5 ? '' : 'hidden';
}
/** The note on the item, right under it. A note that stands on the board by itself has its own text instead. */
function aboutBox() {
  const t = focus.about = el('textarea', 'jot'), {it} = focus; t.value = it.about || ''; t.rows = 1; t.maxLength = LONG; t.placeholder = 'Add a note...'; t.setAttribute('aria-label', 'Note on this');
  t.oninput = () => { write(it, t.value); focus.edited = true; if (grow()) layout(); }; return t;
}
const write = (it, text) => { text = text.trim(); if (text) it.about = text; else delete it.about; };
/** Makes the note's field as tall as its words, up to a point. Returns whether that changed it. */
function grow() { const t = focus.about; if (!t || focus.mode !== 'note') return false; const was = t.offsetHeight, at = t.scrollTop; t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, TRAY) + 'px'; t.scrollTop = at; return t.offsetHeight !== was; }
/** A button under the item: opens its part, or folds it. */
function press(mode) { const open = focus.mode !== mode; if (focus.paints) recolor(false); aim(open ? mode : '', !open); layout(); if (!open) home(); }
/** Opens the part for tags, the note or groups, or with nothing folds them all. */
function aim(mode, stay) {
  const {input, buttons, it, form, fits, about, full, tray} = focus, n = shownTags(it).length, stuck = mode === 'tag' && n >= MAX; focus.mode = mode;
  for (const m in buttons) buttons[m].setAttribute('aria-pressed', m === mode);
  buttons.note?.replaceChildren('Note', ...it.about ? [el('i', 'has')] : []); buttons.note?.setAttribute('aria-label', it.about ? 'Note, has one' : 'Note');
  if (focus.place) focus.chips.hidden = mode !== 'tag' || !n; tray.hidden = !mode; if (about) about.hidden = mode !== 'note'; if (focus.palette) { focus.palette.hidden = mode !== 'style'; paintNote(); } form.hidden = fits.hidden = stuck || mode !== 'tag' && mode !== 'group'; full.hidden = !stuck;
  if (stuck) full.textContent = n === MAX ? `${MAX} tags is the most a thing can have. Take one off to add another.` : `${MAX} tags is the most a thing can have now, and this one has ${n}. Take ${n - MAX + 1} off to add another.`;
  if (mode === 'note' && about && !stay) { grow(); about.focus({preventScroll: true}); }
  buttons.group.textContent = it.group ? `Group: ${it.group}` : 'Group'; if (form.hidden) return;
  input.value = ''; input.maxLength = mode === 'tag' ? 24 : 60;
  input.placeholder = mode === 'tag' ? 'Add a tag...' : 'Find or make a group...'; input.setAttribute('aria-label', mode === 'tag' ? 'Add a tag' : 'Find or make a group');
  fitting(); if (!stay) input.focus({preventScroll: true});
}
/** Two short rows of tags or groups to pick from: the likeliest ones, or the ones that match what is typed. */
function fitting() {
  const {input, fits, mode, it, guess} = focus, q = input.value.trim().toLowerCase(), all = mode === 'tag' ? guess.tags : guess.groups.filter(g => g !== it.group);
  const row = all.filter(n => q ? n.toLowerCase().includes(q) : mode !== 'tag' || !guess.unlike.has(n.toLowerCase())).sort((a, b) => q ? b.toLowerCase().startsWith(q) - a.toLowerCase().startsWith(q) : 0).slice(0, 12);
  const out = row.map(n => { const b = btn('', n, () => { input.value = ''; mode === 'tag' ? tagIt(n) : groupIt(n); }); b.title = mode === 'tag' ? `Add the tag ${n}` : `Move to ${n}`; return b; });
  if (mode === 'group' && it.group && !q) out.unshift(btn('', 'Take out of group', () => { step(() => { board.items = leave(board.items, new Set([it.id])); }); focus.mode = ''; around(); refocus(); }));
  fits.replaceChildren(...out); while (fits.childElementCount > 1 && fits.scrollHeight > fits.clientHeight) fits.lastChild.remove();
}
function tagIt(v) {
  const {it, guess} = focus, name = guess.tags.find(t => t.toLowerCase() === v.toLowerCase()) || cleanTags([v])[0], had = shownTags(it); if (!name) return;
  if (had.some(t => t.toLowerCase() === name.toLowerCase())) return toast(`This already has “${name}”.`);
  if (had.length >= MAX) return toast(`${MAX} tags is the most a thing can have. Take one off first.`);
  if (!guess.tags.includes(name)) org.keep(name);
  step(() => tagged(it, [...had, name])); around(); refocus();
}
function untag(name) { const {it} = focus; step(() => tagged(it, shownTags(it).filter(t => t !== name))); around(); refocus(); }
/** Back to the field, if it's open, once the button that was pressed is gone. */
const refocus = () => focus.form.hidden ? home() : focus.input.focus({preventScroll: true});
/** Back to the picture, or to the words of a note. */
const home = () => (focus.place ? focus.field : $('focus')).focus({preventScroll: true});
function groupIt(v) {
  const name = tidyGroup(v), {it, guess} = focus, to = [it.group, ...guess.groups].find(g => g?.toLowerCase() === name.toLowerCase()) || name;
  if (to && to !== it.group) step(() => { board.items = join(board.items, new Set([it.id]), to, uid, spot); }); focus.mode = ''; around(); refocus();
}
/** Redraws everything around the item after its tags or group change. */
function around() {
  const {it, chips, hero} = focus; focus.guess = ideas(it, board, boards);
  chips.hidden = !shownTags(it).length; chips.replaceChildren(...shownTags(it).map(t => { const b = btn('', t, () => untag(t)); b.append(el('span', '', '×')); b.setAttribute('aria-label', `Take off the tag ${t}`); b.title = 'Take off'; return b; }));
  if (!focus.place) hero.querySelector('.name-tags').textContent = label(it) || '[Add tags]'; aim(focus.mode, true); if (!focus.place) offer(); layout();
}

/* What is around the item: the person's own things that share a tag, the group or the colors. */
function offer() {
  for (const p of focus.spots) p.e.remove();
  focus.spots = related(focus.it, board, boards, small() ? 4 : 5).map((r, i) => makeSpot(r, i));
}
let overT = 0;
function makeSpot(r, i) {
  const p = {...r, e: el('div', 'spot'), tiles: [], on: false, pinned: false}, tag = el('div', 'tag');
  p.word = btn('word', r.kind === 'tag' ? `[${r.name}]` : r.name, () => { p.pinned = !p.pinned || !p.on; p.pinned ? pick(p) : drop(p); });
  p.word.setAttribute('aria-expanded', false); tag.style.animationDelay = 120 + i * 45 + 'ms'; tag.append(p.word);
  if (r.here && r.kind !== 'color') { // the count covers this item too, like the one in the organizer
    const n = btn('plus', r.here + 1, () => { const {kind, name} = p; closeFocus(); org.only(kind, name); }); n.title = 'Show these on the board'; n.setAttribute('aria-label', `Show the ${r.here + 1} things in ${r.name} on the board`); tag.append(n);
  }
  p.e.append(tag);
  p.e.onpointerenter = e => { if (e.pointerType !== 'mouse') return; clearTimeout(overT); overT = setTimeout(() => pick(p), p.on ? 0 : 60); };
  p.e.onpointerleave = e => { if (e.pointerType !== 'mouse') return; clearTimeout(overT); if (!p.pinned) overT = setTimeout(() => drop(p), 140); };
  $('focus').append(p.e); return p;
}
function drop(p) {
  if (!p.on) return; p.on = p.pinned = false; p.e.classList.remove('on'); p.word.setAttribute('aria-expanded', false);
  for (const t of p.tiles) { t.e.style.transform = 'translate(-50%,-50%) scale(.5)'; t.e.style.opacity = 0; setTimeout(() => t.e.remove(), 350); } p.tiles = [];
}
function pick(p) {
  if (!focus?.spots.includes(p) || p.on) return;
  for (const o of focus.spots) if (o !== p) drop(o);
  p.on = true; p.e.classList.add('on'); p.word.setAttribute('aria-expanded', true);
  p.tiles = p.found.slice(0, 4).map(({i, b}) => {
    const e = btn('tile', null, () => hop(i, b, e)), what = i.title || i.text?.slice(0, 60) || i.hex || (i.type === 'pin' ? 'Pin from Pinterest' : i.type === 'figma' ? 'Frame from Figma' : 'Image');
    if (i.type === 'image') { const img = el('img'); img.alt = ''; img.draggable = false; e.style.background = i.pal?.[0]?.hex || ''; urlFor(i.src).then(u => { if (u) img.src = u; }); e.append(img); }
    else { e.append(el('span', '', what)); if (i.type === 'color' || i.type === 'note') Object.assign(e.style, {background: i.hex, color: inkOf(i)}); }
    e.title = b === board ? `Open ${what}` : `Open ${what}, on “${b.name}”`; e.setAttribute('aria-label', e.title);
    e.style.transform = 'translate(-50%,-50%) scale(.5)'; e.style.opacity = 0; p.e.prepend(e); return {e, pic: i};
  });
  p.e.offsetWidth; fan(p);
}
/** Goes straight from one thing to another, on another board if that's where it is. */
function hop(i, b, tile) {
  const from = tile.getBoundingClientRect(); closeFocus(true); if (b !== board) show(b); org.clear();
  const it = byId(i.id); if (!it) return; if (!inView(it)) fit(); openFocus(it, from);
}
/** Two by two behind the tag, overlapping, kept on the screen. */
function fan(p) {
  const s = focus.s, at = p.tiles.length === 1 ? [[0, -.72]] : p.tiles.length === 2 ? [[-.5, -.62], [.46, -.72]] : [[-.5, -.62], [.46, -.72], [-.42, .55], [.55, .5]];
  const dy = Math.max(0, 64 + s * 1.25 - p.y) - Math.max(0, p.y + s * 1.1 - innerHeight); // nudge away from the bar and the bottom edge
  p.tiles.forEach(({e, pic}, i) => {
    const r = pic.w / pic.h, w = clamp(s * Math.sqrt(r), s * .7, s * 1.45), h = w / r;
    Object.assign(e.style, {width: w + 'px', height: h + 'px', opacity: 1, transitionDelay: i * 30 + 'ms', transform: `translate(${at[i][0] * s - w / 2}px,${at[i][1] * s + dy - h / 2}px)`});
  });
}
$('focus').addEventListener('click', e => { if (e.target !== $('focus')) return; if (near()) return unzoom(); const p = focus?.spots.find(p => p.pinned); p ? drop(p) : closeFocus(); });
$('focus').addEventListener('keydown', e => { if (e.key === 'Escape' && e.target.matches('textarea,.ask input')) { e.stopPropagation(); closeFocus(); } });
$('focus').addEventListener('focusin', () => $('focus').scrollTo(0, 0));
addEventListener('resize', () => { if (focus?.place) bring(); else if (focus) { if (focus.spots.length > 4 && small()) offer(); fitting(); layout(); } });

/* ---------- Boards ---------- */
function show(b) {
  if (focus) closeFocus(); flush(); stopAct(); board = b; past = []; future = []; sel.clear(); org.reset(); conf.fresh(); for (const m of [els, grounds]) { m.forEach(e => e.remove()); m.clear(); }
  if (takeIn(b)) save(); nameColors(b); render(); if (b.view && Number.isFinite(b.view.z)) { view = {...b.view}; drawView(); } else fit(b.sample && !small() ? .7 : b.sample ? .55 : 0);
  try { localStorage.setItem('mudbard', b.id); } catch {} listBoards(); finishImages(b);
}
function listBoards() {
  $('boardName').textContent = boards.length > 1 ? board?.name || '' : '';
  shelf.draw();
}
/** An image's file for the previews. One that isn't on this device yet comes as its small version, which isn't kept. */
const small320 = new Map();
async function imageOf(src) {
  const f = await store.get('blobs', src); if (f) return f.blob;
  if (!small320.has(src) && cloud) { const got = await cloud.thumb(src).catch(() => null) || (await cloud.fetch(src).catch(() => null))?.blob; if (got) small320.set(src, got); }
  return small320.get(src);
}
const shelf = boardsPage($('boardList'), {
  boards: () => boards, current: () => board, shown: () => pageOpen() === 'boards', imageOf, readable,
  open(b) { openPage(''); if (b !== board) show(b); },
  create(name) { let n = 1; while (boards.some(b => b.name === `Board ${n}`)) n++; openPage(''); newBoard(name || `Board ${n}`); },
  rename: renameBoard, remove: deleteBoard,
});
function renameBoard(b, name) {
  name = name.trim(); if (!name || name === b.name || !boards.includes(b)) return;
  b.name = name; delete b.sample; b.at = Date.now(); byName(); listBoards(); persist(b); cloud?.push();
}
async function deleteBoard(b) {
  if (!boards.includes(b)) return;
  await cloud?.remove(b.id); await forget(b.id);
}
const byName = () => boards.sort((a, b) => a.name.localeCompare(b.name, undefined, {numeric: true}));
function newBoard(name, items = [], extra) { const b = {id: uid(), name, items, at: Date.now(), ...extra}; boards.push(b); byName(); show(b); save(); return b; }
async function sampleBoard() {
  const items = await Promise.all(firstBoard.map(async ({name, x, y}) => { const s = await sample(name); return {...setTags(await keepImage(s.blob, s.w, false), s.tags), h: s.h, x, y, title: name}; }));
  return newBoard('Sample board', items, {sample: SEED});
}
/** Everything that comes from outside passes through here before it touches the page. */
function clean(i) {
  const num = (v, a, b) => { if (!Number.isFinite(v)) throw 0; return clamp(v, a, b); }, hex = v => /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : '#888888';
  try {
    const o = {id: String(i.id), type: i.type, x: num(i.x, -1e6, 1e6), y: num(i.y, -1e6, 1e6), w: num(i.w, 4, 2e4), h: num(i.h, 4, 2e4)};
    if (typeof i.group === 'string' && i.group) o.group = i.group.slice(0, 60);
    setTags(o, i.tags); if (Array.isArray(i.auto)) o.auto = cleanTags(i.auto); if (i.named) o.named = true;
    if (i.type !== 'note' && typeof i.about === 'string' && i.about.trim()) o.about = i.about.trim().slice(0, 5000);
    if (i.type === 'image') {
      Object.assign(o, {src: String(i.src), r: num(i.r, .01, 100)});
      if (Array.isArray(i.pal)) o.pal = i.pal.slice(0, 12).map(c => ({hex: hex(c.hex), w: num(c.w, 0, 1e9)}));
      for (const k of ['gray', 'flip']) if (typeof i[k] === 'boolean') o[k] = i[k];
      for (const k of ['title', 'credit']) if (typeof i[k] === 'string') o[k] = i[k].slice(0, 200);
      if (/^https?:\/\//.test(i.from) && URL.canParse(i.from)) o.from = String(i.from).slice(0, 2000);
    } else if (i.type === 'pin') { if (!/^\d{5,25}$/.test(i.pin)) return null; o.pin = String(i.pin); if (i.r) o.r = num(i.r, .01, 100); o.from = `https://www.pinterest.com/pin/${o.pin}/`; }
    else if (i.type === 'figma') { if (!isFigma(i)) return null; Object.assign(o, {kind: i.kind, key: i.key}); if (i.node) o.node = i.node; if (typeof i.title === 'string') o.title = i.title.slice(0, 200); o.from = pageOf(o); }
    else if (i.type === 'color') o.hex = hex(i.hex);
    else if (i.type === 'note' || i.type === 'type') {
      o.text = String(i.text ?? '').slice(0, 5000); o.hex = hex(i.hex); if (i.type === 'note') { if (isHex(i.ink)) o.ink = i.ink.toLowerCase(); if (isPx(i.px)) o.px = i.px; if (i.base) o.base = num(i.base, 4, 2e4); }
      if (i.type === 'type') { o.font = String(i.font || 'Geist').replace(/["\\\n]/g, '').slice(0, 60); o.size = num(i.size, 4, 2000); if (i.head) o.head = true; }
    } else return null;
    return o;
  } catch { return null; }
}

/* ---------- Signing in and saving online ---------- */
let wanted = '';
const readHash = () => { const m = location.hash.match(/^#board=([0-9a-f-]{36})$/); if (m) { wanted = m[1]; history.replaceState(null, '', location.pathname + location.search); } return !!m; };
/** Opens the board a link asked for, once it is here. */
function openWanted(last) {
  const b = wanted && boards.find(x => x.id === wanted);
  if (b) { wanted = ''; if (b !== board) show(b); return true; }
  if (!wanted || !last) return;
  if (user) { wanted = ''; toast('That board isn’t in this account.'); } else { toast('Sign in to open that board.'); openDialog(); }
}
/** Takes a board off this device without touching the online copy. */
async function forget(id) {
  const b = boards.find(x => x.id === id); if (!b) return;
  if (b === board) { if (focus) closeFocus(); clearTimeout(saveT); saveT = 0; clearTimeout(viewT); }
  boards = boards.filter(x => x !== b); await store.del('boards', id);
  if (b === board) { if (boards.length) show(boards[0]); else newBoard('Board 1'); } listBoards();
}
const forgetAccount = async () => { for (const b of await store.all('bases')) { await forget(b.id); await store.del('bases', b.id); } };
async function signedIn(client, who, fresh) {
  user = who; db = client;
  let was = null; try { was = localStorage.getItem('mudbard-user'); localStorage.setItem('mudbard-user', who.id); } catch {}
  if (was && was !== who.id) { linked.stop(); await forgetAccount(); org.forget(); }
  account(); linked.start(client);
  let live = false; const came = [];
  cloud = sync(client, who.id, {
    boards: () => boards, clean, cleanConfig,
    async set(b) { boards = boards.filter(x => x.id !== b.id); boards.push(b); came.push(b); byName(); listBoards(); await persist(b); if (live && !openWanted()) toast(`New board: “${b.name}”.`, {label: 'Open', run: () => { openPage(''); show(b); }}); },
    async drop(id) { const b = boards.find(x => x.id === id); await forget(id); if (b && live) toast(`“${b.name}” was deleted on another device.`); },
    took(b, {put, del}, z) {
      let fresh = 0;
      for (const n of put) { const i = b.items.find(x => x.id === n.id); if (i) { for (const k of Object.keys(i)) if (!(k in n)) delete i[k]; Object.assign(i, n); } else { if (live && n.type === 'color') alsoAsked(n, [{hex: n.hex, w: 1}]); b.items.push(n); fresh++; } }
      if (b === board && focus && del.includes(focus.it.id)) closeFocus();
      b.items = b.items.filter(i => !del.includes(i.id)).map((i, n) => [z(i.id), n, i]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(x => x[2]);
      const fitted = takeIn(b); listBoards(); if (b !== board) { if (fitted) cloud?.push(); return void persist(b); }
      fold(b, put, del); for (const id of del) sel.delete(id); if (focus && !focus.edited) focus.before = snap();
      nameColors(b); persist(b); render(); finishImages(b); cloud?.push();
      if (fresh && live) toast(fresh > 1 ? `${fresh} new things on this board.` : 'Something new on this board.', focus ? null : {label: 'Show all', run: () => fit()});
    },
    /** Configurations that came from online, and which one the board is in, if that changed there. */
    tookConfigs(b, {put, del, config}) {
      const ids = new Set([...put.map(c => c.id), ...del]); if (ids.size) eachSetup(b, l => [...l.filter(c => !ids.has(c.id)), ...put]);
      if (config !== undefined) b.config = config; persist(b); if (b === board) render();
    },
    async first(count) { const s = boards.find(b => b.sample); if (s && count) await forget(s.id); else if (s) delete s.sample; live = true; },
    stuck: m => toast(m),
  });
  await cloud.start(); if (openWanted(true) || !fresh) return;
  // Just signed in: show that it worked by opening their newest online board, not whatever was here before.
  if (came.length && board !== came.at(-1)) show(came.at(-1));
  toast(boards.length > 1 ? 'You’re signed in. Open the menu for My boards.' : 'You’re signed in. This board is saved online now.');
}
/** While a connected AI app still comes by, the button says so. It opens the steps either way, and the list of apps to disconnect. */
const linked = linkedApps(added => {
  account(); if (!added) return;
  if ($('dlg').open) $('dlg').close();
  toast(`${added} is connected.`);
});
const listed = names => names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
function lastSeen(at) {
  if (!at) return 'Allowed to use your boards';
  const day = t => new Date(t).setHours(0, 0, 0, 0), ago = Math.round((day(Date.now()) - day(at)) / 864e5);
  return `Last active ${ago < 1 ? 'today' : ago < 2 ? 'yesterday' : `on ${new Date(at).toLocaleDateString('en-US', {month: 'long', day: 'numeric', ...(new Date(at).getFullYear() !== new Date().getFullYear() && {year: 'numeric'})})}`}`;
}
function account() {
  const apps = linked.list(), now = apps.filter(a => a.on).map(a => a.name);
  $('connectApp').textContent = apps.length ? 'Manage' : 'Connect';
  $('appNote').textContent = now.length ? `${listed(now)} ${now.length > 1 ? 'are' : 'is'} connected.` : apps.length ? `${listed(apps.map(a => a.name))} ${apps.length > 1 ? 'haven’t' : 'hasn’t'} been active lately.` : 'Let Claude, ChatGPT or another app sort your boards with you.';
  $('connect').textContent = now.length ? 'Connected' : user ? 'Connect AI' : 'Sign in';
  $('useWith').textContent = apps.length ? 'To connect another app, use the same address.' : 'Use Müdbard with the AI app you already have. Every app takes the same address.';
  $('mine').hidden = !apps.length;
  $('mineList').replaceChildren(...apps.map(a => {
    const li = el('li'), say = el('div'), off = btn('plain', 'Disconnect', async () => {
      off.disabled = true;
      try { await linked.remove(a.name); $('gone').textContent = `${a.name} is disconnected. It can take up to an hour to lose access.`; $('dlgTitle').focus(); }
      catch (e) { console.warn(e); off.disabled = false; $('gone').textContent = 'That didn’t work. Check your connection and try again.'; }
    });
    off.setAttribute('aria-label', `Disconnect ${a.name}`); say.append(el('b', '', a.name), el('span', '', lastSeen(a.seen))); li.append(say, off); return li;
  }));
  $('signedOut').hidden = $('keep').hidden = $('signIn').hidden = !!user; $('signedIn').hidden = $('signOut').hidden = $('leaveRow').hidden = !user; $('address').textContent = CONNECTOR;
  $('whoTitle').textContent = user ? user.email || 'Signed in' : 'Not signed in'; $('who').textContent = user ? 'Your boards are saved online.' : 'Your boards are saved in this browser only.';
}
// Google can only send people back to addresses on Supabase's list: the public page, and this one local address.
const LOCAL = 'http://127.0.0.1:8000', preview = ['127.0.0.1', 'localhost'].includes(location.hostname) && location.origin !== LOCAL && !API.startsWith('http://127.');
$('google').disabled = preview; $('here').hidden = !preview;
/** Opens a window with nothing else left open behind it. */
function openWindow(d) { drawer(''); if ($('nav').classList.contains('open')) $('toggle').click(); if (!d.open) d.showModal(); }
function openDialog(title = user ? 'Connect AI' : 'Sign in') { $('dlgTitle').textContent = title; $('gone').textContent = ''; openWindow($('dlg')); if (user) linked.watch(true); }
$('dlg').addEventListener('close', () => linked.watch(false));
connectSteps($('apps'), $('howto'));
$('connect').onclick = $('connectApp').onclick = $('signIn').onclick = () => openDialog();
$('settings').onclick = () => openPage('settings');
$('myBoards').onclick = () => openPage('boards');
onPage('boards', () => shelf.draw(true));
$('keep').onclick = () => openDialog();
for (const d of [$('dlg'), $('mac')]) d.onclick = e => { if (e.target === d || e.target.closest('.x')) d.close(); };
offerApp(() => openWindow($('mac')));
$('google').onclick = async () => {
  $('google').disabled = true; flush(); if (wanted) try { sessionStorage.setItem('mudbard-wanted', wanted); } catch {}
  try { const {error} = await (await supabase()).auth.signInWithOAuth({provider: 'google', options: {redirectTo: location.origin + location.pathname}}); if (error) throw error; }
  catch { $('google').disabled = false; $('dlg').close(); toast('Signing in didn’t start. Check your connection and try again.'); }
};
$('signOut').onclick = async () => {
  if (focus) closeFocus(); flush(); $('signOut').disabled = true;
  const safe = await cloud?.flush(); $('signOut').disabled = false;
  if (safe === false) return toast('Some changes aren’t saved online yet. Check your connection, then sign out again.');
  await cloud?.stop(); const client = db; cloud = user = db = null; await client?.auth.signOut({scope: 'local'});
  linked.stop(); await forgetAccount(); org.forget(); try { localStorage.removeItem('mudbard-user'); } catch {}
  $('google').disabled = preview; account(); toast('Signed out. Your boards are in your account.');
};
/** Deleting the account. Nothing here is cleared until the server says the account is gone. */
let leaving = false;
$('leave').onclick = () => {
  const n = boards.filter(b => !b.sample).length;
  $('leaveWhat').textContent = `This deletes ${user.email || 'your account'}${n ? `, ${n > 1 ? `all ${n} boards` : 'your board'} and everything on ${n > 1 ? 'them' : 'it'}` : ''}.`;
  $('leaveSaid').hidden = true; openWindow($('leaveDlg'));
};
$('leaveNo').onclick = () => $('leaveDlg').close();
$('leaveDlg').onclick = e => { if (!leaving && (e.target === $('leaveDlg') || e.target.closest('.x'))) $('leaveDlg').close(); };
$('leaveDlg').addEventListener('cancel', e => { if (leaving) e.preventDefault(); });
$('leaveYes').onclick = async () => {
  if (leaving || !user) return;
  const client = db, who = user, busy = on => { leaving = on; $('leaveYes').disabled = $('leaveNo').disabled = on; $('leaveYes').textContent = on ? 'Deleting…' : 'Delete my account'; };
  busy(true); $('leaveSaid').hidden = true; if (focus) closeFocus(); flush();
  await cloud?.stop(); // nothing may be sent while things are being deleted
  try { await deleteAccount(client, who.id); }
  catch (e) {
    console.warn('Müdbard delete account', e); busy(false);
    $('leaveSaid').textContent = 'Your account couldn’t be deleted. Check your connection and try again. If you’d rather keep it, reload the page.'; $('leaveSaid').hidden = false; return;
  }
  cloud = user = db = null; await client.auth.signOut({scope: 'local'}).catch(() => {});
  // Every board was the account's, also one that hadn't been sent yet. The pictures and what was worked out about them go too.
  linked.stop(); await forgetAccount(); for (const b of [...boards]) if (!b.sample && b !== board) await forget(b.id); if (!board.sample && board.items.length) await forget(board.id);
  for (const f of await store.all('blobs')) await store.del('blobs', f.id); see.prune(new Set());
  org.forget(); try { localStorage.removeItem('mudbard-user'); } catch {}
  busy(false); $('leaveDlg').close(); $('google').disabled = preview; account(); openPage(''); toast('Your account is deleted.', null, 4000);
};
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(CONNECTOR); $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy'; }, 2000); } catch { getSelection().selectAllChildren($('address')); } };
addEventListener('hashchange', () => { if (readHash()) openWanted(true); });
async function resume() {
  const q = new URLSearchParams(location.search), back = q.has('code'), h = new URLSearchParams(location.hash.slice(1)), no = q.get('error_description') || h.get('error_description');
  if (no) { history.replaceState(null, '', location.pathname); console.warn('Müdbard sign-in', no); toast((q.get('error') || h.get('error')) === 'access_denied' ? 'Signing in was cancelled.' : 'Signing in didn’t work. Try again.'); }
  try { const w = sessionStorage.getItem('mudbard-wanted'); if (w) { wanted ||= w; sessionStorage.removeItem('mudbard-wanted'); } } catch {}
  let had = false; try { had = Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k)); } catch {}
  if (!had && !back) { linked.stop(); account(); return void openWanted(true); }
  try {
    const client = await supabase(), {data} = await client.auth.getSession();
    if (back) history.replaceState(null, '', location.pathname);
    if (data.session) await signedIn(client, data.session.user, back); else { linked.stop(); account(); if (back) toast('Signing in didn’t work. Try again.'); openWanted(true); }
  } catch (e) { console.warn(e); toast('Your online boards can’t be reached right now. Changes stay in this browser until they can.'); }
}

/* ---------- Toast ---------- */
let toastT = 0;
function hideToast() { clearTimeout(toastT); $('toast').hidden = true; }
function toast(msg, action, least = 2000) {
  const t = $('toast'); t.replaceChildren(el('span', '', msg)); t.classList.toggle('up', !!opened());
  if (action) t.append(btn('', action.label, () => { hideToast(); action.run(); }));
  t.hidden = false; clearTimeout(toastT);
  // Gone about as soon as it is read, with a little longer to reach a button. It waits while the pointer is on it.
  const read = msg.length * 45, go = () => { clearTimeout(toastT); toastT = setTimeout(hideToast, action ? clamp(read + 2500, 4000, 6000) : Math.max(least, Math.min(read, 4500))); };
  t.onpointerenter = () => clearTimeout(toastT); t.onpointerleave = go; go();
}

/* ---------- Start ---------- */
addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
await store.open();
boards = await store.all('boards').catch(() => []);
for (const b of boards.filter(b => b.sample && b.sample !== SEED)) { boards = boards.filter(x => x !== b); await store.del('boards', b.id); } // an older sample nobody touched
byName(); readHash(); account();
let last = null, seen = false; try { last = localStorage.getItem('mudbard'); seen = +localStorage.getItem('mudbard-seed') >= SEED; } catch {}
if (boards.length && (seen || localStorage.getItem('mudbard-user'))) show(boards.find(b => b.id === last) || boards[0]); else await sampleBoard();
try { localStorage.setItem('mudbard-seed', SEED); } catch {}
if (!store.persistent) toast('This browser isn’t saving boards, so they’ll be gone when you close the page.');
store.sweep().catch(() => {}); see.prune(new Set(boards.flatMap(b => b.items.map(i => i.src).filter(Boolean))));
startPages(() => { zenMode(false); if (focus) closeFocus(true); stopAct(true); drawer(''); hideToast(); if ($('nav').classList.contains('open')) $('toggle').click(); for (const d of document.querySelectorAll('dialog[open]')) d.close(); });
resume();
