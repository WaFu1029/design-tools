// The Supabase project that keeps boards for people who sign in. Both values are public by design:
// what each person can reach is decided by the rules in supabase/migrations.
const local = ['127.0.0.1', 'localhost'].includes(location.hostname) && localStorage.getItem('mudbard-local');
export const API = local ? 'http://127.0.0.1:54321' : 'https://zjjocijpvpdqqvuserzw.supabase.co';
export const KEY = local || 'sb_publishable_zREszGSPiIV1osct1H1ang_bIUHxPsQ';
export const CONNECTOR = API + '/functions/v1/mcp';

let client = null;
/** Loads Supabase's library the first time it is needed. */
export function supabase() {
  return client ||= new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = new URL('vendor/supabase.js', import.meta.url); s.onerror = no;
    s.onload = () => ok(window.supabase.createClient(API, KEY, {auth: {flowType: 'pkce'}}));
    document.head.append(s);
  });
}
