// A small picture of a whole board, drawn on a canvas: every thing in its place, with the groups behind.
// Pins and Figma frames are plain tiles, because only Pinterest and Figma can show what's in them.
import {areas, box} from './groups.js';
import {inkOf} from './color.js';

/** The lines of a text that fit in a box, broken between words. */
function wrap(g, text, wide, most) {
  const out = [];
  for (const line of text.split('\n')) {
    let now = '';
    for (const word of line.split(' ')) { const next = now ? now + ' ' + word : word; if (now && g.measureText(next).width > wide) { out.push(now); now = word; } else now = next; if (out.length >= most) return out; }
    out.push(now); if (out.length >= most) return out;
  }
  return out;
}

/**
 * Draws a board's things. `imageOf(src)` gives an image's file or nothing, and `readable(hex)` a color that shows on the board.
 * `colors` has {field, press, ink}. Returns false when a picture was missing, so it's worth drawing again later.
 */
export async function drawPreview(canvas, items, {imageOf, readable, colors}) {
  const pad = canvas.width * .05, page = document.createElement('canvas'), g = page.getContext('2d'); let whole = true;
  page.width = canvas.width; page.height = canvas.height;
  g.fillStyle = colors.field; g.fillRect(0, 0, page.width, page.height);
  if (items.length) {
    const b = box(items), w = Math.max(1, b.X - b.x), h = Math.max(1, b.Y - b.y), z = Math.min((page.width - 2 * pad) / w, (page.height - 2 * pad) / h, 2);
    const X = v => (v - (b.x + b.X) / 2) * z + page.width / 2, Y = v => (v - (b.y + b.Y) / 2) * z + page.height / 2;
    g.globalAlpha = .06; g.fillStyle = colors.ink; for (const a of areas(items).values()) g.fillRect(X(a.x), Y(a.y), (a.X - a.x) * z, (a.Y - a.y) * z); g.globalAlpha = 1;
    // The pictures are read a few at a time, and only as large as they're drawn, so a big board doesn't fill the memory.
    const pics = items.filter(i => i.type === 'image'), ready = new Map();
    const read = async i => {
      const f = await imageOf(i.src).catch(() => null); if (!f) { whole = false; return; }
      const wide = Math.max(1, Math.ceil(Math.max(i.w, i.h * (i.r || i.w / i.h)) * z));
      ready.set(i, await createImageBitmap(f, {resizeWidth: wide, resizeQuality: 'medium'}).catch(() => createImageBitmap(f)).catch(() => null));
    };
    await Promise.all(Array.from({length: 6}, async () => { while (pics.length) await read(pics.shift()); }));
    for (const i of items) {
      const x = X(i.x), y = Y(i.y), w = i.w * z, h = i.h * z;
      g.save();
      if (i.type === 'type') {
        g.fillStyle = readable(i.hex); g.font = `${i.size * z}px "${i.font}", Geist, sans-serif`; g.textBaseline = 'top';
        i.text.split('\n').forEach((t, n) => g.fillText(t, x, y + n * i.size * z * 1.05)); g.restore(); continue;
      }
      g.beginPath(); g.roundRect(x, y, w, h, Math.min(3, w / 8, h / 8)); g.clip();
      if (i.type === 'image') {
        const p = ready.get(i);
        if (!p) { g.fillStyle = i.pal?.[0]?.hex || colors.press; g.fillRect(x, y, w, h); }
        else {
          const k = Math.max(w / p.width, h / p.height), pw = p.width * k, ph = p.height * k;
          if (i.flip) { g.translate(2 * x + w, 0); g.scale(-1, 1); }
          g.drawImage(p, x + (w - pw) / 2, y + (h - ph) / 2, pw, ph); p.close();
          if (i.gray) { g.globalCompositeOperation = 'saturation'; g.fillStyle = '#000'; g.fillRect(x, y, w, h); }
        }
      } else {
        const plain = i.type === 'pin' || i.type === 'figma', back = plain ? colors.press : i.hex; g.fillStyle = back; g.fillRect(x, y, w, h);
        const text = i.type === 'note' ? i.text : i.type === 'pin' ? 'Pinterest' : i.type === 'figma' ? i.title || 'Figma' : '';
        if (text) {
          const size = (i.px || 16) * z, inset = 16 * z; g.fillStyle = plain ? colors.ink : inkOf(i); g.font = `${size}px Geist, sans-serif`; g.textBaseline = 'top';
          wrap(g, text, w - 2 * inset, Math.max(1, Math.floor((h - 2 * inset) / size / 1.35))).forEach((t, n) => g.fillText(t, x + inset, y + inset + n * size * 1.35));
        }
      }
      g.restore();
    }
  }
  canvas.getContext('2d').drawImage(page, 0, 0); // all at once, so an old preview stays until the new one is done
  return whole;
}
