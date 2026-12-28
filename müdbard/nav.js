{
const nav = document.getElementById('nav'), toggle = document.getElementById('toggle'), about = document.getElementById('about');

// The sheet needs a real height to grow to. Text wraps differently per width and font, so keep it measured.
new ResizeObserver(() => nav.style.setProperty('--open', about.offsetHeight + 'px')).observe(about);

const set = open => { nav.classList.toggle('open', open); toggle.setAttribute('aria-expanded', open); };
toggle.addEventListener('click', () => set(!nav.classList.contains('open')));
document.addEventListener('pointerdown', e => { if (!nav.contains(e.target)) set(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { set(false); toggle.focus(); } });
}
