// Deletes someone's account for good, with everything in it. The database refuses while any of their image files are left,
// because those don't go with the account, so an account is never gone with files behind it. If this stops halfway,
// running it again finishes it.
export async function deleteAccount(db, user) {
  const files = db.storage.from('images');
  const ok = ({data, error}) => { if (error) throw error; return data; };
  for (let n = 0; n < 5; n++) {
    if (ok(await db.rpc('delete_account'))) return; // asked before touching any file, so a server that can't do this loses nothing
    for (;;) {
      const some = ok(await files.list(user, {limit: 1000})); if (!some.length) break;
      const gone = ok(await files.remove(some.map(f => `${user}/${f.name}`))); if (!gone.length) throw new Error('The image files could not be removed');
    }
  }
  throw new Error('New image files kept arriving');
}
