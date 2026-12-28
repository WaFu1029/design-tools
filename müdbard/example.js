// The example board's pictures, painted here so the page ships no image files.
function rnd(seed) { return () => (seed = seed * 16807 % 2147483647) / 2147483647; }

function paint(w, h, fn, grain = 14) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); fn(g, w, h);
  const d = g.getImageData(0, 0, w, h), r = rnd(w * 7 + h);
  for (let i = 0; i < d.data.length; i += 4) { const n = (r() - .5) * grain * 2; for (let j = 0; j < 3; j++) d.data[i + j] += n; }
  g.putImageData(d, 0, 0);
  return c;
}

const hills = (g, w, h) => {
  const s = g.createLinearGradient(0, 0, 0, h);
  s.addColorStop(0, '#24408e'); s.addColorStop(.45, '#8f7fc0'); s.addColorStop(.7, '#f2a3a0');
  g.fillStyle = s; g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(w * .68, h * .4, h * .11, 0, 7); g.fill();
  ['#6d6aa8', '#45508a', '#28386a', '#141f40'].forEach((c, i) => {
    g.fillStyle = c; g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 4) g.lineTo(x, h * (.56 + i * .11) + Math.sin(x / w * (5 + i * 2) + i * 2) * h * .05 + Math.sin(x / w * 17 + i) * h * .012);
    g.lineTo(w, h); g.fill();
  });
};
const fruit = (g, w, h) => {
  g.fillStyle = '#b9cdea'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#7d97cf'; g.fillRect(0, h * .66, w, h);
  [[.36, .6, .23, '#f0562b', '#a8280f'], [.66, .68, .17, '#ffc53a', '#d97b10']].forEach(([x, y, r, a, b]) => {
    x *= w; y *= h; r *= w;
    g.save(); g.filter = 'blur(14px)'; g.fillStyle = 'rgba(20,31,80,.5)'; g.beginPath(); g.ellipse(x + r * .5, y + r * .9, r * 1.2, r * .22, 0, 0, 7); g.fill(); g.restore();
    const o = g.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r); o.addColorStop(0, a); o.addColorStop(.6, a); o.addColorStop(1, b);
    g.fillStyle = o; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  });
  g.strokeStyle = '#1f4a34'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(w * .36, h * .43); g.quadraticCurveTo(w * .37, h * .35, w * .44, h * .31); g.stroke();
  g.fillStyle = '#2f7a4f'; g.beginPath(); g.ellipse(w * .5, h * .34, w * .09, w * .035, .5, 0, 7); g.fill();
};
const tiles = (g, w, h) => {
  const n = 4, s = w / n, col = ['#24408e', '#f4f1fa', '#f0562b', '#b9cdea'], r = rnd(11);
  for (let y = 0; y * s < h; y++) for (let x = 0; x < n; x++) {
    const a = Math.floor(r() * 4), b = (a + 1 + Math.floor(r() * 3)) % 4, t = Math.floor(r() * 4);
    g.save(); g.translate((x + .5) * s, (y + .5) * s); g.rotate(t * Math.PI / 2); g.translate(-s / 2, -s / 2);
    g.beginPath(); g.rect(0, 0, s + .5, s + .5); g.clip();
    g.fillStyle = col[a]; g.fillRect(0, 0, s + 1, s + 1); g.fillStyle = col[b]; g.beginPath(); g.arc(0, 0, s, 0, 7); g.fill();
    g.fillStyle = col[a]; g.beginPath(); g.arc(0, 0, s / 2, 0, 7); g.fill(); g.restore();
  }
};
const stems = (g, w, h) => {
  g.fillStyle = '#14402f'; g.fillRect(0, 0, w, h);
  const r = rnd(5);
  for (let i = 0; i < 9; i++) {
    const x = w * (.06 + i * .11), top = h * (.12 + r() * .3), lean = (r() - .5) * w * .16;
    g.strokeStyle = i % 2 ? '#5fa777' : '#2f7a4f'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x, h * .6, x + lean, top); g.stroke();
    for (let k = 0; k < 5; k++) {
      const t = .3 + k * .14, px = x + lean * t * t, py = h + (top - h) * t;
      g.fillStyle = g.strokeStyle; g.beginPath(); g.ellipse(px + (k % 2 ? 20 : -20), py, 24, 8, k % 2 ? -.6 : .6, 0, 7); g.fill();
    }
    g.fillStyle = i % 3 ? '#f2a3a0' : '#ffc53a'; g.beginPath(); g.arc(x + lean, top, 15 + r() * 14, 0, 7); g.fill();
  }
};
const dots = (g, w, h) => {
  g.fillStyle = '#ffc53a'; g.fillRect(0, 0, w, h); g.fillStyle = '#141f40';
  const s = 17;
  for (let y = 0; y < h / s + 1; y++) for (let x = 0; x < w / s + 1; x++) {
    const px = x * s + (y % 2 ? s / 2 : 0), py = y * s, d = Math.hypot(px - w * .32, py - h * .3) / w;
    g.beginPath(); g.arc(px, py, Math.min(s * .72, Math.max(0, d * s * .85)), 0, 7); g.fill();
  }
};
const glow = (g, w, h) => {
  g.fillStyle = '#f2a3a0'; g.fillRect(0, 0, w, h);
  [[.2, .2, .7, '#8f7fc0'], [.9, .3, .6, '#f0562b'], [.4, .95, .7, '#24408e']].forEach(([x, y, r, c]) => {
    const o = g.createRadialGradient(x * w, y * h, 0, x * w, y * h, r * w); o.addColorStop(0, c); o.addColorStop(1, c + '00');
    g.fillStyle = o; g.fillRect(0, 0, w, h);
  });
};

export const pictures = () => [paint(900, 600, hills), paint(700, 860, fruit), paint(800, 800, tiles, 6), paint(640, 860, stems), paint(800, 560, dots, 4), paint(700, 700, glow, 20)];
