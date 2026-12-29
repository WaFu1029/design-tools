// What people see of configurations: the menu that lists them, and the bar that appears when the board differs from
// the current one. The rules are in configs.js.
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (cls, text, run) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = run; return b; };

/**
 * page: {list(), current(), changed(), dismissed(), dismiss(), keeps(), keep(on), unsaved(), save(name), update(), reset(), use(config), rename(config, name), drop(config), close()}
 * changed is whether the board differs from the current configuration, dismissed is whether the bar was closed on just
 * this arrangement, keeps is whether edits go straight into the current configuration, unsaved is whether switching would
 * lose an arrangement, and save and rename return false when the name can't be used.
 */
export function configurator(page) {
  const bar = $('changed'), form = $('changedForm'), list = $('configList'), field = $('configName');
  let edit = null, drawn = ''; // edit: {id, kind}, one row at a time turned into a name field ('name') or a question ('leave'). 'keep' is the switch's own question
  const nextName = () => { let n = page.list().length + 1; while (page.list().some(c => c.name.toLowerCase() === `configuration ${n}`)) n++; return `Configuration ${n}`; };
  const naming = on => { form.hidden = !on; $('changedAsk').hidden = on; };
  const back = () => $('canvas').focus({preventScroll: true});

  function draw(force) {
    const now = page.current(), off = page.changed(), shy = off && page.dismissed();
    if (!off) naming(false); bar.hidden = !off || shy; if (off) { $('changedName').textContent = `“${now.name}”`; $('changedName').title = now.name; }
    const keeps = !!now && page.keeps(); $('config').classList.toggle('keeps', keeps);
    $('config').title = now ? `Configurations (C): ${now.name}${keeps ? ', auto-updating' : ''}` : 'Configurations (C)';
    if ($('configPop').hidden) return;
    const key = JSON.stringify([page.list().map(c => [c.id, c.name]), now?.id, off, keeps, edit]); if (key === drawn && !force) return; drawn = key;
    const at = document.activeElement?.closest?.('#configPop [data-k]')?.dataset.k;
    list.replaceChildren(...page.list().flatMap(c => [edit?.id === c.id ? edit.kind === 'name' ? editor(c) : leaving(c) : row(c, c === now), ...off && !edit && c === now ? [redo()] : []]));
    $('configKeep').hidden = !now; $('configKeep').replaceChildren(...now ? edit?.kind === 'keep' ? asking(now) : [keeper(now, keeps, off)] : []);
    $('configNone').hidden = page.list().length > 0; field.placeholder = nextName();
    if (at) [...$('configPop').querySelectorAll('[data-k]')].find(b => b.dataset.k === at)?.focus({preventScroll: true});
  }
  const turn = (to, focus) => { edit = to; draw(true); list.querySelector(focus)?.focus(); };
  const stop = c => { edit = null; draw(true); [...list.querySelectorAll('[data-k]')].find(b => b.dataset.k === c.id)?.focus(); };
  function row(c, on) {
    const li = el('li'), b = btn('open', c.name, () => { if (on) return page.close(); if (page.unsaved()) return turn({id: c.id, kind: 'leave'}, '.first'); page.close(); page.use(c); back(); });
    b.dataset.k = c.id; b.title = c.name; b.setAttribute('aria-pressed', on);
    const more = btn('more', '…', () => { turn({id: c.id, kind: 'name'}, 'input'); list.querySelector('input')?.select(); });
    more.title = 'Rename or delete'; more.setAttribute('aria-label', `Rename or delete ${c.name}`); li.append(b, more); return li;
  }
  /** Under the current configuration while the board differs from it, so this stays in reach once the bar is dismissed. */
  function redo() {
    const li = el('li', 'tools'); li.append(btn('', 'Reset', () => { page.close(); page.reset(); back(); }), btn('', 'Update', () => { page.close(); page.update(); back(); })); return li;
  }
  function editor(c) {
    const li = el('li', 'edit'), f = el('form'), x = el('input'), ok = el('button', 'go2', 'Rename'), tools = el('div', 'tools');
    x.value = c.name; x.maxLength = 60; x.autocomplete = 'off'; x.setAttribute('aria-label', `New name for ${c.name}`); ok.type = 'submit';
    f.onsubmit = e => { e.preventDefault(); if (page.rename(c, x.value) !== false) stop(c); };
    f.append(x, ok); tools.append(btn('', 'Delete', () => { edit = null; page.drop(c); draw(true); (list.querySelector('.open') || field).focus(); }), btn('', 'Cancel', () => stop(c))); li.append(f, tools); return li;
  }
  /** Asked before switching would lose an arrangement nobody saved. */
  function leaving(c) {
    const li = el('li', 'edit'), tools = el('div', 'tools'), now = page.current(), go = () => { edit = null; page.close(); page.use(c); back(); };
    li.append(el('p', '', now ? `“${now.name}” has changes that aren’t saved.` : 'How the board is now isn’t saved in any configuration.'));
    tools.append(now ? btn('first', 'Update it', () => { page.update(true); go(); }) : btn('first', 'Save it', () => { edit = null; draw(true); field.focus(); }), btn('', 'Don’t save', go), btn('', 'Cancel', () => stop(c)));
    li.append(tools); return li;
  }

  /** The switch that saves edits into the current configuration as they are made. */
  function keeper(now, on, off) {
    const row = el('div', 'keeper'), name = el('p'), pick = el('div', 'pick');
    name.append(el('span', '', 'Auto-update'), el('b', '', now.name)); row.title = `While this is on, what you move, resize or group is saved in “${now.name}” right away`;
    pick.setAttribute('role', 'group'); pick.setAttribute('aria-label', `Auto-update ${now.name}`);
    // Only edits made while it's on are saved, so earlier ones are asked about.
    const set = to => { if (to === on) return; if (to && off) { edit = {id: '', kind: 'keep'}; draw(true); return $('configKeep').querySelector('button').focus(); } page.keep(to); };
    for (const to of [false, true]) { const b = btn('', to ? 'On' : 'Off', () => set(to)); b.dataset.k = to ? 'keep on' : 'keep off'; b.setAttribute('aria-pressed', to === on); pick.append(b); }
    row.append(name, pick); return row;
  }
  function asking(now) {
    const tools = el('div', 'tools'), done = run => () => { run?.(); edit = null; if (run) page.keep(true); draw(true); $('configKeep').querySelector('[aria-pressed=true]').focus(); };
    tools.append(btn('', 'Save them', done(() => page.update(true))), btn('', 'Reset', done(() => page.reset(true))), btn('', 'Cancel', done()));
    return [el('p', '', `“${now.name}” already has changes that aren’t saved.`), tools];
  }

  $('configForm').onsubmit = e => { e.preventDefault(); if (page.save(field.value.trim() || nextName()) === false) return; field.value = ''; page.close(); back(); };
  $('configPop').onkeydown = e => { if (e.key !== 'Escape') return; e.stopPropagation(); if (edit?.kind === 'keep') { edit = null; draw(true); return $('configKeep').querySelector('[aria-pressed=true]').focus(); } const c = edit && page.list().find(x => x.id === edit.id); if (c) stop(c); else { page.close(); $('config').focus(); } };
  $('configReset').onclick = () => { page.reset(); back(); };
  $('configUpdate').onclick = () => { page.update(); back(); };
  $('configDismiss').onclick = () => { page.dismiss(); back(); };
  $('configNew').onclick = () => { page.close(); naming(true); const x = $('changedField'); x.value = nextName(); x.focus(); x.select(); };
  form.onsubmit = e => { e.preventDefault(); const x = $('changedField'); if (page.save(x.value.trim() || nextName()) !== false) { naming(false); back(); } };
  $('changedCancel').onclick = () => { naming(false); $('configNew').focus(); };
  $('changedField').onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); naming(false); $('configNew').focus(); } };

  return {
    draw,
    /** Called as the menu opens. */
    open() { edit = null; field.value = ''; draw(true); },
    /** Another board is on screen. */
    fresh() { edit = null; drawn = ''; naming(false); },
  };
}
