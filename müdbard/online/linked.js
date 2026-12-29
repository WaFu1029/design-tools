// Which AI apps someone has allowed into their account, so the page can say so.
// The sign-in server keeps this list. An app stays on it even if it is later removed on the app's own side.
const KEEP = 'mudbard-linked', NONE = {names: [], keys: new Set()};

/** `changed(names, added)` runs when the list changes. `added` names an app that was allowed since the last look. */
export function linkedApps(changed) {
  let db = null, last = NONE, looked = false, timer = 0;
  try { last = {...NONE, names: JSON.parse(localStorage.getItem(KEEP)) || []}; } catch {}
  const keep = names => { try { names.length ? localStorage.setItem(KEEP, JSON.stringify(names)) : localStorage.removeItem(KEEP); } catch {} };
  async function look() {
    const client = db; if (!client) return;
    const {data, error} = await client.auth.oauth.listGrants().catch(error => ({error}));
    if (error || !Array.isArray(data) || client !== db) return; // can't tell right now, so leave things as they are
    const named = data.map(g => ({name: String(g.client?.name || 'an AI app').slice(0, 40), key: `${g.client?.id} ${g.granted_at}`})); // allowing the same app again gives it a new time
    const names = [...new Set(named.map(g => g.name))], added = looked ? named.find(g => !last.keys.has(g.key))?.name : undefined, same = String(names) === String(last.names);
    last = {names, keys: new Set(named.map(g => g.key))}; looked = true; keep(names);
    if (added || !same) changed(names, added);
  }
  const back = () => { if (!document.hidden) look(); };
  return {
    names: () => last.names,
    /** Call once someone is signed in. Looks now, and again each time they come back to the page. */
    start(client) { db = client; look(); addEventListener('focus', back); document.addEventListener('visibilitychange', back); },
    /** Looks every few seconds while the steps are showing, since the app may be open right beside this page. */
    watch(on) { clearInterval(timer); if (on) { look(); timer = setInterval(back, 4000); } },
    stop() { db = null; last = NONE; looked = false; clearInterval(timer); keep([]); removeEventListener('focus', back); document.removeEventListener('visibilitychange', back); },
  };
}
