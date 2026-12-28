// The page an AI app sends people to when they connect Müdbard: sign in, then allow or refuse.
import {supabase} from './config.js';

const $ = id => document.getElementById(id);
const el = (tag, text) => { const e = document.createElement(tag); e.textContent = text; return e; };
function show(title, lines, buttons = []) {
  $('title').textContent = title; $('what').replaceChildren(...lines.map(l => typeof l === 'string' ? el('p', l) : l));
  $('acts').replaceChildren(...buttons.map(([t, run, main]) => {
    const b = el('button', t); b.type = 'button'; b.className = main ? 'btn pri' : 'btn';
    b.onclick = async () => {
      for (const x of $('acts').children) x.disabled = true;
      try { await run(); } catch (e) { console.warn(e); show('That didn’t work', ['Go back to your AI app and connect Müdbard again.']); }
    };
    return b;
  }));
}
const list = items => { const u = document.createElement('ul'); u.append(...items.map(i => el('li', i))); return u; };
const ok = ({data, error}) => { if (error) throw error; return data; };
/** Only ever leaves for an address the sign-in server handed over, and never for a script. */
const leave = url => { if (/^(javascript|data|blob|vbscript):/i.test(url.trim())) throw 0; location.href = url; };

async function start() {
  if (top !== self) return show('Open this page on its own', ['For your safety, connecting doesn’t work inside another site.']);
  const q = new URLSearchParams(location.search), id = q.get('authorization_id');
  if (!id) return show('Nothing to connect', ['This page opens by itself when you connect Müdbard in an AI app.']);
  const db = await supabase(), session = ok(await db.auth.getSession()).session; // also finishes a sign-in that just came back
  const here = `${location.origin}${location.pathname}?authorization_id=${encodeURIComponent(id)}`;
  history.replaceState(null, '', here);
  const google = async () => ok(await db.auth.signInWithOAuth({provider: 'google', options: {redirectTo: here, queryParams: {prompt: 'select_account'}}}));
  if (!session) return show('Sign in to Müdbard', [
    ...(q.has('error') ? ['Signing in didn’t work. Try again.'] : []),
    'An app wants to connect to your boards. Sign in first, and you’ll see which one before anything is shared.',
  ], [['Continue with Google', google, true]]);

  const {data: d, error} = await db.auth.oauth.getAuthorizationDetails(id);
  if (error) return show('This request has expired', ['Go back to your AI app and connect Müdbard again.']);
  if (!('authorization_id' in d)) return leave(d.redirect_url); // allowed before
  let place = d.redirect_uri || ''; try { const u = new URL(place); place = u.host || u.protocol; } catch {}
  show(`Connect ${d.client?.name || 'an app'} to Müdbard?`, [
    `You’re signed in as ${session.user.email}. If you allow it, this app can:`,
    list(['See all your boards and the images on them', 'Add images, notes and colors, and make new boards', 'Rearrange and remove things on your boards']),
    `It will send you back to ${place}. Only continue if you know that address and started this yourself.`,
  ], [
    ['Use another account', async () => { await db.auth.signOut({scope: 'local'}); await google(); }],
    ['Don’t allow', async () => leave(ok(await db.auth.oauth.denyAuthorization(id, {skipBrowserRedirect: true})).redirect_url)],
    ['Allow', async () => leave(ok(await db.auth.oauth.approveAuthorization(id, {skipBrowserRedirect: true})).redirect_url), true],
  ]);
}
start().catch(e => { console.warn(e); show('Müdbard can’t be reached', ['Check your connection, then reload this page.']); });
