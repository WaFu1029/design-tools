// Which AI apps someone has allowed into their account, and whether each still comes by.
// The sign-in server keeps the list. An app stays on it after it is removed on the app's own side, and nothing tells us,
// so an app only counts as connected while it has been here in the last week.
const KEEP = 'mudbard-linked', WEEK = 7 * 864e5;
const on = a => !a.seen || Date.now() - a.seen < WEEK; // without a time we can't tell, so go by the permission alone

/** `changed(added)` runs when the list changes. `added` names an app that was allowed since the last look. */
export function linkedApps(changed) {
  let db = null, apps = [], keys = null, timer = 0;
  try { apps = JSON.parse(localStorage.getItem(KEEP)).filter(a => a?.name && Array.isArray(a.ids)); } catch {}
  const keep = () => { try { apps.length ? localStorage.setItem(KEEP, JSON.stringify(apps)) : localStorage.removeItem(KEEP); } catch {} };
  async function look() {
    const client = db; if (!client) return;
    const [grants, visits] = await Promise.all([client.auth.oauth.listGrants(), client.rpc('app_visits')]).catch(error => [{error}, {}]);
    const old = visits.error?.code === 'PGRST202'; // the page can be ahead of its database
    if (grants.error || !Array.isArray(grants.data) || visits.error && !old || client !== db) return; // can't tell right now, so leave things as they are
    const seen = new Map((visits.data || []).map(v => [v.client_id, Date.parse(v.last_seen)])), byName = new Map(), now = new Set();
    let added;
    for (const g of grants.data) {
      const name = String(g.client?.name || 'An AI app').slice(0, 40), id = g.client?.id, key = `${id} ${g.granted_at}`; // allowing the same app again gives it a new time
      now.add(key); if (keys && !keys.has(key)) added = name;
      // An app that adds Müdbard again can count as a new one, so apps with the same name go together.
      const a = byName.get(name) || {name, ids: [], seen: 0}; a.ids.push(id); if (!old) a.seen = Math.max(a.seen, seen.get(id) || 0, Date.parse(g.granted_at) || 1); byName.set(name, a);
    }
    const was = JSON.stringify(apps); apps = [...byName.values()].sort((a, b) => b.seen - a.seen || (a.name < b.name ? -1 : 1)); keys = now; keep();
    if (added || JSON.stringify(apps) !== was) changed(added);
  }
  const back = () => { if (!document.hidden) look(); };
  return {
    /** [{name, seen, on}], the latest first. `seen` is 0 when that isn't known. */
    list: () => apps.map(a => ({name: a.name, seen: a.seen, on: on(a)})),
    /** Ends what an app was allowed. It can't renew its sign-in after this, and the one it has lasts an hour at most. */
    async remove(name) {
      for (const clientId of apps.find(a => a.name === name)?.ids || []) { const {error} = await db.auth.oauth.revokeGrant({clientId}); if (error) throw error; }
      await look();
    },
    /** Call once someone is signed in. Looks now, and again each time they come back to the page. */
    start(client) { db = client; look(); addEventListener('focus', back); document.addEventListener('visibilitychange', back); },
    /** Looks every few seconds while the steps are showing, since the app may be open right beside this page. */
    watch(on) { clearInterval(timer); if (on) { look(); timer = setInterval(back, 4000); } },
    stop() { db = null; apps = []; keys = null; clearInterval(timer); keep(); removeEventListener('focus', back); document.removeEventListener('visibilitychange', back); },
  };
}
