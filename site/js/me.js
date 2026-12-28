/* Who is listening: signing up and in, the saved library on every device, and what the server says about plans and ads.
   The sign-in stays on this device, so the app opens and the downloads play with no internet too. */
const Me = (() => {
  const K = 'laffa-acc', KB = 'laffa-base', PARTS = ['liked', 'stations', 'artists', 'lists', 'hide']; let a = {}; try { a = JSON.parse(localStorage.getItem(K)) || {} } catch { }
  const tell = n => document.dispatchEvent(new CustomEvent(n)), read = () => { try { return JSON.parse(localStorage.getItem(K)) || {} } catch { return {} } };
  /* a page that is signed out never wipes the sign-in of another tab */
  let gone = ''; const put = () => { if (!a.token) { const t = read().token; if (t && t !== gone) return } try { localStorage.setItem(K, JSON.stringify(a)) } catch { } };
  /* signed in or out in another tab: this one follows */
  addEventListener('storage', e => { if (e.key === K && (read().token || '') !== (a.token || '')) location.reload() });
  const M = {
    get in() { return !!a.token && !!a.me }, get me() { return a.me || null }, get cfg() { return a.cfg || {} }, get ads() { return a.list || [] }, get pay() { return a.pay || {} }, get k() { return a.k || '' }, get songs() { return a.songs || [] }, get help() { return a.help || 0 }, read() { if (a.help && !a.me?.owner) { a.help = 0; put(); tell('me') } }, synced: true, ready: false,
    get plus() { const m = a.me; return !!m && (!!m.owner || !!m.plus && m.until > Date.now()) }, get seen() { return a.seen || 0 }, set seen(v) { a.seen = v; put() }
  };
  /* ---- asking the server ---- */
  async function call(method, path, body, o) {
    try { return await Site.call(method, path, body, { token: a.token, ...o }) }
    catch (e) { if (a.token && (e.code === 'signin' || e.code === 'blocked')) { const why = Site.words(e); drop(); Gate.open('in', why) } throw e }
  }
  /* what the server answers every time: who you are, the plans, the ads */
  function took(d) {
    const was = M.plus, v = a.sv; if (d.token) a.token = d.token; if (d.me) a.me = d.me; const { ready, must, open, contact, notice, plus, ads, songs } = d; a.cfg = { ready, must, open, contact, notice, plus, ads, songs }; if ('list' in d) a.list = d.list; if ('pay' in d) a.pay = d.pay; if (d.k) a.k = d.k; if ('help' in d) a.help = d.help; M.lib = d.lib; M.fresh = Date.now(); put(); if (d.me && (v !== songs || !a.songs)) licensed(songs);
    if (M.ready) { tell('me'); if (was !== M.plus) tell('me:plus') } if (notice && a.saw !== notice.id && M.in) { a.saw = notice.id; put(); setTimeout(() => dlg('From Laffa', h`<p>${notice.text}</p><button class="btn go" data-act="undlg" style="margin-top:18px;padding:0 24px">OK</button>`), 900) } return d;
  }
  /* songs with written permission. When one is taken down it leaves this device too */
  async function licensed(v) {
    try { const d = await call('GET', 'songs'); a.songs = d.songs; a.sv = v; put(); const have = new Set(d.songs.map(s => s.id)), dl = new Set(d.songs.filter(s => s.dl).map(s => s.id)); for (const t of S.down.filter(t => t.k === 'l' && !dl.has(t.id))) Files.drop(t); if (S.liked.some(t => t.k === 'l' && !have.has(t.id))) { S.liked = S.liked.filter(t => t.k !== 'l' || have.has(t.id)); save() } tell('me:songs') } catch { }
  }

  /* ---- signing up, in and out ---- */
  const tongue = () => (navigator.languages || [navigator.language || '']).some(l => /^ar/i.test(l)) ? 'ar' : 'en';
  async function up(name, email, pass) { return came(await Site.call('POST', 'signup', { name, email, key: await Key.make(email, pass), app: Site.app ? 1 : 0, lang: tongue() })) }
  async function into(email, pass) { return came(await Site.call('POST', 'signin', { email, key: await Key.make(email, pass), app: Site.app ? 1 : 0 })) }
  async function again(email, code, pass) { return came(await Site.call('POST', 'reset', { email, code, key: await Key.make(email, pass), app: Site.app ? 1 : 0 })) }
  async function arrive(code) { return came(await Site.call('POST', 'arrive', { code })) }
  function came(d) { a.songs = null; a.v = 0; took(d); sync(); return d }
  /* leaving: the library is in the account, so it leaves this device. Downloads stay */
  function drop() { gone = a.token || ''; a = { cfg: a.cfg }; put(); try { localStorage.removeItem(KB) } catch { } for (const p of PARTS) S[p] = []; S.recent = []; S.heard = {}; S.q = []; S.qi = -1; keep(); Play.clear(); M.synced = true; tell('me') }
  async function out() { await sync().catch(() => { }); const t = a.token; drop(); if (t) Site.call('POST', 'signout', null, { token: t }).catch(() => { }); Gate.open('in') }

  /* ---- the library, the same on every device ---- */
  const slim = t => { const { p, now, via, again, swap, found, ...c } = t; return c }, pack = () => Object.fromEntries(PARTS.map(p => [p, S[p].map(x => p === 'lists' ? { ...x, items: x.items.map(slim) } : slim(x))]));
  const idOf = x => (x.k || '') + x.id, last = () => { try { return JSON.parse(localStorage.getItem(KB)) || {} } catch { return {} } };
  /* three copies: how it was, how it is here, how it is there. Whatever was added or removed on either side counts */
  function mend(was = [], mine = [], theirs = []) {
    const W = new Set(was.map(idOf)), m = new Map(mine.map(x => [idOf(x), x])), t = new Map(theirs.map(x => [idOf(x), x])), add = mine.filter(x => !W.has(idOf(x)) && !t.has(idOf(x)));
    return [...add, ...theirs.filter(x => !W.has(idOf(x)) || m.has(idOf(x)))];
  }
  function mendAll(was, mine, theirs) {
    const o = {}; for (const p of PARTS) o[p] = mend(was[p], mine[p], theirs[p]); const by = l => new Map((l || []).map(x => [x.id, x])), w = by(was.lists), m = by(mine.lists), t = by(theirs.lists);
    o.lists = o.lists.map(l => { const x = m.get(l.id), y = t.get(l.id), z = w.get(l.id); return x && y ? { ...y, name: z && x.name !== z.name ? x.name : y.name, items: mend(z?.items, x.items, y.items) } : l }); return o;
  }
  let busy = null, more = false;
  function sync(look) { if (!a.token) return Promise.resolve(); if (busy) { more = true; return busy } return busy = (async () => {
    await null; try {   // the wait lets `busy` be set before it can be cleared
      for (let i = 0; i < 4; i++) {
        const was = last(), mine = pack(); if (look || M.lib > (a.v || 0) || !a.v && M.lib) { const d = await call('GET', 'library'); look = false; if (d.data && d.v > (a.v || 0)) { apply(mendAll(was, mine, d.data)); a.v = M.lib = d.v; localStorage.setItem(KB, JSON.stringify(d.data)); put(); continue } }
        const s = JSON.stringify(pack()); if (s === JSON.stringify(last()) || !a.v && PARTS.every(p => !S[p].length)) break; try { const d = await call('PUT', 'library', { v: a.v || 0, data: JSON.parse(s) }); a.v = M.lib = d.v; localStorage.setItem(KB, s); put(); if (s === JSON.stringify(pack())) break } catch (e) { if (e.code !== 'older') throw e; M.lib = e.d.v; if (e.d.data) { apply(mendAll(last(), pack(), e.d.data)); a.v = e.d.v; localStorage.setItem(KB, JSON.stringify(e.d.data)); put() } else a.v = e.d.v }
      } M.synced = true;
    } catch { } finally { busy = null; if (more) { more = false; setTimeout(sync, 400) } }
  })() }
  function apply(d) { for (const p of PARTS) S[p] = d[p] || []; keep(); tell('me:library') }
  const soon = later(() => sync(), 1500); let mark = ''; const changed = () => { if (!a.token) return; const s = JSON.stringify(pack()); if (s === mark) return; mark = s; if (s !== JSON.stringify(last())) { M.synced = false; soon() } };

  /* ---- counts: which songs are played, never by whom, and how often an ad was seen ---- */
  const plays = []; let shown = {}, told = 0, got = null;
  document.addEventListener('play:item', () => { got = null }); document.addEventListener('play:time', () => { const t = Play.cur(), k = t && t.k + t.id; if (!t || Play.live(t) || got === k || Play.st.pos < Math.min(30, (Play.st.dur || 60) * .6)) return; got = k; plays.push([`${t.k}:${t.id}`, t.title, t.artist, ...(t.k === 'y' && t.aid ? [t.aid] : [])]) });
  const adSeen = (id, tap) => { const c = shown[id] ??= [0, 0]; c[tap ? 1 : 0]++ };
  async function beat(end) { if (!a.token) return; const b = { plays: plays.splice(0, 60), ads: shown }; shown = {}; told = Date.now(); try { took(await call('POST', 'beat', b, { last: end })) } catch (e) { if (e.code === 'net' && !end) { plays.unshift(...b.plays); for (const i in b.ads) { const c = shown[i] ??= [0, 0]; c[0] += b.ads[i][0]; c[1] += b.ads[i][1] } } } if (!end && M.lib > (a.v || 0)) sync(true) }
  setInterval(() => { if (!document.hidden && Date.now() - told > 29e4) beat() }, 30000); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (plays.length || Object.keys(shown).length) beat(true) } else if (Date.now() - (M.fresh || 0) > 12e4) beat() });

  async function start() {
    a.token && a.me ? Gate.shut() : Gate.open(); if (M.in) M.ready = true; if (Site.app) await Site.find();
    try { if (a.token) { took(await call('GET', 'me')); M.ready = true; tell('me'); await sync() } else { const d = await Site.call('GET', 'config'); a.cfg = d; put(); M.ready = true; tell('me:cfg') } } catch (e) { M.ready = true; if (!M.in) Gate.fail(e) } told = Date.now(); mark = ''; changed();   // a song liked while this was starting is saved too
  }
  return Object.assign(M, { call, took, up, into, again, arrive, out, drop, sync, beat, adSeen, start, changed, mendAll, refresh: async () => took(await call('GET', 'me')), regate: start });
})();
/* every change to the library is noticed when the app saves itself */
addEventListener('laffa:kept', () => Me.changed());
