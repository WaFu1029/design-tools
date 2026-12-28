// Sample artwork for the first board and for suggestions until live search is wired in. Everything here is
// made up and drawn on the spot, so the page ships no image files and borrows nobody's logo.
const SANS = 'Geist, sans-serif', GROT = '"Space Grotesk", Geist, sans-serif', MONO = '"DM Mono", monospace', SERIF = 'Fraunces, serif', FAT = 'Unbounded, sans-serif';
const FONTS = ['300 40px "Space Grotesk"', '500 40px "Space Grotesk"', '700 40px "Space Grotesk"', '400 40px "DM Mono"', '400 40px Fraunces', '600 40px Unbounded', '500 40px Geist'];
let ready = null;
const fonts = () => ready ||= (async () => {
  const l = document.createElement('link'); l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=DM+Mono&family=Fraunces:wght@400&family=Space+Grotesk:wght@300;500;700&family=Unbounded:wght@600&display=swap';
  await new Promise(ok => { l.onload = l.onerror = ok; document.head.append(l); setTimeout(ok, 4000); });
  await Promise.all(FONTS.map(f => document.fonts.load(f).catch(() => {})));
})();

/* ---------- Drawing helpers. Every picture is drawn in its own board units. ---------- */
const rnd = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
const bg = (g, w, h, c) => { g.fillStyle = c; g.fillRect(0, 0, w, h); };
const poly = (g, pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.fill(); };
const circle = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const line = (g, c, w, f) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); f(g); g.stroke(); };
const rr = (g, x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
/** One line of text, sized to fill `wide` and centered on (x, y) by its real ink. */
function word(g, t, x, y, wide, font, c, track = 0) {
  g.fillStyle = c; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  const set = s => { g.font = font.replace('$', s + 'px'); try { g.letterSpacing = track * s + 'px'; } catch {} };
  set(100); const s = 100 * wide / (g.measureText(t).width - track * 100); set(s);
  const m = g.measureText(t); g.fillText(t, x - wide / 2, y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  try { g.letterSpacing = '0px'; } catch {}
}
function grain(g, W, H, n, seed = 3) {
  const d = g.getImageData(0, 0, W, H), r = rnd(seed);
  for (let i = 0; i < d.data.length; i += 4) { const v = (r() - .5) * n * 2; for (let j = 0; j < 3; j++) d.data[i + j] += v; }
  g.putImageData(d, 0, 0);
}
const fade = (g, x0, y0, x1, y1, ...cs) => { const s = g.createLinearGradient(x0, y0, x1, y1); cs.forEach((c, i) => s.addColorStop(i / (cs.length - 1), c)); return s; };

/* ---------- The pictures: name: [width, height, tags, draw, grain] ---------- */
const ART = {
  island: [330, 370, ['Illustration', 'Isometric', 'Lineart'], (g, w, h) => {
    bg(g, w, h, '#7fd069');
    const P = (x, y, z = 0) => [165 + (x - y) * .87, 128 + (x + y) * .5 - z];
    const S = 128, D = 34, ink = '#173b26';
    g.lineJoin = 'round';
    poly(g, [P(0, S), P(S, S), P(S, S, -D), P(0, S, -D)], '#2b5a3a'); poly(g, [P(S, 0), P(S, S), P(S, S, -D), P(S, 0, -D)], '#1d4530');
    poly(g, [P(0, S, -D), P(S, S, -D), [165, 330]], 'rgba(244,247,150,.55)'); poly(g, [P(S, S, -D), P(S, 0, -D), [165, 330]], 'rgba(244,247,150,.35)');
    poly(g, [P(0, 0), P(S, 0), P(S, S), P(0, S)], '#a6e36d');
    poly(g, [P(52, S), P(60, 88), P(86, 70), P(S, 62), P(S, S)], '#f1ef76');
    line(g, ink, 2, () => { for (const q of [[P(0, 0), P(S, 0), P(S, S), P(0, S), P(0, 0)], [P(0, S), P(0, S, -D), P(S, S, -D), P(S, 0, -D), P(S, 0)], [P(S, S), P(S, S, -D)], [P(52, S), P(60, 88), P(86, 70), P(S, 62)]]) q.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); });
    for (const [x, y, s] of [[22, 24, 1], [58, 18, .8], [24, 66, .9], [100, 24, 1.1]]) {
      const [a, b] = P(x, y); line(g, ink, 3, () => { g.moveTo(a, b); g.lineTo(a, b - 22 * s); });
      for (const [i, j, r] of [[-9, -26, 12], [9, -28, 12], [0, -40, 14]]) { circle(g, a + i * s, b + j * s, r * s, '#3f9c4a'); line(g, ink, 1.6, () => g.arc(a + i * s, b + j * s, r * s, 3.4, 6.1)); }
    }
    g.save(); g.translate(165, 326); g.transform(.87, .3, -.87, .3, 0, 0); rr(g, -34, -24, 68, 48, 6, '#173b26'); g.translate(-5, -5); rr(g, -34, -24, 68, 48, 6, '#e9f25e'); rr(g, 10, -14, 14, 12, 2, '#a9762c'); g.restore();
  }],
  specimen: [380, 190, ['Grotesk', 'Geometric', 'Typography'], (g, w, h) => {
    bg(g, w, h, '#86d3e2');
    [[300, 90], [500, 190], [700, 292]].forEach(([k, x]) => word(g, 'Aa', x, h / 2, 82 + k / 60, `${k} $ ${GROT}`, '#173843'));
  }],
  ripple: [200, 200, ['Icon', 'Bright', 'Minimal', 'Startup'], (g, w, h) => {
    bg(g, w, h, '#f5b52e');
    for (let i = 0; i < 3; i++) line(g, '#3d2c0a', 15, () => g.arc(100, 146, 24 + i * 27, Math.PI, 0));
  }],
  headline: [600, 100, ['Typography', 'Grotesk', 'Friendly'], (g, w, h) => {
    bg(g, w, h, '#d8e83a'); word(g, 'Say less', 146, 50, 220, `500 $ ${GROT}`, '#23260a', -.03); word(g, 'set it larger', 440, 50, 262, `500 $ ${GROT}`, '#23260a', -.03);
    line(g, '#23260a', 6, () => { g.moveTo(272, 38); g.lineTo(294, 60); g.moveTo(294, 41); g.lineTo(294, 60); g.lineTo(275, 60); });
  }],
  notch: [210, 210, ['Icon', 'Sleek', 'Minimal', 'Startup'], (g, w, h) => {
    bg(g, w, h, '#d5d6e0');
    poly(g, [[46, 46], [138, 46], [164, 72], [164, 88], [46, 88]], '#23262f'); poly(g, [[46, 98], [120, 98], [120, 116], [46, 116]], '#23262f'); poly(g, [[46, 126], [164, 126], [164, 142], [138, 168], [72, 168], [46, 142]], '#23262f');
  }],
  halves: [200, 200, ['Icon', 'Geometric', 'Startup'], (g, w, h) => {
    bg(g, w, h, '#2340e8'); g.fillStyle = '#eef0fb';
    g.beginPath(); g.arc(100, 96, 52, Math.PI, 0); g.fill(); g.beginPath(); g.arc(126, 104, 26, 0, Math.PI); g.arc(74, 104, 26, 0, Math.PI); g.fill();
  }],
  brackets: [200, 200, ['Icon', 'Sleek', 'Minimal', 'Startup'], (g, w, h) => {
    bg(g, w, h, '#16171b'); g.fillStyle = '#e9e9ec';
    for (const f of [0, 1]) { g.save(); if (f) { g.translate(200, 200); g.rotate(Math.PI); } g.beginPath(); g.moveTo(44, 56); g.lineTo(112, 56); g.lineTo(112, 78); g.lineTo(66, 78); g.lineTo(66, 122); g.lineTo(92, 122); g.lineTo(92, 100); g.lineTo(112, 100); g.lineTo(112, 144); g.lineTo(44, 144); g.fill(); g.restore(); }
  }],
  clover: [210, 210, ['Icon', 'Bright', 'Friendly', 'Startup'], (g, w, h) => {
    bg(g, w, h, '#f0545c'); g.lineCap = 'round';
    for (let i = 0; i < 3; i++) { g.save(); g.translate(105, 108); g.rotate(i * Math.PI * 2 / 3); line(g, '#fff1ee', 11, () => { g.moveTo(0, 0); g.bezierCurveTo(-52, -34, -30, -74, 0, -74); g.bezierCurveTo(30, -74, 52, -34, 0, 0); }); g.restore(); }
  }],
  cove: [340, 440, ['Illustration', 'Landscape', 'Handdrawn'], (g, w, h) => {
    bg(g, w, h, '#f1ddbd'); const r = rnd(9);
    circle(g, 226, 84, 34, '#e5563a');
    const ridge = (y, a, c, s) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); let v = y; for (let x = 0; x <= w; x += 17) { v = y + Math.sin(x * .02 * s + s) * a + (r() - .5) * a * .7; g.lineTo(x, v); } g.lineTo(w, h); g.fill(); };
    ridge(130, 26, '#d99a78', 1); ridge(168, 22, '#b96a54', 1.7);
    g.fillStyle = '#3fa79d'; g.fillRect(0, 205, w, h);
    g.fillStyle = '#6cc3b4'; for (let i = 0; i < 46; i++) { const y = 212 + i * 4.5; g.fillRect(r() * w, y, 18 + r() * 60, 1.6); }
    poly(g, [[0, 120], [44, 128], [62, 190], [50, 240], [78, 300], [40, 330], [0, 340]], '#8d4a40'); poly(g, [[0, 120], [44, 128], [40, 196], [22, 250], [30, 320], [0, 340]], '#c47a5c');
    poly(g, [[w, 150], [300, 162], [286, 214], [306, 262], [w, 280]], '#8d4a40');
    for (const [x, y, s] of [[170, 262, 1], [214, 300, .7], [128, 318, .55]]) { poly(g, [[x - 30 * s, y], [x - 14 * s, y - 30 * s], [x + 12 * s, y - 36 * s], [x + 32 * s, y]], '#8d4a40'); poly(g, [[x - 30 * s, y], [x - 14 * s, y - 30 * s], [x - 4 * s, y]], '#c47a5c'); g.fillStyle = '#e8f4ec'; g.fillRect(x - 36 * s, y, 74 * s, 3); }
    g.fillStyle = '#fbf3e4'; for (let i = 0; i < 26; i++) { g.beginPath(); g.arc(i * 14, 418 + Math.sin(i * 1.3) * 12, 20 + r() * 12, 0, 7); g.fill(); } g.fillRect(0, 424, w, 20);
    line(g, '#6b3a35', 1.4, () => { for (let i = 0; i < 13; i++) { const x = i * 28; g.moveTo(x + 14, 412 + Math.sin(i) * 9); g.arc(x, 412 + Math.sin(i) * 9, 14, 0, 3.6, true); } });
    line(g, '#22323a', 2, () => { g.moveTo(236, 356); g.lineTo(236, 322); }); poly(g, [[238, 322], [262, 350], [238, 350]], '#fbf3e4'); poly(g, [[216, 354], [264, 354], [254, 366], [224, 366]], '#22323a');
  }, 5],
  panel: [210, 232, ['Industrial', 'Construction', 'Gridlines'], (g, w, h) => {
    bg(g, w, h, fade(g, 0, 0, w, h, '#dfe2e2', '#c3c8c9'));
    const cell = (x, y, a, b, c = 11) => { g.beginPath(); g.moveTo(x + c, y); g.lineTo(x + a - c, y); g.lineTo(x + a, y + c); g.lineTo(x + a, y + b - c); g.lineTo(x + a - c, y + b); g.lineTo(x + c, y + b); g.lineTo(x, y + b - c); g.lineTo(x, y + c); g.closePath(); };
    for (const [x, y, a, b, f] of [[-20, -20, 98, 108, 0], [78, -20, 60, 108, 1], [138, -20, 90, 108, 0], [-20, 88, 98, 58, 1], [78, 88, 60, 58, 0], [138, 88, 90, 58, 1], [-20, 146, 98, 110, 0], [78, 146, 60, 110, 1], [138, 146, 90, 110, 0]]) { cell(x, y, a, b); g.fillStyle = f ? 'rgba(255,255,255,.28)' : 'rgba(90,100,104,.06)'; g.fill(); g.strokeStyle = '#8b9395'; g.lineWidth = 1.2; g.stroke(); }
  }, 3],
  pip: [380, 180, ['Mascot', 'Rounded', 'Friendly', 'Robotics'], (g, w, h) => {
    bg(g, w, h, '#3d86ee'); const c = '#f1f6ff';
    line(g, c, 5, () => { g.moveTo(104, 50); g.lineTo(104, 34); }); circle(g, 104, 30, 7, c); rr(g, 44, 78, 14, 34, 7, c); rr(g, 150, 78, 14, 34, 7, c); rr(g, 54, 48, 100, 88, 34, c); rr(g, 66, 64, 76, 48, 22, '#1d4fa8'); circle(g, 89, 86, 7, c); circle(g, 119, 86, 7, c); line(g, c, 3.5, () => g.arc(104, 93, 8, .3, 2.84));
    word(g, 'pip', 256, 98, 130, `600 $ ${FAT}`, c);
  }],
  kinetik: [410, 150, ['Wordmark', 'Sleek', 'Minimal', 'Robotics'], (g, w, h) => {
    bg(g, w, h, '#17191d'); const c = '#8ff0cf';
    line(g, c, 5, () => { g.arc(74, 75, 15, 0, 7); g.moveTo(133, 75); g.arc(118, 75, 15, 0, 7); g.moveTo(89, 75); g.lineTo(103, 75); }); word(g, 'kinetik', 262, 74, 214, `300 $ ${GROT}`, '#e6e8ea');
  }],
  unit: [290, 166, ['Wordmark', 'Industrial', 'Typography'], (g, w, h) => {
    bg(g, w, h, '#1b1d22'); const px = (x, y) => rr(g, x, y, 13, 13, 1, '#eceef0');
    const L = {O: ['1111', '1001', '1001', '1001', '1111'], R: ['1111', '1001', '1111', '1010', '1001'], E: ['1111', '1000', '1110', '1000', '1111']};
    let x = 46; for (const k of 'ORE') { L[k].forEach((r, j) => [...r].forEach((v, i) => +v && px(x + i * 14, 48 + j * 14))); x += 68; }
  }],
  arm: [340, 206, ['Object', 'Robotics', 'Industrial'], (g, w, h) => {
    bg(g, w, h, fade(g, 0, 0, 0, h, '#eceded', '#bfc3c5'));
    const steel = (x0, x1) => fade(g, x0, 0, x1, 0, '#14161a', '#5d646c', '#23272d', '#0c0d10');
    g.fillStyle = steel(140, 206); g.fillRect(142, 0, 62, 66); g.beginPath(); g.moveTo(112, 56); g.lineTo(234, 56); g.lineTo(252, 108); g.lineTo(252, 150); g.lineTo(222, 150); g.lineTo(208, 118); g.lineTo(138, 118); g.lineTo(124, 150); g.lineTo(94, 150); g.lineTo(94, 108); g.closePath(); g.fillStyle = steel(94, 252); g.fill();
    for (const x of [6, 262]) { g.fillStyle = steel(x, x + 72); g.beginPath(); g.roundRect(x, 70, 72, 150, 22); g.fill(); line(g, 'rgba(255,255,255,.22)', 2, () => { g.moveTo(x + 10, 118); g.lineTo(x + 62, 118); g.moveTo(x + 10, 126); g.lineTo(x + 62, 126); }); }
    circle(g, 173, 86, 17, '#0b0c0f'); line(g, '#7a828b', 2, () => g.arc(173, 86, 17, 0, 7)); circle(g, 173, 86, 6, '#e5563a');
  }, 4],

  /* Not on the first board: these are what suggestions draw from. */
  mellow: [360, 170, ['Wordmark', 'Rounded', 'Friendly', 'Startup'], (g, w, h) => { bg(g, w, h, '#ffb8d2'); word(g, 'mellow', w / 2, h / 2, 262, `600 $ ${FAT}`, '#6b1236', -.04); }],
  fable: [320, 190, ['Wordmark', 'Serif', 'Editorial'], (g, w, h) => { bg(g, w, h, '#20402f'); word(g, 'Fable & Sons', w / 2, h / 2, 246, `400 $ ${SERIF}`, '#e8f0d8', -.02); }],
  halfday: [340, 150, ['Wordmark', 'Grotesk', 'Minimal', 'Startup'], (g, w, h) => { bg(g, w, h, '#f0f0ee'); word(g, 'halfday', 186, 72, 196, `700 $ ${GROT}`, '#111', -.05); g.fillStyle = '#ff5a1f'; g.beginPath(); g.arc(62, 75, 20, Math.PI / 2, Math.PI * 1.5); g.fill(); }],
  north: [400, 130, ['Wordmark', 'Industrial', 'Sleek'], (g, w, h) => { bg(g, w, h, '#ff5a1f'); word(g, 'NORTHYARD', w / 2, h / 2, 316, `600 $ ${FAT}`, '#1b0f08', -.02); }],
  ampersand: [230, 280, ['Typography', 'Serif', 'Editorial'], (g, w, h) => { bg(g, w, h, '#f3c9b8'); word(g, '&', w / 2, h / 2, 168, `400 $ ${SERIF}`, '#8c1f2b'); }],
  weights: [260, 300, ['Typography', 'Grotesk', 'Gridlines'], (g, w, h) => {
    bg(g, w, h, '#f4f4f2'); line(g, '#e5563a', 1, () => { for (const y of [82, 122, 218]) { g.moveTo(0, y); g.lineTo(w, y); } for (const x of [36, 224]) { g.moveTo(x, 0); g.lineTo(x, h); } }); word(g, 'Rg', w / 2, 158, 180, `700 $ ${GROT}`, '#111');
  }],
  poster: [240, 320, ['Typography', 'Grotesk', 'Bright', 'Editorial'], (g, w, h) => { bg(g, w, h, '#1f35d6'); ['Loud', 'type,', 'quiet', 'room'].forEach((t, i) => word(g, t, 26 + [78, 82, 84, 82][i], 52 + i * 62, [156, 164, 168, 164][i], `700 $ ${GROT}`, '#f2f3ff', -.05)); }],
  numerals: [330, 170, ['Typography', 'Geometric', 'Minimal'], (g, w, h) => { bg(g, w, h, '#111'); word(g, '0369', w / 2, h / 2, 250, `300 $ ${GROT}`, '#f4f4f4', -.02); }],
  stairs: [200, 200, ['Icon', 'Geometric', 'Startup'], (g, w, h) => { bg(g, w, h, '#0f7a55'); for (let i = 0; i < 4; i++) { g.fillStyle = '#d9f7e3'; g.fillRect(48 + i * 26, 126 - i * 26, 26, 26 + i * 26); } }],
  eclipse: [200, 200, ['Icon', 'Minimal', 'Sleek', 'Startup'], (g, w, h) => { bg(g, w, h, '#ece9fb'); circle(g, 100, 100, 54, '#3a1d86'); circle(g, 120, 84, 40, '#ece9fb'); }],
  sprout: [200, 200, ['Icon', 'Organic', 'Friendly', 'Startup'], (g, w, h) => { bg(g, w, h, '#d6f26a'); g.fillStyle = '#23400f'; for (const s of [1, -1]) { g.save(); g.translate(100, 104); g.scale(s, 1); g.beginPath(); g.moveTo(4, 0); g.bezierCurveTo(6, -44, 34, -56, 60, -54); g.bezierCurveTo(60, -20, 38, 0, 4, 0); g.fill(); g.restore(); } g.fillRect(94, 96, 12, 58); }],
  bolt: [200, 200, ['Icon', 'Bright', 'Industrial', 'Startup'], (g, w, h) => { bg(g, w, h, '#ff7a1a'); poly(g, [[116, 40], [58, 112], [94, 112], [84, 160], [142, 88], [106, 88]], '#fff4e8'); }],
  blueprint: [340, 230, ['Industrial', 'Construction', 'Lineart', 'Gridlines'], (g, w, h) => {
    bg(g, w, h, '#1d4b9c'); line(g, 'rgba(255,255,255,.16)', 1, () => { for (let x = 0; x < w; x += 17) { g.moveTo(x, 0); g.lineTo(x, h); } for (let y = 0; y < h; y += 17) { g.moveTo(0, y); g.lineTo(w, y); } });
    line(g, '#eaf1ff', 2.2, () => { g.rect(68, 85, 136, 85); g.moveTo(68, 85); g.lineTo(136, 42); g.lineTo(204, 85); g.moveTo(119, 170); g.lineTo(119, 128); g.lineTo(153, 128); g.lineTo(153, 170); g.moveTo(272, 128); g.arc(247, 128, 25, 0, 7); g.moveTo(247, 92); g.lineTo(247, 164); g.moveTo(211, 128); g.lineTo(283, 128); g.moveTo(68, 190); g.lineTo(204, 190); g.moveTo(68, 185); g.lineTo(68, 195); g.moveTo(204, 185); g.lineTo(204, 195); });
  }],
  hazard: [300, 140, ['Industrial', 'Pattern', 'Bright'], (g, w, h) => { bg(g, w, h, '#ffd21f'); for (let x = -h; x < w; x += 56) poly(g, [[x, h], [x + 28, h], [x + 28 + h, 0], [x + h, 0]], '#14130c'); }],
  rivets: [220, 220, ['Industrial', 'Object', 'Pattern'], (g, w, h) => { bg(g, w, h, fade(g, 0, 0, w, h, '#9aa3a8', '#6d767c')); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const a = 37 + x * 49, b = 37 + y * 49; circle(g, a + 2, b + 3, 13, 'rgba(0,0,0,.28)'); const o = g.createRadialGradient(a - 4, b - 5, 1, a, b, 13); o.addColorStop(0, '#f2f5f6'); o.addColorStop(1, '#7f888e'); circle(g, a, b, 13, o); } }, 6],
  label: [320, 180, ['Industrial', 'Typography', 'Minimal'], (g, w, h) => { bg(g, w, h, '#e9e7e2'); const r = rnd(8); let x = 24; while (x < 180) { const a = 1 + r() * 5; g.fillStyle = '#111'; g.fillRect(x, 24, a, 84); x += a + 1.5 + r() * 4; } word(g, 'LOT 0417', 78, 134, 108, `400 $ ${MONO}`, '#111'); word(g, 'B', 252, 80, 66, `700 $ ${GROT}`, '#111'); }],
  bot: [220, 220, ['Mascot', 'Pixel', 'Robotics', 'Friendly'], (g, w, h) => { bg(g, w, h, '#ffe27a'); ['0010000100', '0001001000', '0011111100', '0110110110', '1111111111', '1011111101', '1010000101', '0001001000'].forEach((r, y) => [...r].forEach((v, x) => { if (+v) { g.fillStyle = '#4b2bd1'; g.fillRect(35 + x * 15, 50 + y * 15, 15.4, 15.4); } })); }],
  rover: [320, 200, ['Illustration', 'Robotics', 'Lineart'], (g, w, h) => {
    bg(g, w, h, '#f7d9cc'); const c = '#3b1f2b'; g.fillStyle = '#e88f6b'; g.fillRect(0, 158, w, 50); g.lineJoin = 'round';
    rr(g, 96, 88, 120, 44, 8, '#fdf6f0'); rr(g, 176, 44, 44, 28, 6, '#fdf6f0'); line(g, c, 3, () => { g.roundRect(96, 88, 120, 44, 8); g.roundRect(176, 44, 44, 28, 6); g.moveTo(198, 72); g.lineTo(198, 88); g.moveTo(116, 88); g.lineTo(100, 58); g.lineTo(86, 62); });
    for (const x of [108, 156, 204]) { circle(g, x, 146, 18, c); circle(g, x, 146, 7, '#e88f6b'); } circle(g, 206, 58, 6, '#2d8fb3');
  }],
  hills: [340, 226, ['Landscape', 'Illustration', 'Dusk'], (g, w, h) => {
    bg(g, w, h, fade(g, 0, 0, 0, h * .75, '#24408e', '#8f7fc0', '#f2a3a0')); circle(g, w * .68, h * .4, h * .11, '#ffe9a8');
    ['#6d6aa8', '#45508a', '#28386a', '#141f40'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 2) g.lineTo(x, h * (.56 + i * .11) + Math.sin(x / w * (5 + i * 2) + i * 2) * h * .05 + Math.sin(x / w * 17 + i) * h * .012); g.lineTo(w, h); g.fill(); });
  }, 9],
  dunes: [360, 230, ['Landscape', 'Minimal', 'Organic'], (g, w, h) => { bg(g, w, h, fade(g, 0, 0, 0, h, '#f7c59f', '#fbe3c8')); [['#e79a62', 120, 24, 1], ['#c96f3f', 150, 30, 2.2], ['#8f4326', 186, 22, 3.4]].forEach(([c, y, a, s]) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 3) g.lineTo(x, y + Math.sin(x / 70 + s) * a); g.lineTo(w, h); g.fill(); }); }, 8],
  contour: [280, 280, ['Pattern', 'Lineart', 'Landscape', 'Organic'], (g, w, h) => { bg(g, w, h, '#eef3ea'); for (let i = 1; i < 15; i++) line(g, '#2c6b4f', 1.4, () => { for (let a = 0; a <= 6.3; a += .06) { const r = i * 14 + Math.sin(a * 3 + i * .25) * i * 1.8 + Math.cos(a * 2) * i * 2.2, p = [118 + Math.cos(a) * r, 150 + Math.sin(a) * r * .86]; a ? g.lineTo(...p) : g.moveTo(...p); } }); }],
  stems: [250, 336, ['Illustration', 'Organic', 'Botanical'], (g, w, h) => {
    bg(g, w, h, '#14402f'); const r = rnd(5);
    for (let i = 0; i < 9; i++) { const x = w * (.06 + i * .11), top = h * (.12 + r() * .3), lean = (r() - .5) * w * .16, c = i % 2 ? '#5fa777' : '#2f7a4f'; line(g, c, 2, () => { g.moveTo(x, h); g.quadraticCurveTo(x, h * .6, x + lean, top); }); for (let k = 0; k < 5; k++) { const t = .3 + k * .14; g.fillStyle = c; g.beginPath(); g.ellipse(x + lean * t * t + (k % 2 ? 8 : -8), h + (top - h) * t, 9.5, 3.2, k % 2 ? -.6 : .6, 0, 7); g.fill(); } circle(g, x + lean, top, 6 + r() * 5.5, i % 3 ? '#f2a3a0' : '#ffc53a'); }
  }, 5],
  tiles: [260, 260, ['Pattern', 'Geometric', 'Bright'], (g, w, h) => {
    const s = 65, col = ['#24408e', '#f4f1fa', '#f0562b', '#b9cdea'], r = rnd(11);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const a = Math.floor(r() * 4), b = (a + 1 + Math.floor(r() * 3)) % 4, t = Math.floor(r() * 4); g.save(); g.translate((x + .5) * s, (y + .5) * s); g.rotate(t * Math.PI / 2); g.translate(-s / 2, -s / 2); g.beginPath(); g.rect(0, 0, s + .5, s + .5); g.clip(); bg(g, s + 1, s + 1, col[a]); circle(g, 0, 0, s, col[b]); circle(g, 0, 0, s / 2, col[a]); g.restore(); }
  }],
  halftone: [300, 210, ['Pattern', 'Retro', 'Bright'], (g, w, h) => { bg(g, w, h, '#ffc53a'); const s = 7; for (let y = 0; y < h / s + 1; y++) for (let x = 0; x < w / s + 1; x++) { const a = x * s + (y % 2 ? s / 2 : 0), b = y * s, d = Math.hypot(a - w * .32, b - h * .3) / w; circle(g, a, b, Math.min(s * .72, Math.max(0, d * s * .85)), '#141f40'); } }],
  sunset: [220, 280, ['Retro', 'Landscape', 'Bright'], (g, w, h) => { bg(g, w, h, '#2b1647'); g.fillStyle = fade(g, 0, 60, 0, 230, '#ffd24a', '#ff4f7b'); g.beginPath(); g.arc(w / 2, 146, 82, 0, 7); g.fill(); g.fillStyle = '#2b1647'; for (let i = 0; i < 6; i++) g.fillRect(0, 150 + i * 14, w, 2 + i * 1.7); }, 5],
};

const FIRST = {island: [0, 40], specimen: [370, -14], ripple: [800, -56], headline: [850, 178], notch: [372, 230], halves: [616, 242], brackets: [900, 304], clover: [1140, 328], cove: [-34, 466], panel: [330, 494], pip: [566, 532], kinetik: [980, 566], unit: [344, 780], arm: [690, 740]};

/** Draws one picture at up to 2.4 times its board size, sharp enough for the focus view. */
const made = new Map();
export function sample(name) {
  if (!made.has(name)) made.set(name, (async () => {
    await fonts();
    const [w, h, tags, draw, noise] = ART[name], k = 2.4, c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    const g = c.getContext('2d', {willReadFrequently: !!noise}); g.scale(k, k); draw(g, w, h); if (noise) grain(g, c.width, c.height, noise);
    const blob = await new Promise(r => c.toBlob(r, 'image/webp', .92)); // Safari makes a PNG instead
    return {name, w, h, tags, blob, url: URL.createObjectURL(blob)};
  })());
  return made.get(name);
}
export const names = Object.keys(ART);
export const tagsOf = name => ART[name][2];
export const firstBoard = Object.entries(FIRST).map(([name, [x, y]]) => ({name, x, y}));
