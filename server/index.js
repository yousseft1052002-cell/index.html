/* Laffa's server. The website's files are served by Cloudflare without running this code.
   Only /api/ comes here, and it is answered by one small database (store.js) that holds the
   accounts, the payments and the ads. A second one (vault.js) keeps the backups. */
import { Store } from './store.js';
import { Vault } from './vault.js';
export { Store, Vault };

const OPEN = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT, DELETE', 'access-control-max-age': '86400' };

export default {
  async fetch(req, env) {
    const url = new URL(req.url); if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    /* the phone app asks from its own address, so the listeners' part is open to other origins. It uses no cookies.
       The admin part answers this website only */
    const admin = url.pathname.startsWith('/api/admin/'); if (req.method === 'OPTIONS') return new Response(null, { status: admin ? 403 : 204, headers: admin ? {} : OPEN });
    const h = new Headers(req.headers); h.set('x-cc', req.cf?.country || ''); h.set('x-ip', req.headers.get('cf-connecting-ip') || ''); let r;
    /* the database is made close to its listeners: 'me' is the Middle East */
    try { r = await env.STORE.get(env.STORE.idFromName('laffa'), { locationHint: 'me' }).fetch(new Request(req, { headers: h })) }
    catch (e) { console.error(e); r = Response.json({ error: 'busy' }, { status: 503 }) }
    r = new Response(r.body, r); r.headers.set('x-content-type-options', 'nosniff'); r.headers.set('x-robots-tag', 'noindex'); r.headers.set('referrer-policy', 'no-referrer'); if (!admin) for (const k in OPEN) r.headers.set(k, OPEN[k]); return r;
  }
};
