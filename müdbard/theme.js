// The theme, on every page. Load it in the head, before the stylesheets, so a page never flashes the wrong colors.
// The board saves the choice: `mudbard-theme` is light, dark or custom, and `mudbard-custom` holds the picked color and
// the page colors palette.js made from it. Without a choice, a page follows the device.
{
  const root = document.documentElement, OS = matchMedia('(prefers-color-scheme:dark)'), read = k => { try { return localStorage.getItem(k); } catch {} };
  let was = [];
  /** Colors the page. The board passes what it has just picked, everything else goes by what is saved. */
  window.paintTheme = (theme = read('mudbard-theme'), custom) => {
    if (theme === 'custom' && !custom) try { custom = JSON.parse(read('mudbard-custom')); } catch {}
    const own = theme === 'custom' && custom?.vars || {}, dark = own['--ground'] ? custom.dark : theme === 'dark' || (theme !== 'light' && OS.matches);
    if (dark) root.dataset.theme = 'dark'; else delete root.dataset.theme;
    for (const k of was) if (!(k in own)) root.style.removeProperty(k);
    was = Object.keys(own); for (const k of was) root.style.setProperty(k, own[k]);
  };
  paintTheme();
  OS.addEventListener('change', () => paintTheme());
  addEventListener('storage', e => { if (!e.key || /^mudbard-(theme|custom)$/.test(e.key)) paintTheme(); });
}
