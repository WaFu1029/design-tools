// Image and logo search for the page itself, no AI app needed. All of it needs someone signed in.
import {CONNECTOR, KEY} from './config.js';

async function ask(db, what, body) {
  const {data: {session}} = await db.auth.getSession();
  if (!session) throw Object.assign(new Error('Sign in to search.'), {signIn: true});
  const r = await fetch(`${CONNECTOR}/${what}`, {method: 'POST', headers: {'content-type': 'application/json', apikey: KEY, authorization: `Bearer ${session.access_token}`}, body: JSON.stringify(body)});
  if (r.ok) return r;
  const {message} = await r.json().catch(() => ({}));
  throw r.status === 401 ? Object.assign(new Error('Sign in again to search.'), {signIn: true}) : new Error(message || 'Search is not answering right now.');
}

/** Results for some words, 12 images a page, with matching logos first: [{kind, title, url, thumb, r, tags, page, credit, license}] */
export const find = async (db, words, page = 1) => (await (await ask(db, 'find', {words, page})).json()).found;

/** The image file behind a result's url, or behind any image or page link someone pastes. */
export async function grab(db, url) {
  const r = await ask(db, 'grab', {url}), page = r.headers.get('x-page');
  return {blob: await r.blob(), page: page ? decodeURI(page) : ''};
}

/** The number of the pin behind a link, short pin.it links included. */
export const pinOf = async (db, url) => (await (await ask(db, 'pin', {url})).json()).pin;
