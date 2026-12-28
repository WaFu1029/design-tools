// What people see of configurations: the menu that lists them, and the bar that appears when the board differs from
// the current one. The rules are in configs.js.
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (cls, text, run) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = run; return b; };

/**
 * page: {list(), current(), changed(), dismissed(), dismiss(), unsaved(), save(name), update(), reset(), use(config), rename(config, name), drop(config), close()}
 * changed is whether the board differs from the current configuration, dismissed is whether the bar was closed on just
 * this arrangement, unsaved is whether switching would lose an
 * arrangement, and save and rename return false when the name can't be used.
 */
export function configurator(page) {
  const bar = $('changed'), form = $('changedForm'), list = $('configList'), field = $('configName');
  let edit = null, drawn = ''; // edit: {id, kind}, one row at a time turned into a name field ('name') or a question ('leave')
  const nextName = () => { let n = page.list().length + 1; while (page.list().some(c => c.name.toLowerCase() === `configuration ${n}`)) n++; return `Configuration ${n}`; };
  const naming = on => { form.hidden = !on; $('changedAsk').hidden = on; };
  const back = () => $('canvas').focus({preventScroll: true});

  function draw(force) {
    const now = page.current(), off = page.changed(), shy = off && page.dismissed();
    if (!off) naming(false); bar.hidden = !off || shy; if (off) { $('changedName').textContent = `“${now.name}”`; $('changedName').title = now.name; }
    $('config').title = now ? `Configurations (C): ${now.name}` : 'Configurations (C)';
    if ($('configPop').hidden) return;
    const key = JSON.stringify([page.list().map(c => [c.id, c.name]), now?.id, off, edit]); if (key === drawn && !force) return; drawn = key;
    const at = document.activeElement?.closest?.('#configList [data-k]')?.dataset.k;
    list.replaceChildren(...page.list().flatMap(c => [edit?.id === c.id ? edit.kind === 'name' ? editor(c) : leaving(c) : row(c, c === now), ...off && !edit && c === now ? [redo()] : []]));
    $('configNone').hidden = page.list().length > 0; field.placeholder = nextName();
    if (at) [...list.querySelectorAll('[data-k]')].find(b => b.dataset.k === at)?.focus({preventScroll: true});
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

  $('configForm').onsubmit = e => { e.preventDefault(); if (page.save(field.value.trim() || nextName()) === false) return; field.value = ''; page.close(); back(); };
  $('configPop').onkeydown = e => { if (e.key !== 'Escape') return; e.stopPropagation(); const c = edit && page.list().find(x => x.id === edit.id); if (c) stop(c); else { page.close(); $('config').focus(); } };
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
