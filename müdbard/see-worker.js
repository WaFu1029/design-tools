// Turns pictures into numbers that can be compared with words, off the page's own thread so the board stays smooth.
// see.js starts a few of these and hands each one a picture at a time. It opens the files see.js already saved.
import * as ort from './seeing/ort.js';

const SIDE = 224, D = 768;
let session, random, g;
const parts = async (cache, names) => (await Promise.all(names.map(async n => (await cache.match(new URL('seeing/' + n, import.meta.url))).arrayBuffer())));
function join(list) { const out = new Uint8Array(list.reduce((s, b) => s + b.byteLength, 0)); let at = 0; for (const b of list) { out.set(new Uint8Array(b), at); at += b.byteLength; } return out; }
/** Some servers unpack .gz files on the way, so look before unpacking. */
const unzip = async b => { const u = new Uint8Array(b); return u[0] === 31 && u[1] === 139 ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b; };

async function start({cache, model, wasm, rand}) {
  const c = await caches.open(cache), [w] = await parts(c, [wasm]), [r] = await parts(c, [rand]);
  random = Float32Array.from(new Int8Array(r)); for (let i = 0; i < random.length; i += D) unit(random, i);
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = await unzip(w); ort.env.logLevel = 'error';
  session = await ort.InferenceSession.create(join(await parts(c, model)), {executionProviders: ['wasm']});
  g = new OffscreenCanvas(SIDE, SIDE).getContext('2d', {willReadFrequently: true});
}
function unit(a, at) { let s = 0; for (let i = at; i < at + D; i++) s += a[i] * a[i]; s = Math.sqrt(s) || 1; for (let i = at; i < at + D; i++) a[i] /= s; }

/** One part of a picture as {a, mu, sd}: its numbers, and how well random words fit it, which is what a real match has to beat.
    Null for a part that is all one color, which says nothing. */
async function view(img, x, y, w, h, always) {
  g.fillStyle = '#fff'; g.fillRect(0, 0, SIDE, SIDE); g.imageSmoothingQuality = 'high'; g.drawImage(img, x, y, w, h, 0, 0, SIDE, SIDE);
  const d = g.getImageData(0, 0, SIDE, SIDE).data, n = SIDE * SIDE, t = new Float32Array(n * 3); let sum = 0, sq = 0;
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) t[k * n + i] = d[i * 4 + k] / 127.5 - 1; const l = d[i * 4] * .3 + d[i * 4 + 1] * .6 + d[i * 4 + 2] * .1; sum += l; sq += l * l; }
  if (!always && sq / n - (sum / n) ** 2 < 6) return null;
  const a = Float32Array.from((await session.run({x: new ort.Tensor('float32', t, [1, 3, SIDE, SIDE])})).y.data); unit(a, 0);
  let m = 0, v = 0; const many = random.length / D;
  for (let r = 0; r < random.length; r += D) { let s = 0; for (let i = 0; i < D; i++) s += random[r + i] * a[i]; m += s; v += s * s; }
  m /= many; return {a, mu: m, sd: Math.sqrt(v / many - m * m)};
}
/** How to cut a picture so fine texture, such as halftone dots, survives being shrunk: pieces of about 350px, 12 at most. */
function grid(w, h) {
  let c = Math.max(w >= 300 ? 2 : 1, Math.round(w / 350)), r = Math.max(h >= 300 ? 2 : 1, Math.round(h / 350));
  while (c * r > 12) w / c < h / r ? c-- : r--; return [Math.max(1, c), Math.max(1, r)];
}
async function read({blob, close}) {
  const img = await createImageBitmap(blob), {width: w, height: h} = img, out = [];
  try {
    if (!close) return [await view(img, 0, 0, w, h, true)];
    const [c, r] = grid(w, h);
    for (let y = 0; y < r; y++) for (let x = 0; x < c; x++) { const v = await view(img, x * w / c, y * h / r, w / c, h / r); if (v) out.push(v); }
    return out;
  } finally { img.close(); }
}
let ready;
onmessage = async ({data}) => {
  if (data.start) { ready = start(data.start); ready.then(() => postMessage({ready: true}), e => postMessage({broken: String(e)})); return; }
  try { await ready; const views = await read(data); postMessage({id: data.id, views}, views.map(v => v.a.buffer)); } catch (e) { postMessage({id: data.id, error: String(e)}); }
};
