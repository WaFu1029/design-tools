// The My boards page: a card for each board with a small picture of it, and one to start a new board.
import {drawPreview} from './previews.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (cls, text, run) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = run; return b; };
const icon = (label, path, run) => { const x = btn('icon', '', run); x.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${path}"/></svg>`; x.title = label; return x; };
const PEN = 'M3.5 16.500l.8-3.600L13.200 4a1.500 1.500 0 0 1 2.100 0l.7.7a1.500 1.500 0 0 1 0 2.100L7.100 15.700zM11.700 5.500l2.800 2.800', BIN = 'M3.500 5.500h13M8 5.500V3.500h4v2M5 5.500l.7 11h8.600l.7-11M8.500 8.500v5M11.500 8.500v5';
const things = b => b.items.length === 1 ? '1 thing' : `${b.items.length} things`;

/**
 * page: {boards(), current(), shown(), open(board), create(name), rename(board, name), remove(board), imageOf(src), readable(hex)}
 * Returns {draw}. It's cheap to call after any change, and does nothing while the page is closed. Call draw(true) as it opens.
 */
export function boardsPage(list, page) {
  const cards = new Map(); let edit = null; // the one card, or 'new', that is a name field or a question right now
  const near = new IntersectionObserver(l => { for (const e of l) { const c = cards.get(e.target.dataset.id); if (c) { c.near = e.isIntersecting; paint(c); } } }, {rootMargin: '400px'});

  /* The pictures, one board at a time. A board is drawn again only when something on it, or the theme, has changed. */
  let line = Promise.resolve();
  function paint(c) {
    if (!c.near || c.waiting || !page.shown()) return; c.waiting = true;
    line = line.then(async () => {
      c.waiting = false; const b = page.boards().find(b => b.id === c.id); if (!b || !page.shown()) return;
      const root = document.documentElement, theme = root.dataset.theme + root.style.getPropertyValue('--ground'), key = theme + JSON.stringify(b.items); if (c.key === key) return;
      const css = getComputedStyle(document.documentElement), color = n => css.getPropertyValue(n).trim(), ink = color('--ink');
      const whole = await drawPreview(c.canvas, b.items, {imageOf: page.imageOf, readable: hex => page.readable(hex).startsWith('var') ? ink : hex, colors: {field: color('--field'), press: color('--press'), ink}});
      c.key = whole ? key : '';
    }).catch(e => console.warn('Müdbard preview', e));
  }

  function form(value, label, ok, run) {
    const f = el('form'), x = el('input'), go = btn('main', ok); go.type = 'submit'; x.value = value; x.maxLength = 80; x.autocomplete = 'off'; x.setAttribute('aria-label', label);
    f.onsubmit = e => { e.preventDefault(); run(x.value); }; f.append(x, go, btn('quiet', 'Cancel', stop)); return f;
  }
  function start(id, kind) { edit = {id, kind}; draw(); const c = id ? cards.get(id).li : fresh, x = c.querySelector(kind === 'delete' ? '.quiet' : 'input'); x.focus(); x.select?.(); }
  function stop() { const id = edit?.id; edit = null; draw(); (id ? cards.get(id)?.li : fresh)?.querySelector('.open').focus(); }

  function card(id) {
    const li = el('li'), canvas = el('canvas'), c = {id, li, canvas, key: '', near: false, waiting: false, was: ''}, find = () => page.boards().find(b => b.id === id);
    li.dataset.id = id; canvas.width = 800; canvas.height = 600; canvas.setAttribute('aria-hidden', 'true');
    c.open = btn('open', '', () => { const b = find(); if (b) page.open(b); }); c.empty = el('span', 'none', 'Nothing here yet'); c.name = el('b'); c.count = el('span', 'count');
    const view = el('span', 'view'), words = el('span', 'words'); view.append(canvas, c.empty); words.append(c.name, c.count); c.open.append(view, words);
    c.pen = icon('Rename', PEN, () => start(id, 'name')); c.bin = icon('Delete', BIN, () => start(id, 'delete')); c.tools = el('div', 'tools'); c.tools.append(c.pen, c.bin);
    li.append(c.open, c.tools); near.observe(li); cards.set(id, c); return c;
  }
  const fresh = el('li', 'fresh'), plus = btn('open', '', () => start(null, 'new')), sign = el('span', 'view', '+'), word = el('span', 'words'); sign.setAttribute('aria-hidden', 'true'); word.append(el('b', '', 'New board')); plus.append(sign, word); fresh.append(plus);

  /** Swaps a card's name for a field or a question, and back. */
  function mode(li, kind, make) { if ((li.dataset.mode || '') === (kind || '')) return; li.querySelector('.edit')?.remove(); if (kind) { const e = el('div', 'edit'); e.append(...make()); li.append(e); li.dataset.mode = kind; } else delete li.dataset.mode; }
  function draw(opening) {
    if (opening) edit = null; else if (!page.shown()) return;
    const boards = page.boards(), ids = new Set(boards.map(b => b.id)); if (edit?.id && !ids.has(edit.id)) edit = null;
    for (const [id, c] of cards) if (!ids.has(id)) { near.unobserve(c.li); c.li.remove(); cards.delete(id); }
    const order = [fresh, ...boards.map(b => {
      const c = cards.get(b.id) || card(b.id), kind = edit?.id === b.id && edit.kind;
      c.name.textContent = b.name; c.count.textContent = things(b); c.empty.hidden = !!b.items.length; c.open.setAttribute('aria-current', b === page.current());
      c.pen.setAttribute('aria-label', `Rename ${b.name}`); c.bin.setAttribute('aria-label', `Delete ${b.name}`);
      mode(c.li, kind, () => kind === 'name' ? [form(b.name, `New name for ${b.name}`, 'Save', v => { page.rename(b, v); stop(); })]
        : [el('p', '', `Delete “${b.name}”${b.items.length ? ` and the ${things(b)} on it` : ''}? This can’t be undone.`), btn('main', 'Delete', async () => { edit = null; await page.remove(b); draw(); plus.focus(); }), btn('quiet', 'Cancel', stop)]);
      paint(c); return c.li;
    })];
    mode(fresh, edit?.kind === 'new' && 'new', () => [form('', 'Name of the new board', 'Create', v => { edit = null; page.create(v.trim()); })]);
    order.forEach((li, n) => { if (list.children[n] !== li) list.insertBefore(li, list.children[n] || null); });
  }
  list.addEventListener('keydown', e => { if (e.key === 'Escape' && edit) { e.preventDefault(); e.stopPropagation(); stop(); } });
  return {draw};
}
