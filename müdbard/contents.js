// The contents beside the tutorial, privacy policy and terms: marks the part you're reading, and opens as a menu on a phone.
const $ = id => document.getElementById(id), all = (s, from = document) => [...from.querySelectorAll(s)];

const toc = $('toc'), links = new Map(all('a[href^="#"]', toc).map(a => [a.hash.slice(1), a])), parts = all('main section');
let here = null, due = 0;
/** The last parts of a page can't reach the top of the window, so at the end the one that was clicked counts. */
const asked = () => parts.find(s => '#' + s.id === location.hash && s.getBoundingClientRect().top >= 0);
function follow() {
  due = 0; const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
  const now = links.get((end ? asked() || parts.at(-1) : parts.findLast(s => s.getBoundingClientRect().top < innerHeight * .3) || parts[0]).id); if (now === here) return;
  here?.removeAttribute('aria-current'); here = now; if (!now) return;
  now.setAttribute('aria-current', 'location');
  const a = now.getBoundingClientRect(), b = toc.getBoundingClientRect(); if (a.top < b.top || a.bottom > b.bottom) toc.scrollTop += a.top - b.top - b.height / 2;
}
addEventListener('scroll', () => { due ||= requestAnimationFrame(follow); }, {passive: true}); for (const e of ['resize', 'hashchange']) addEventListener(e, follow); follow();
const list = open => { toc.classList.toggle('open', open); $('contents').setAttribute('aria-expanded', open); };
$('contents').onclick = () => list(!toc.classList.contains('open'));
toc.onclick = e => { if (e.target.closest('a')) list(false); };
addEventListener('keydown', e => { if (e.key === 'Escape' && toc.classList.contains('open')) { list(false); $('contents').focus(); } });
