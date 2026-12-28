// Pages that open over the board: My boards and Settings. Each has an address of its own (#boards, #settings), so Back,
// reload and links work, while the board underneath keeps running.
const $ = id => document.getElementById(id);
const PAGES = {boards: 'My boards', settings: 'Settings'};
const named = () => { const n = location.hash.slice(1); return Object.hasOwn(PAGES, n) ? n : ''; };
let now = '', before = () => {}, opens = {};

/** The page that is open, or ''. */
export const pageOpen = () => now;
/** Runs `run` each time a page opens, before it shows. */
export const onPage = (name, run) => { opens[name] = run; };
/** Opens a page, or with '' goes back to the board. */
export function openPage(name) {
  if (name !== named()) history.pushState(null, '', name ? '#' + name : location.pathname + location.search);
  route();
}
function route() {
  const to = named(), was = now; if (to === was) return;
  if (to) { before(); opens[to]?.(); }
  now = to; $('pages').hidden = !to; $('page').inert = $('nav').inert = !!to;
  for (const n in PAGES) $(n + 'Page').hidden = n !== to;
  for (const a of $('pages').querySelectorAll('.side li a')) a.toggleAttribute('aria-current', a.hash === '#' + to);
  document.title = to ? `${PAGES[to]} · Müdbard` : 'Müdbard';
  if (to) { $('pages').scrollTop = 0; $(to + 'Page').querySelector('h1').focus({preventScroll: true}); } else $('toggle').focus({preventScroll: true});
}
/** Call once the board is ready. `leave` puts away whatever is open on it before a page covers it. */
export function startPages(leave) {
  before = leave; addEventListener('hashchange', route); addEventListener('popstate', route);
  $('pages').addEventListener('click', e => {
    const a = e.target.closest('a[data-page]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault(); openPage(a.dataset.page);
  });
  route();
}
