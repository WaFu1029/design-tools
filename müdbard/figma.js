// Figma links, and what Figma puts on the clipboard. No page code here.
// A link becomes Figma's own embed, which shows a file to anyone its sharing settings let in.

/** What a Figma link points to: {kind, key, node, title}, or null. Takes share links, Dev Mode links, embed links and embed code. */
export function figmaOf(text) {
  const code = text.match(/<iframe[^>]*\ssrc="([^"]+)"/i)?.[1].replace(/&amp;/g, '&');
  let u; try { u = new URL(code || (/^https?:/i.test(text) ? text : 'https://' + text)); } catch { return null; }
  if (!/^((www|embed)\.)?figma\.com$/.test(u.hostname)) return null;
  if (u.pathname === '/embed') { const inner = u.searchParams.get('url') || ''; return /^https?:\/\/[^/]*figma\.com\/(?!embed\b)/.test(inner) ? figmaOf(inner) : null; }
  const m = u.pathname.match(/^\/(design|file|board|proto|slides|deck)\/([A-Za-z0-9]{10,64})(?:\/branch\/([A-Za-z0-9]{10,64}))?(?:\/([^/]*))?/); if (!m) return null;
  let title = ''; try { title = decodeURIComponent(m[4] || '').replace(/-+/g, ' ').trim().slice(0, 200); } catch { /* A broken name is no name. */ }
  const node = (u.searchParams.get('node-id') || '').replace(/:/g, '-');
  return {kind: m[1] === 'file' ? 'design' : m[1], key: m[3] || m[2], node: isNode(node) ? node : '', title};
}
export const isNode = n => typeof n === 'string' && n.length < 200 && /^I?\d+-\d+(;\d+-\d+)*$/.test(n);
export const isFigma = i => /^(design|board|proto|slides|deck)$/.test(i.kind) && /^[A-Za-z0-9]{10,64}$/.test(i.key) && (!i.node || isNode(i.node));

const at = i => i.node ? `node-id=${encodeURIComponent(i.node)}` : '';
export const pageOf = i => `https://www.figma.com/${i.kind}/${i.key}/${at(i) && '?' + at(i)}`;
/** The embed, without Figma's own bars, so a frame looks like a picture. */
export const embedOf = i => `https://embed.figma.com/${i.kind}/${i.key}?${[at(i), 'embed-host=mudbard', 'footer=false', 'page-selector=false', 'viewport-controls=false'].filter(Boolean).join('&')}`;

/** Layers copied with Figma's Copy as SVG arrive as text. */
export const isSvg = t => /^(<\?xml[^>]*>\s*)?<svg[\s>][\s\S]*<\/svg>$/i.test(t);
/** A plain copy in Figma only means something to Figma: it says so in the page part of the clipboard. */
export const isLayers = html => html.includes('(figmeta)');
