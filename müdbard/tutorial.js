// The tutorial's moving parts: where you are in the contents, enlarging pictures, copying, and the small boards to try.
// The art comes from samples.js and the snapping from snap.js, so both behave as they do on the board.
import {sample, tagsOf} from './samples.js';
import {holding, targets, nudge, guides} from './snap.js';
import {connectSteps} from './apps.js';
import {CONNECTOR} from './online/config.js';

const $ = id => document.getElementById(id), all = (s, from = document) => [...from.querySelectorAll(s)];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (text, run) => { const b = el('button', '', text); b.type = 'button'; b.onclick = run; return b; };

/* ---------- Contents ---------- */
const toc = $('toc'), links = new Map(all('a', toc).map(a => [a.hash.slice(1), a])), parts = all('main section');
let here = null, due = 0;
function follow() {
  due = 0; const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
  const now = links.get((end ? parts.at(-1) : parts.findLast(s => s.getBoundingClientRect().top < innerHeight * .3))?.id); if (now === here) return;
  here?.removeAttribute('aria-current'); here = now; if (!now) return;
  now.setAttribute('aria-current', 'location');
  const a = now.getBoundingClientRect(), b = toc.getBoundingClientRect(); if (a.top < b.top || a.bottom > b.bottom) toc.scrollTop += a.top - b.top - b.height / 2;
}
addEventListener('scroll', () => { due ||= requestAnimationFrame(follow); }, {passive: true}); addEventListener('resize', follow); follow();
const list = open => { toc.classList.toggle('open', open); $('contents').setAttribute('aria-expanded', open); };
$('contents').onclick = () => list(!toc.classList.contains('open'));
toc.onclick = e => { if (e.target.closest('a')) list(false); };
addEventListener('keydown', e => { if (e.key === 'Escape' && toc.classList.contains('open')) { list(false); $('contents').focus(); } });

/* ---------- Connecting an AI app: the same steps as on the board ---------- */
connectSteps($('apps'), $('howto')); $('address').textContent = $('copyAddress').dataset.copy = CONNECTOR;

/* ---------- Enlarging and copying ---------- */
const zoom = $('zoom'), shown = zoom.querySelector('img');
for (const b of all('.big')) b.onclick = () => {
  const i = all('img', b).find(i => getComputedStyle(i).display !== 'none'); shown.width = i.getAttribute('width') * 1.5; shown.removeAttribute('height'); shown.src = i.src; shown.alt = i.alt; zoom.showModal();
};
zoom.onclick = () => zoom.close();
for (const b of all('[data-copy]')) b.onclick = async () => {
  try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 2000); }
  catch { getSelection().selectAllChildren(b.previousElementSibling); }
};

/* ---------- Art ---------- */
async function paint(canvas, name) {
  const i = await createImageBitmap((await sample(name)).blob); canvas.width = i.width; canvas.height = i.height; canvas.getContext('2d').drawImage(i, 0, 0);
}
const art = name => { const c = el('canvas'); paint(c, name); return c; };

/* ---------- A small board. Positions are out of WIDE across. ---------- */
const WIDE = 600;
function mini(root, high, items, moved = () => {}) {
  root.style.aspectRatio = `${WIDE}/${high}`;
  const lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); lines.setAttribute('viewBox', `0 0 ${WIDE} ${high}`); lines.innerHTML = '<path/><path/>';
  const z = () => root.clientWidth / WIDE || 1, none = new Set();
  const draw = () => { for (const i of items) Object.assign(i.e.style, {width: i.w * z() + 'px', height: i.h * z() + 'px', transform: `translate(${i.x * z()}px,${i.y * z()}px)`}); };
  const guide = g => { lines.children[0].setAttribute('d', g ? g.gaps.map(b => `M${b.x} ${b.y}H${b.X}V${b.Y}H${b.x}Z`).join('') : ''); lines.children[1].setAttribute('d', g ? g.lines.map(l => `M${l[0]} ${l[1]}L${l[2]} ${l[3]}`).join('') : ''); };
  const keep = i => { i.x = Math.min(WIDE - i.w, Math.max(0, i.x)); i.y = Math.min(high - i.h, Math.max(0, i.y)); };
  for (const i of items) {
    i.id = i.name; i.e = btn(null); i.e.setAttribute('aria-label', `Move the ${i.name} tile. Drag it, or use the arrow keys`); i.e.append(art(i.name)); root.append(i.e);
    i.e.onpointerdown = e => {
      if (e.button) return; root.classList.remove('glide'); i.e.setPointerCapture(e.pointerId); root.insertBefore(i.e, lines); const from = {x: i.x, y: i.y, sx: e.clientX, sy: e.clientY};
      i.e.onpointermove = e => {
        i.x = Math.round(from.x + (e.clientX - from.sx) / z()); i.y = Math.round(from.y + (e.clientY - from.sy) / z()); keep(i); guide();
        if (!e.metaKey && !e.ctrlKey) { const near = targets(items.filter(o => o !== i), holding([i], none), false, none), d = nudge(holding([i], none), near, z()); i.x = Math.round(i.x + d.x); i.y = Math.round(i.y + d.y); keep(i); guide(guides(holding([i], none), near)); }
        draw(); moved();
      };
      i.e.onpointerup = i.e.onpointercancel = () => { i.e.onpointermove = i.e.onpointerup = i.e.onpointercancel = null; guide(); };
    };
    i.e.onkeydown = e => { const d = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[e.key]; if (!d) return; e.preventDefault(); const n = e.shiftKey ? 10 : 1; i.x += d[0] * n; i.y += d[1] * n; keep(i); draw(); moved(); };
  }
  root.append(lines); new ResizeObserver(draw).observe(root); return {draw, glide() { root.classList.add('glide'); draw(); }};
}

/* ---------- Things to try. Built as they come near, since the art takes a moment to draw. ---------- */
const TRY = {
  trySnap(root) {
    mini(root.querySelector('.mini'), 330, [{name: 'halves', x: 60, y: 60, w: 130, h: 130}, {name: 'poster', x: 420, y: 40, w: 120, h: 160}, {name: 'clover', x: 236, y: 172, w: 130, h: 130}]);
  },
  tryFilter(root) {
    const names = ['sprout', 'bot', 'clover', 'halves', 'rover', 'sunset', 'poster', 'cove'], row = root.querySelector('.pickrow'), wall = root.querySelector('.wall'), on = new Set(['Friendly']); let any = false;
    const tiles = names.map(n => { const d = el('div'); d.title = tagsOf(n).join(', '); d.append(art(n)); wall.append(d); return {n, d}; });
    const tags = ['Friendly', 'Bright', 'Robotics', 'Illustration', 'Landscape'].map(t => btn(t, () => { on.has(t) ? on.delete(t) : on.add(t); draw(); })), modes = [btn('Has all', () => { any = false; draw(); }), btn('Has any', () => { any = true; draw(); })];
    row.append(...tags, el('i'), ...modes);
    function draw() {
      let n = 0; for (const t of tiles) { const hit = !on.size || [...on][any ? 'some' : 'every'](x => tagsOf(t.n).includes(x)); t.d.classList.toggle('dim', !hit); n += hit; }
      for (const b of tags) b.setAttribute('aria-pressed', on.has(b.textContent)); modes.forEach((b, i) => b.setAttribute('aria-pressed', !!i === any));
      root.querySelector('.count').textContent = `${n} of ${tiles.length} things`;
    }
    draw();
  },
  tryConfig(root) {
    const items = [['pip', 180, 86], ['bot', 120, 120], ['clover', 120, 120], ['halves', 120, 120], ['dunes', 180, 116]].map(([name, w, h]) => ({name, w, h, x: 0, y: 0}));
    const saved = {'By kind': [[30, 30], [30, 126], [240, 30], [240, 160], [390, 30]], 'For the pitch': [[210, 30], [30, 176], [160, 176], [290, 176], [420, 176]]};
    const row = root.querySelector('.pickrow'), bar = root.querySelector('.bar'), picks = Object.keys(saved).map(n => btn(n, () => use(n))); let now = '', board;
    const differs = () => items.some((i, k) => i.x !== saved[now][k][0] || i.y !== saved[now][k][1]);
    const look = () => { bar.hidden = !differs(); bar.firstChild.textContent = `“${now}” has changed`; for (const b of picks) b.setAttribute('aria-pressed', b.textContent === now); };
    function use(n) { now = n; items.forEach((i, k) => { [i.x, i.y] = saved[n][k]; }); board.glide(); look(); }
    row.append(...picks); bar.append(el('span'), btn('Reset', () => use(now)), btn('Update', () => { saved[now] = items.map(i => [i.x, i.y]); look(); }));
    board = mini(root.querySelector('.mini'), 330, items, look); use('By kind');
  },
};
const seen = new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting) { seen.unobserve(e.target); (TRY[e.target.id] || (() => paint(e.target, e.target.dataset.art)))(e.target); } }, {rootMargin: '600px'});
for (const e of all('.try,canvas[data-art]')) seen.observe(e);
