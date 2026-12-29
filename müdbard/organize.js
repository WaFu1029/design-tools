// The organizer: a panel that lists a board's groups and tags, filters by them and manages them, and the two menus
// that tag or group whatever is selected.
import {MAX, LONG, low, tidyGroup, hasTag, tagsOn, groupsOn, swapTag, join, leave, renameGroup, ungroup, tidy} from './groups.js';
import {judge, asked, request} from './everywhere.js';
import * as see from './see.js';
import {looksOf, shownTags, autoGroups, showing} from './auto.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (cls, text, run) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = run; return b; };
const things = n => `${n} ${n === 1 ? 'thing' : 'things'}`;

/** Tags someone made themselves stay in the list even when nothing has them. Kept in this browser. */
const made = {
  get list() { try { const l = JSON.parse(localStorage.getItem('mudbard-tags')); return Array.isArray(l) ? l.filter(t => typeof t === 'string') : []; } catch { return []; } },
  set list(l) { try { localStorage.setItem('mudbard-tags', JSON.stringify(l.slice(0, 500))); } catch {} },
  add(t) { if (!this.list.some(x => low(x) === low(t))) this.list = [...this.list, t]; },
  swap(from, to) { if (this.list.some(x => low(x) === low(from))) this.list = swapTag(this.list, from, to); },
  clear() { try { localStorage.removeItem('mudbard-tags'); } catch {} },
};

/**
 * page: {board(), boards(), sel, uid, spot, cleanTags, setTags, changed(), change(run), retag(edit, was), everywhere(tag, by, was, busy), give(tag, ids), pictureOf(src), urlFor(src), signedIn(), connect(), toast, undo, open(board), look(items, all), center(), close(which), write(group, text, first), show(item)}
 * look moves the view when none of the items can be seen, or with `all`, when any of them can't.
 * write puts a note on a group, with `first` for the first letter since the field was entered, and show opens a thing or a group.
 * change runs an edit of this board as one undo step, and retag does the same for tags on every board.
 */
export function organizer(page) {
  const panel = $('panel'), find = $('findTag'), list = $('lists');
  const blank = () => ({tags: new Set(), none: false, group: null, auto: null, any: false}); // group: null is any, '' is things in no group. auto: an automatic group's name
  let on = blank(), edit = null, drawn = '', autos = [], ask = '', hunt = null; // ask: the tag an AI app is needed for. hunt: the word pictures are being suggested for
  const items = () => page.board().items, open = () => !panel.hidden;
  const active = () => on.tags.size > 0 || on.none || on.group !== null || on.auto !== null;
  /** Works out the automatic groups again, and lets go of one that is gone. */
  const sort = () => { autos = showing.groups ? autoGroups(items()) : []; if (on.auto !== null && !autos.some(g => g.name === on.auto)) on.auto = null; };
  /** Whether the filter lets an item through. A heading shows with any of its things. */
  const passes = i => (on.group === null || (i.group || '') === on.group) && (on.auto === null || autos.find(g => g.name === on.auto)?.ids.has(i.id)) && (!on.none || !shownTags(i).length) && (!on.tags.size || [...on.tags][on.any ? 'some' : 'every'](t => hasTag(i, t)));
  function shown() {
    if (on.auto !== null) sort();
    if (!active()) return null;
    const ids = new Set(), groups = new Set();
    for (const i of items()) if (!i.head && passes(i)) { ids.add(i.id); if (i.group) groups.add(i.group); }
    if (on.group) groups.add(on.group);
    for (const i of items()) if (i.head && groups.has(i.group)) ids.add(i.id);
    return ids;
  }
  const count = () => items().filter(i => !i.head && passes(i)).length;

  /* ---------- Changing things ---------- */
  const undoable = {label: 'Undo', run: page.undo};
  function renameTag(from, name) {
    const to = page.cleanTags([name])[0]; if (!to || to === from) return;
    const there = low(to) !== low(from) && allTags().some(t => low(t.name) === low(to));
    const was = asked.list; asked.move(from, to, there); const n = page.retag(tags => swapTag(tags, from, to), was); made.swap(from, to);
    if (on.tags.delete(low(from))) on.tags.add(low(to));
    page.changed(); page.toast(there ? `“${from}” merged into “${to}” on ${things(n)}.` : `“${from}” is now “${to}”.`, n ? undoable : null);
  }
  function deleteTag(name) {
    const was = asked.list; asked.drop(name); const n = page.retag(tags => swapTag(tags, name), was); made.swap(name); on.tags.delete(low(name));
    page.changed(); page.toast(n ? `“${name}” taken off ${things(n)}.` : `“${name}” deleted.`, n ? undoable : null);
  }
  /** Puts a tag on everything it fits, on every board. Colors are sure enough to do that. For any other word it only suggests pictures. */
  let looking = false;
  async function everywhere(name) {
    const by = asked.of(name)?.by || name; if (!judge(by)) return void seek(name);
    if (looking) return; looking = true;
    const was = asked.list; let told = performance.now();
    try {
      asked.add(name, by); made.add(name);
      const {n, on, full, blind} = await page.everywhere(name, by, was, (k, all) => { if (performance.now() - told > 600) { told = performance.now(); page.toast(`Looking for “${name}”: ${k} of ${all}.`); } });
      page.toast([n ? `“${name}” added to ${things(n)}${on > 1 ? ` on ${on} boards` : ''}. New things that fit get it too.` : `Nothing else fits “${name}”. New things that do will get it.`,
        full && `${things(full)} already had ${MAX} tags.`, blind && `${things(blind)} couldn’t be looked at.`].filter(Boolean).join(' '), undoable);
    } finally { looking = false; draw(true); }
  }
  /* Suggesting pictures for a word. hunt: {name, at, cards, skipped, got, all, near}. at: what the box shows, one of
     'offer' (the download), 'getting', 'reading', 'cards', 'none', 'unknown' (the word) and 'broken'. */
  const skipped = new Map(); // by word: pictures someone said no to, until the page closes
  /** Every picture on every board, once each, with where it is. */
  const pictures = () => { const m = new Map(); for (const b of page.boards()) for (const i of b.items) if (i.type === 'image') { const p = m.get(i.src); p ? p.at.push({b, i}) : m.set(i.src, {id: i.src, blob: () => page.pictureOf(i.src), at: [{b, i}]}); } return m; };
  const blind = () => page.boards().reduce((n, b) => n + b.items.filter(i => i.type === 'pin' || i.type === 'figma').length, 0);
  const hasIt = (id, name) => !!pictures().get(id)?.at.some(({i}) => hasTag(i, name));
  const hasAny = name => page.boards().some(b => b.items.some(i => hasTag(i, name)));
  async function seek(name) {
    const h = hunt = {name, at: see.able ? 'reading' : 'broken', cards: [], got: 0, all: 0, near: null, first: true}; ask = ''; draw(true); refocus();
    if (!see.able) return;
    if (!await see.here()) { if (hunt === h) { h.at = 'offer'; draw(true); refocus(); } return; }
    run(h);
  }
  async function fetchIt(h) {
    h.at = 'getting'; h.got = 0; draw(true); refocus(); let told = 0;
    try { await see.download(n => { if (performance.now() - told > 200) { told = performance.now(); h.got = n / 1e6; if (hunt === h) tell(h); } }); } catch (e) { console.warn(e); if (hunt === h) { h.at = 'offline'; draw(true); refocus(); } return; }
    if (hunt === h) run(h);
  }
  async function run(h) {
    h.at = 'reading'; draw(true); refocus();
    try {
      h.word = await see.meaning(h.name); if (hunt !== h) return;
      if (!h.word) { h.at = 'unknown'; draw(true); refocus(); return; }
      const {closer} = await see.look([...pictures().values()], {busy: (n, all) => { h.got = n; h.all = all; if (hunt === h) tell(h); }, closerBusy: (n, all) => { h.near = n < all ? [n, all] : null; if (hunt === h) tell(h); }});
      closer.then(() => { h.near = null; if (hunt === h && h.at === 'none') more(h); }, () => { h.near = null; if (hunt === h) tell(h); });
      if (hunt === h) more(h);
    } catch (e) { console.warn(e); if (hunt === h) { h.at = e.message === 'Failed to fetch' || e.name === 'TypeError' ? 'offline' : 'broken'; draw(true); refocus(); } }
  }
  /** The next three. What has the tag already, or got a no, says what else is like it. */
  function more(h) {
    const all = pictures(), k = low(h.name), no = skipped.get(k) || new Set(), has = p => p.at.some(({i}) => hasTag(i, h.name)), yes = [...all.values()].filter(has).map(p => p.id);
    const free = [...all.values()].filter(p => !has(p) && !no.has(p.id) && p.at.some(({i}) => shownTags(i).length < MAX)).map(p => p.id);
    const three = see.rank(free, h.word, yes, [...no], h.first ? -Infinity : undefined).slice(0, 3); // the first three always show, however unsure
    h.unsure = h.first && !yes.length && three[0]?.score < see.SURE; h.cards = three.map(({id}) => ({id, said: ''})); if (three.length) h.first = false;
    h.at = h.cards.length ? 'cards' : 'none'; draw(true); refocus();
  }
  function say(h, card, yes) {
    const k = low(h.name), p = pictures().get(card.id);
    if (yes) { const ids = new Set(p?.at.map(({i}) => i.id)); card.said = 'yes'; page.give(h.name, ids); page.toast(`“${h.name}” added.`, undoable); }
    else { card.said = 'no'; if (!skipped.has(k)) skipped.set(k, new Set()); skipped.get(k).add(card.id); }
    if (h.cards.every(c => c.said)) return more(h);
    draw(true); refocus();
  }
  /** Says yes to every suggestion still waiting, as one undo step, and closes the box. */
  function addRest(h) {
    const all = pictures(), rest = h.cards.filter(c => !c.said), ids = new Set(rest.flatMap(c => all.get(c.id)?.at.map(({i}) => i.id) || []));
    page.give(h.name, ids); hunt = null; draw(true); find.focus(); page.toast(`“${h.name}” added to ${rest.length} ${rest.length === 1 ? 'picture' : 'pictures'}.`, undoable);
  }
  const refocus = () => { const b = list.querySelector('.byai :is(.card:not(.said) button.yes,.tools button)'); b?.focus({preventScroll: true}); };
  /** The line that counts. It changes on its own, without drawing the box again. */
  const line = h => h.at === 'getting' ? `Downloading: ${Math.round(h.got)} of ${see.SIZE} MB.` : h.at === 'reading' ? (h.all ? `Looking at your pictures: ${h.got} of ${h.all}.` : 'Getting ready to look at your pictures.') : h.near ? `Still looking closer: ${h.near[0]} of ${h.near[1]} pictures. More can turn up.` : '';
  function tell(h) { const p = list.querySelector('.count'); if (p) { p.textContent = line(h); p.hidden = !p.textContent; } }
  function hunting() {
    const h = hunt, box = el('div', 'byai'), tools = el('div', 'tools'), end = () => { hunt = null; draw(true); find.focus(); }, p = t => box.append(el('p', '', t)), count = el('p', 'count'), ai = () => { hunt = null; ask = h.name; draw(true); refocus(); };
    const said = c => c.said === 'yes' && !hasIt(c.id, h.name) ? c.said = '' : c.said; // undone since
    count.setAttribute('role', 'status'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', `Pictures that may fit ${h.name}`);
    if (h.at === 'offer') { p(`Müdbard can look through your pictures for “${h.name}”, or any other word. It needs a ${see.SIZE} MB download, once. After that it works on this device, and your pictures aren’t sent anywhere.`); tools.append(btn('', 'Download', () => fetchIt(h)), btn('', 'Use an AI app', ai)); }
    else if (h.at === 'offline') { p('The download didn’t finish. Check your connection, then try again. It carries on where it stopped.'); tools.append(btn('', 'Try again', async () => await see.here() ? run(h) : fetchIt(h)), btn('', 'Use an AI app', ai)); }
    else if (h.at === 'broken') { p('This browser can’t look through pictures by itself. An AI app can do it instead.'); tools.append(btn('', 'Use an AI app', ai)); }
    else if (h.at === 'unknown') { p(`Müdbard doesn’t know “${h.name}”. Try a more common word, or ask an AI app.`); tools.append(btn('', 'Use an AI app', ai)); }
    else if (h.at === 'none') { const b = blind(); p([h.first ? `Nothing ${skipped.get(low(h.name))?.size || hasAny(h.name) ? 'else ' : ''}seems to fit “${h.name}”.` : `That’s everything that seems to fit “${h.name}”.`, b && 'Pins and Figma frames can’t be looked at.'].filter(Boolean).join(' ')); }
    else if (h.at === 'cards') {
      p(h.unsure ? `Nothing clearly fits “${h.name}”. These come closest.` : `Does “${h.name}” fit?`); const row = el('div', 'cards'); box.append(row);
      row.append(...h.cards.map((c, n) => {
        const at = pictures().get(c.id)?.at || [], on = at.find(({b}) => b === page.board()) || at[0], card = el('div', 'card' + (said(c) ? ' said' : '')), name = on?.i.title || `Suggestion ${n + 1}`;
        const pic = btn('pic', null, () => { if (!on) return; if (on.b !== page.board()) page.open(on.b); page.show(on.i); }); pic.setAttribute('aria-label', `Open ${name}`); pic.title = on && on.b !== page.board() ? `On ${on.b.name}` : 'Open'; pic.dataset.k = `pic:${c.id}`;
        const img = el('img'); img.alt = ''; img.draggable = false; pic.append(img); page.urlFor(c.id).then(u => { if (u) img.src = u; }); card.append(pic);
        if (c.said) card.append(el('span', 'verdict', c.said === 'yes' ? 'Added' : 'Skipped'));
        else { const y = btn('yes', 'Add', () => say(h, c, true)), x = btn('', 'Skip', () => say(h, c, false)); y.setAttribute('aria-label', `Add ${h.name} to ${name}`); x.setAttribute('aria-label', `Skip ${name}`); y.dataset.k = `yes:${c.id}`; x.dataset.k = `no:${c.id}`; const d = el('div', 'yn'); d.append(y, x); card.append(d); }
        return card;
      }));
    }
    count.textContent = line(h); count.hidden = !count.textContent; box.append(count);
    const left = h.at === 'cards' ? h.cards.filter(c => !c.said).length : 0;
    if (left) { const b = btn('go2', left === h.cards.length && left > 1 ? `Add all ${left}` : left > 1 ? `Add other ${left}` : 'Add last one', () => addRest(h)); b.title = `Add “${h.name}” to what’s left here, and finish`; tools.append(b); }
    tools.append(btn('', h.at === 'none' ? 'Done' : 'Close', end)); box.append(tools); box.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); end(); } }; return box;
  }
  /** What an AI app needs to be asked: a request to paste into it. */
  function asking() {
    const box = el('div', 'byai'), tools = el('div', 'tools'), end = () => { ask = ''; draw(true); find.focus(); }, name = ask;
    box.append(el('p', '', page.signedIn() ? `An AI app you’ve connected can look at every picture and tag the ones that fit “${name}”. Copy this request and paste it there.` : `Sign in and connect an AI app you use. It can look at every picture and tag the ones that fit “${name}”.`));
    if (page.signedIn()) tools.append(btn('', 'Copy request', async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(request(name)); b.textContent = 'Copied'; } catch { page.toast('The request couldn’t be copied. Allow clipboard access, then try again.'); } }), btn('', 'Connect AI', page.connect));
    else tools.append(btn('', 'Sign in', page.connect));
    tools.append(btn('', 'Close', end)); box.append(tools); box.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); end(); } }; return box;
  }
  const sameGroup = name => [...groupsOn(items()).keys()].find(g => low(g) === low(name)) || name;
  function putIn(name, ids = page.sel, more = '') {
    name = sameGroup(tidyGroup(name)); if (!name) return;
    const n = items().filter(i => ids.has(i.id) && !i.head && i.group !== name).length; if (!n) return;
    page.change(b => { b.items = join(b.items, new Set(ids), name, page.uid, page.spot); });
    page.look(items().filter(i => i.group === name), true); page.toast(`${things(n)} in “${name}”.${more}`, undoable);
  }
  function newGroup(name) {
    name = tidyGroup(name); if (!name) return;
    if ([...page.sel].some(id => items().some(i => i.id === id && !i.head))) return putIn(name);
    page.change(b => { b.items = join(b.items, new Set(), name, page.uid, page.spot, page.center()); });
    page.look(items().filter(i => i.group === name), true); page.toast(`Drag things onto “${name}” to put them in it.`, undoable);
  }
  function saveGroup(from, name) {
    const to = tidyGroup(name), same = [...groupsOn(items()).keys()].find(g => g !== from && low(g) === low(to)); if (!to || to === from) return;
    page.change(b => { b.items = renameGroup(b.items, from, same || to, page.uid, page.spot); });
    if (on.group === from) { on.group = same || to; page.changed(); }
    page.toast(same ? `“${from}” merged into “${same}”.` : `“${from}” is now “${to}”.`, undoable);
  }

  /* ---------- The panel ---------- */
  function allTags() {
    const here = tagsOn(items()), all = new Map([...here].map(([k, t]) => [k, {...t, on: null}]));
    for (const b of page.boards()) if (b !== page.board()) for (const [k, t] of tagsOn(b.items)) { const was = all.get(k); if (!was) all.set(k, {name: t.name, n: 0, on: b, most: t.n}); else if (was.on && t.n > was.most) Object.assign(was, {on: b, most: t.n}); }
    for (const t of made.list) if (!all.has(low(t))) all.set(low(t), {name: t, n: 0, on: null});
    return [...all.values()].sort((a, b) => b.n - a.n || !!b.on - !!a.on || a.name.localeCompare(b.name));
  }
  const again = () => { page.changed(false); };
  function pickTag(t) {
    const k = low(t.name);
    if (!t.n) { if (!t.on) return page.toast(`Nothing has “${t.name}” yet. Select some things, then choose Tag.`); page.open(t.on); on.tags.add(k); }
    else { on.none = false; on.tags.has(k) ? on.tags.delete(k) : on.tags.add(k); }
    again(); peek();
  }
  function pickGroup(name) { on.group = on.group === name ? null : name; on.auto = null; again(); peek(); }
  function pickAuto(name) { on.auto = on.auto === name ? null : name; on.group = null; again(); peek(); }
  /** Moves the view only when none of what the filter found can be seen. */
  function peek() { const s = shown(); if (s?.size) page.look(items().filter(i => s.has(i.id))); }

  function row(kind, name, note, pressed, run, plain, about) {
    const li = el('li'), b = btn('pickable', null, run), n = el('span', 'n', note); if (about) { const m = el('i', 'has'); m.setAttribute('role', 'img'); m.setAttribute('aria-label', 'Has a note.'); n.prepend(m); b.title = about; } b.append(el('span', 'what', name), n); b.dataset.k = `${kind}:${name}`; b.setAttribute('aria-pressed', pressed); li.append(b);
    if (!plain) { const more = btn('more', '…', () => { edit = {kind, name, value: name}; draw(true); const f = list.querySelector('.edit input'); f.focus(); f.select(); }); more.dataset.k = `more:${kind}:${name}`; more.setAttribute('aria-label', `Manage ${name}`); more.title = 'Rename, merge or delete'; li.append(more); }
    return li;
  }
  function editor(kind, name, others) {
    const li = el('li', 'edit'), form = el('form'), f = el('input'), save = el('button', 'go2', 'Rename'), near = el('div', 'near'), tools = el('div', 'tools');
    const stop = () => { const k = `more:${kind}:${name}`; edit = null; draw(true); [...list.querySelectorAll('[data-k]')].find(b => b.dataset.k === k)?.focus(); };
    f.value = edit.value; f.maxLength = kind === 'tag' ? 24 : 60; f.setAttribute('aria-label', `New name for ${name}`); f.dataset.k = 'edit';
    const look = () => {
      edit.value = f.value; const v = low(f.value.trim()), hit = others.find(o => low(o) === v); save.textContent = hit ? 'Merge' : 'Rename';
      const some = v && v !== low(name) && !hit ? others.filter(o => low(o).includes(v)).slice(0, 4) : [];
      near.hidden = !some.length; near.replaceChildren(...some.map(o => btn('', o, () => { f.value = o; look(); f.focus(); })));
    };
    f.oninput = look; f.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); stop(); } };
    form.onsubmit = e => { e.preventDefault(); const v = f.value; edit = null; kind === 'tag' ? renameTag(name, v) : saveGroup(name, v); draw(true); };
    save.type = 'submit'; form.append(f, save); look(); li.append(form, near);
    if (kind === 'group') li.append(noteOn(name, stop));
    if (kind === 'group') tools.append(
      btn('', 'Line up', () => { page.change(b => { b.items = tidy(b.items, name); }); page.toast(`“${name}” lined up.`, undoable); }),
      btn('', 'Ungroup', () => { edit = null; if (on.group === name) on.group = null; page.change(b => { b.items = ungroup(b.items, name); }); page.toast(`“${name}” ungrouped. Its things are still on the board.`, undoable); }));
    else {
      const all = btn('', 'Find more', () => { edit = null; everywhere(name); }); all.title = `Find what else fits “${name}”, on every board`; tools.append(all);
      if (asked.of(name)) { const b = btn('', 'Stop adding', () => { asked.drop(name); edit = null; draw(true); page.toast(`New things won’t get “${name}” by themselves.`); }); b.title = `New things that fit get “${name}” by themselves`; tools.append(b); }
    }
    if (kind === 'tag') tools.append(btn('', 'Delete tag', () => { edit = null; deleteTag(name); }));
    tools.append(btn('', kind === 'group' ? 'Close' : 'Cancel', stop));
    li.append(tools); return li;
  }
  /** The note on a group. It's saved as it's typed, and each visit to the field is one undo step. */
  const aboutOf = name => items().find(i => i.head && i.group === name)?.about || '';
  function noteOn(name, stop) {
    const t = el('textarea'); let first = true; t.value = aboutOf(name); t.rows = 3; t.maxLength = LONG; t.placeholder = 'Add a note...'; t.setAttribute('aria-label', `Note on ${name}`); t.dataset.k = 'about';
    t.onfocus = () => { first = true; }; t.oninput = () => { page.write(name, t.value, first); first = false; };
    t.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); stop(); } }; return t;
  }
  /** Notes with the words typed in the search field: the ones on things and groups, and the ones that stand on the board by themselves. */
  function notesWith(q) { return q ? items().map(i => ({i, text: i.about || (i.type === 'note' ? i.text : '')})).filter(({text}) => low(text).includes(q)).slice(0, 20) : []; }
  function noteRow({i, text}, q) {
    const flat = text.replace(/\s+/g, ' '), at = Math.max(0, low(flat).indexOf(q)), cut = at > 14 ? flat.lastIndexOf(' ', at - 8) + 1 : 0;
    const r = row('note', (cut ? '…' : '') + flat.slice(cut, cut + 120), '', false, () => page.show(i), true), b = r.firstChild; b.dataset.k = `note:${i.id}`; b.removeAttribute('aria-pressed'); b.title = text; return r;
  }
  function draw(force) {
    if (!open()) return;
    sort(); const tags = allTags(), groups = [...groupsOn(items()).values()].sort((a, b) => a.name.localeCompare(b.name, undefined, {numeric: true}));
    // What was filtered by can be gone after an undo or a change made elsewhere.
    for (const t of [...on.tags]) if (!tags.some(x => x.n && low(x.name) === t)) on.tags.delete(t);
    if (on.group && !groups.some(g => g.name === on.group)) on.group = null;
    if (edit && !(edit.kind === 'tag' ? tags : groups).some(x => x.name === edit.name)) edit = null;
    const all = items().filter(i => !i.head), bare = all.filter(i => !shownTags(i).length).length, loose = all.filter(i => !i.group).length, hits = count(), q = low(find.value.trim()), notes = notesWith(q);
    if (on.none && !bare) on.none = false; if (on.group === '' && !loose) on.group = null;
    const key = JSON.stringify([tags.map(t => [t.name, t.n, t.on?.id]), groups.map(g => [g.name, g.n, edit?.kind === 'group' && edit.name === g.name ? '' : g.head?.about]), notes.map(x => [x.i.id, x.text, x.i.group]), autos.map(g => [g.name, g.ids.size]), on.auto, bare, loose, all.length, hits, [...on.tags], on.none, on.group, on.any, edit?.kind, edit?.name, q, page.sel.size, ask, ask && page.signedIn(), hunt && [hunt.name, hunt.at, hunt.cards.map(c => [c.id, c.said, hasIt(c.id, hunt.name)])]]);
    if (key === drawn && !force) { // typing a note doesn't draw the list again, but an undo or another device can change one that's open
      const t = list.querySelector('.edit textarea'); if (t && t !== document.activeElement) t.value = aboutOf(edit.name); return;
    }
    drawn = key; const write = ['edit', 'about'];
    const at = list.contains(document.activeElement) ? document.activeElement.dataset.k : null, caret = write.includes(at) ? document.activeElement.selectionStart : 0, top = list.scrollTop, parts = [];
    const match = x => !q || low(x.name).includes(q), section = (title, rows) => { const s = el('section'), u = el('ul'); u.append(...rows); s.append(el('h2', '', title), u); parts.push(s); };
    if (hunt) parts.push(hunting()); else if (ask) parts.push(asking());
    if (q) {
      const v = find.value.trim(), t = page.cleanTags([v])[0], g = tidyGroup(v), make = [], n = items().filter(i => page.sel.has(i.id) && !i.head).length;
      const mk = (text, run) => { const li = el('li'); li.append(btn('pickable', text, () => { find.value = ''; run(); draw(true); find.focus(); })); make.push(li); };
      if (t && !tags.some(x => low(x.name) === low(t))) mk(`New tag “${t}”`, () => { made.add(t); });
      const known = t && tags.find(x => low(x.name) === low(t))?.name || t;
      if (t) mk(judge(asked.of(known)?.by || known) ? `Add “${known}” to everything it fits` : `Find what fits “${known}”`, () => everywhere(known));
      if (g && !groups.some(x => low(x.name) === low(g))) mk(n ? `Group ${things(n)} as “${g}”` : `New group “${g}”`, () => newGroup(g));
      if (make.length) { const u = el('ul'); u.append(...make); parts.push(u); }
    }
    const gs = groups.filter(match).map(g => edit?.kind === 'group' && edit.name === g.name ? editor('group', g.name, groups.map(x => x.name).filter(x => x !== g.name)) : row('group', g.name, g.n, on.group === g.name, () => pickGroup(g.name), false, g.head?.about));
    if (loose && groups.length && !q) gs.push(row('loose', 'Not in a group', loose, on.group === '', () => pickGroup(''), true));
    if (gs.length) section('Groups', gs); else if (!q) { section('Groups', []); parts.at(-1).append(el('p', '', 'Select a few things, then choose Group.')); }
    const as = autos.filter(match).map(g => row('auto', g.name, g.ids.size, on.auto === g.name, () => pickAuto(g.name), true));
    if (as.length) section('Auto', as);
    const ts = tags.filter(match).map(t => edit?.kind === 'tag' && edit.name === t.name ? editor('tag', t.name, tags.map(x => x.name).filter(x => x !== t.name)) : row('tag', t.name, t.n || (t.on ? `on ${t.on.name}` : 'unused'), on.tags.has(low(t.name)), () => pickTag(t)));
    if (bare && !q) ts.push(row('bare', 'No tags', bare, on.none, () => { on.none = !on.none; on.tags.clear(); again(); peek(); }, true));
    if (ts.length) section('Tags', ts);
    if (notes.length) section('Notes', notes.map(n => noteRow(n, q)));
    list.replaceChildren(...parts); list.scrollTop = top;
    if (at) { const b = [...list.querySelectorAll('[data-k]')].find(b => b.dataset.k === at); b?.focus({preventScroll: true}); if (write.includes(at)) b?.setSelectionRange(caret, caret); }
    $('found').hidden = !active(); $('foundN').textContent = `${hits} of ${things(all.length)}`;
    $('groupFound').hidden = !on.tags.size && on.auto === null; $('groupFound').disabled = !hits;
    $('match').hidden = on.tags.size < 2; for (const b of $('match').querySelectorAll('button')) b.setAttribute('aria-pressed', (b.value === 'any') === on.any);
  }
  find.oninput = () => { ask = ''; hunt = null; draw(); };
  find.onkeydown = e => { if (e.key === 'Escape') { if (find.value) { find.value = ''; draw(); } else { toggle(false); $('organize').focus(); } } else if (e.key === 'Enter') { e.preventDefault(); if (find.value.trim()) list.querySelector('.pickable')?.click(); } };
  $('match').onclick = e => { if (e.target.value) { on.any = e.target.value === 'any'; again(); } };
  $('selectFound').onclick = () => { const s = items().filter(i => !i.head && passes(i)); page.sel.clear(); s.forEach(i => page.sel.add(i.id)); clear(); };
  /** Makes a group of everything the tags or an automatic group let through, named after them. A thing is in one group at most, so those in another one move. */
  $('groupFound').onclick = () => {
    const s = items().filter(i => !i.head && passes(i)), names = [...on.tags].map(k => allTags().find(t => low(t.name) === k)?.name).filter(Boolean), word = names.join(on.any ? ' or ' : ' + '), to = sameGroup(tidyGroup([on.auto, word].filter(Boolean).join(' + ')));
    if (!s.length || !to) return; const moved = s.filter(i => i.group && i.group !== to).length;
    if (s.every(i => i.group === to)) return page.toast(`“${to}” already has all of these.`);
    on = blank(); putIn(to, new Set(s.map(i => i.id)), moved ? ` ${moved} came from other groups.` : ''); find.focus();
  };
  const clear = () => { if (!active()) return false; on = blank(); again(); return true; };
  $('clearFound').onclick = () => { clear(); find.focus(); };

  /* ---------- Where the panel sits ---------- */
  // It opens in the left corner, its top level with the navbar's, and the right corner mirrors that. On a phone it's a sheet that stays put.
  // `put` is where someone left it, kept in this browser: null for the left corner, 'right', or {x, y}, with x counted from the right edge when `far`.
  // `size` is what someone made it: {w, h}, with h null for as tall as its lists need. FULL is as tall as fits.
  const EDGE = 10, W = 300, MINW = 240, MAXW = 600, LEAST = 200, FULL = 9999, grip = $('grip'), roomy = () => innerWidth >= 720;
  const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, write = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch {} };
  let put = read('mudbard-panel'), size = read('mudbard-panel-size');
  if (put !== 'right') put = Number.isFinite(put?.x) && Number.isFinite(put.y) ? {x: put.x, y: put.y, far: !!put.far} : null;
  size = {w: Number.isFinite(size?.w) ? size.w : W, h: Number.isFinite(size?.h) ? size.h : null};
  const wide = () => Math.max(MINW, Math.min(size.w, MAXW, innerWidth - 2 * EDGE));
  /** The nearest place to `p` that is on screen and clear of the navbar and the toolbar, and how tall the panel can be there. */
  function fitAt(p) {
    const free = p && p !== 'right', w = wide(), end = innerWidth - w - EDGE, nav = document.querySelector('.nav').getBoundingClientRect(), dock = $('dock').getBoundingClientRect(), x = !p ? EDGE : !free ? end : Math.max(EDGE, Math.min(end, p.far ? innerWidth - w - p.x : p.x));
    const under = r => x < r.right + EDGE && x + w > r.left - EDGE, low = (under(dock) ? dock.top : innerHeight) - EDGE, high = under(nav) ? nav.bottom + EDGE : free ? EDGE : nav.top + 1; // the navbar's tiles start 1px down
    const y = Math.max(high, Math.min(low - LEAST, free ? p.y : high)); return {x, y, w, h: low - y};
  }
  /** Snaps a dragged spot to a corner: near one, or touching that side of the window at any height. */
  function snapped(p) {
    for (const side of [null, 'right']) { const c = fitAt(side), out = side ? p.x - c.x : c.x - p.x; if (out >= EDGE || Math.abs(out) < 40 && Math.abs(p.y - c.y) < 100) return side; }
    return p;
  }
  function place() {
    const on = roomy(), side = put === 'right', {x, y, w, h} = fitAt(put), most = Math.max(120, h), docked = !put || side;
    for (const [c, is] of [['free', !docked], ['right', side], ['crowds', docked && innerWidth / 2 < w + 210]]) panel.classList.toggle(c, on && is); // crowds: no room beside it for the bar about a changed configuration
    panel.parentElement.style.setProperty('--wide', `${w}px`);
    panel.style.cssText = on ? `${side ? `left:auto;right:${EDGE}px` : `left:${x}px`};top:${y}px;width:${w}px;max-height:${most}px;${size.h ? `height:${Math.max(LEAST, size.h)}px` : ''}` : '';
  }
  function putAt(p) {
    if (p && p !== 'right') { const {x, y, w} = fitAt(p), far = x + w / 2 > innerWidth / 2; p = {x: far ? innerWidth - w - x : x, y, far}; }
    put = p; place(); write('mudbard-panel', p);
  }
  function sizeTo(w, h) { size = {w, h}; place(); write('mudbard-panel-size', w === W && !h ? null : size); }
  /** Follows a pointer from where it went down until it's let go. go(dx, dy, event) runs as it moves, and done(cancelled) at the end if it did. */
  function follow(e, go, done) {
    let moved = false; const mine = f => m => { if (m.pointerId === e.pointerId) f(m); };
    const move = mine(m => { const dx = m.clientX - e.clientX, dy = m.clientY - e.clientY; if (!moved && Math.hypot(dx, dy) < 4) return; if (!moved) { moved = true; panel.setPointerCapture(e.pointerId); } go(dx, dy, m); });
    const drop = mine(m => { for (const [k, f] of ears) removeEventListener(k, f); panel.classList.remove('held'); panel.style.removeProperty('--held'); if (moved) done(m.type === 'pointercancel'); });
    const ears = [['pointermove', move], ['pointerup', drop], ['pointercancel', drop]]; for (const [k, f] of ears) addEventListener(k, f); // on the window, since the pointer can leave the panel before it starts to follow
  }
  const held = (e, cursor) => { panel.style.setProperty('--held', cursor); panel.classList.add('held'); };
  panel.addEventListener('pointerdown', e => {
    const by = grip.contains(e.target); if (e.button || !roomy() || !(by || e.pointerType === 'mouse' && (e.target === panel || e.target.matches('h2')))) return;
    const r = panel.getBoundingClientRect(), was = put; if (!by) e.preventDefault();
    follow(e, (dx, dy, m) => { const p = {x: r.left + dx, y: r.top + dy}; put = m.metaKey || m.ctrlKey ? p : snapped(p); place(); held(m, 'grabbing'); }, off => { if (off) { put = was; place(); } else putAt(put); });
  });
  /* Every edge and corner resizes it. In a corner of the window, only the sides facing the board do, so it stays there. */
  for (const at of ['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se']) {
    const rim = el('div', 'rim'), has = c => at.includes(c), cursor = `${{ne: 'nesw', sw: 'nesw', nw: 'nwse', se: 'nwse', n: 'ns', s: 'ns'}[at] || 'ew'}-resize`; rim.dataset.at = at; rim.style.cursor = cursor;
    rim.onpointerdown = e => {
      if (e.button) return; e.preventDefault(); const r = panel.getBoundingClientRect(), was = [put, size], free = put && put !== 'right', keep = (v, a, b) => Math.max(a, Math.min(v, Math.max(a, b)));
      follow(e, (dx, dy) => {
        let {w, h} = size, y = r.top; [put] = was;
        if (has('e')) w = keep(r.width + dx, MINW, Math.min(MAXW, innerWidth - EDGE - r.left)); else if (has('w')) w = keep(r.width - dx, MINW, Math.min(MAXW, r.right - EDGE)); else w = r.width;
        if (has('n')) y = Math.min(r.top + dy, r.bottom - LEAST);
        size = {w, h}; if (free) put = {x: has('w') ? r.right - w : r.left, y};
        if (has('n')) { y = fitAt(put).y; size.h = Math.max(LEAST, r.bottom - y); put = {...put, y}; }
        else if (has('s')) { const most = fitAt(put).h; size.h = r.height + dy >= most ? FULL : Math.max(LEAST, r.height + dy); }
        place(); held(e, cursor);
      }, off => { if (off) { [put, size] = was; place(); } else { sizeTo(size.w, size.h); if (free) putAt(put); } });
    };
    rim.ondblclick = () => { // back to its first width or height, while the opposite side stays put
      const r = panel.getBoundingClientRect(), w = has('w') || has('e') ? W : size.w, free = put && put !== 'right';
      if (free) put = {x: has('w') ? r.right - w : r.left, y: r.top}; sizeTo(w, has('n') || has('s') ? null : size.h); if (free) putAt(put);
    };
    panel.append(rim);
  }
  grip.ondblclick = () => { sizeTo(W, null); putAt(null); };
  grip.onkeydown = e => {
    const d = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[e.key], s = e.shiftKey ? 50 : 10; if (!d && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault(); e.stopPropagation(); if (!d) return putAt(e.key === 'End' ? 'right' : null); const r = panel.getBoundingClientRect();
    if (e.altKey) return sizeTo(Math.max(MINW, Math.min(MAXW, wide() + d[0] * s)), d[1] ? Math.max(LEAST, r.height + d[1] * s) : size.h);
    putAt({x: r.left + d[0] * s, y: r.top + d[1] * s});
  };
  addEventListener('resize', place); place();

  function toggle(to = !open()) {
    panel.hidden = !to; place(); $('organize').setAttribute('aria-pressed', to); edit = null; ask = ''; find.value = ''; if (!to) clear(); drawn = ''; draw();
    try { localStorage.setItem('mudbard-organize', to ? 1 : ''); } catch {}
  }
  $('organize').onclick = () => { page.close(); toggle(); if (open() && matchMedia('(hover:hover)').matches) find.focus(); };
  try { if (localStorage.getItem('mudbard-organize')) { panel.hidden = false; $('organize').setAttribute('aria-pressed', true); } } catch {}

  /* ---------- Tag and group menus for what is selected ---------- */
  const menus = {
    tag: {
      field: $('tagField'), list: $('tagList'), order: [],
      /** What the colors of at least half of what is selected say comes first, then every tag. */
      rows() {
        const s = chosen(), n = new Map(), all = allTags().map(t => t.name); for (const i of s) for (const c of [...looksOf(i).sure, ...looksOf(i).maybe]) n.set(c, (n.get(c) || 0) + 1);
        const first = [...n].filter(([, k]) => k * 2 >= s.length).sort((a, b) => b[1] - a[1]).map(([c]) => all.find(t => low(t) === low(c)) || c);
        return [...first, ...all.filter(t => !first.includes(t))];
      },
      state(name) { const s = chosen(), n = s.filter(i => hasTag(i, name)).length; return n === 0 ? 'false' : n === s.length ? 'true' : 'mixed'; },
      make: v => page.cleanTags([v])[0], word: 'New tag',
      run(name) {
        const s = chosen(), off = this.state(name) === 'true', fresh = !allTags().some(t => low(t.name) === low(name)); let full = 0;
        page.change(() => { for (const i of s) if (off) page.setTags(i, swapTag(shownTags(i), name)); else if (!hasTag(i, name)) { if (shownTags(i).length >= MAX) full++; else page.setTags(i, [...shownTags(i), name]); } });
        if (fresh) made.add(name); if (full) page.toast(`${things(full)} already had ${MAX} tags, the most a thing can have.`);
      },
    },
    group: {
      field: $('groupField'), list: $('groupList'), order: [],
      rows() { return [...groupsOn(items()).keys()].sort((a, b) => a.localeCompare(b, undefined, {numeric: true})); },
      state(name) { const s = chosen(), n = s.filter(i => i.group === name).length; return n === 0 ? 'false' : n === s.length ? 'true' : 'mixed'; },
      make: tidyGroup, word: 'New group',
      run(name) { page.close(); if (this.state(name) === 'true') takeOut(); else putIn(name); },
    },
  };
  const chosen = () => items().filter(i => page.sel.has(i.id) && !i.head);
  function takeOut() { const n = chosen().filter(i => i.group).length; page.change(b => { b.items = leave(b.items, new Set(page.sel)); }); page.toast(`${things(n)} taken out of ${n === 1 ? 'its group' : 'their groups'}.`, undoable); }
  function menu(kind, fresh) {
    const m = menus[kind]; if (fresh) { m.field.value = ''; m.order = m.rows(); }
    const v = m.field.value.trim(), q = low(v), now = m.rows(), order = [...m.order.filter(n => now.includes(n)), ...now.filter(n => !m.order.includes(n))], out = [];
    const name = v && m.make(v), hits = order.filter(n => !q || low(n).includes(q)).sort((a, b) => (low(b) === low(name || '')) - (low(a) === low(name || '')));
    if (name && !now.some(n => low(n) === low(name))) out.push(btn('', `${m.word} “${name}”`, () => { m.run(name); m.field.value = ''; menu(kind); m.field.focus(); }));
    for (const n of hits) { const b = btn('', n, () => { m.run(n); if (!$(kind + 'Pop').hidden) { menu(kind); [...m.list.children].find(x => x.dataset.k === n)?.focus(); } }); b.dataset.k = n; b.setAttribute('aria-pressed', m.state(n)); out.push(b); }
    if (kind === 'group' && !q && chosen().some(i => i.group)) out.push(btn('', 'Take out of group', () => { page.close(); takeOut(); }));
    m.list.replaceChildren(...out);
  }
  for (const kind of ['tag', 'group']) {
    const m = menus[kind]; m.field.oninput = () => menu(kind);
    $(kind + 'Pop').onkeydown = e => {
      if (e.key === 'Escape') { e.stopPropagation(); page.close(); $(kind).focus(); }
      else if (e.key === 'Enter' && e.target === m.field) { e.preventDefault(); if (m.field.value.trim()) { m.list.firstElementChild?.click(); if (!$(kind + 'Pop').hidden) { m.field.value = ''; menu(kind); m.field.focus(); } } }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const all = [m.field, ...m.list.children]; all[Math.max(0, Math.min(all.length - 1, all.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1)))].focus(); }
    };
  }

  return {
    draw, shown, menu, toggle, clear,
    /** How much of the screen the panel takes up on the left and on the right. Out in the middle it counts for neither. */
    get inset() {
      if (!open() || !roomy()) return {l: 0, r: 0};
      const {left, right} = panel.getBoundingClientRect(), l = right + EDGE, r = innerWidth - left + EDGE, most = Math.min(Math.max(wide() + 2 * EDGE, innerWidth * .4), innerWidth - 240);
      return l <= r ? {l: l <= most ? l : 0, r: 0} : {l: 0, r: r <= most ? r : 0};
    },
    reset() { on = blank(); edit = null; ask = ''; drawn = ''; },
    manage(name) { if (!open()) toggle(true); find.value = ''; edit = {kind: 'group', name, value: name}; draw(true); list.querySelector('.edit')?.scrollIntoView({block: 'nearest'}); },
    /** Opens the panel with only one tag or group let through. */
    only(kind, name) { if (!open()) toggle(true); on = blank(); find.value = ''; if (kind === 'group') on.group = name; else on.tags.add(low(name)); again(); peek(); },
    keep: t => made.add(t),
    forget: () => { made.clear(); asked.clear(); skipped.clear(); hunt = null; },
  };
}
