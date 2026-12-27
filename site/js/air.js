/* What a station is playing this minute. Stations announce the song they play; this
   reads the announcement, works out whose song it is, and finds famous songs on the air.
   A web page can read it from some stations; the Android app can read it from all. */
const Air = (() => {
  /* ---- whose song is it ---- */
  let who; const key = s => plain(s).replace(/^the /, '');
  function names() {
    if (who) return who; who = new Map(); for (const a of Crate.all) for (const n of [a.name, a.ar]) if (n && key(n).length > 1 && !who.has(key(n))) who.set(key(n), a);
    for (const l of DATA.also.split('|')) { const [id, n] = l.split(':'); for (const x of n.split(',')) Crate.by[id] && who.set(key(x), Crate.by[id]) } return who;
  }
  const JUNK = /^(unknown( artist)?|various( artists)?|va|on ?air|(now|you are) (playing|listening).*|artist|track( \d+)?|title|live|\d{1,5}|www\..*|.*\.(com|net|org|fm|co)|rotana.*|mazzika.*|music|official.*|lyrics.*|كلمات.*|حصريا.*|new|radio.*|راديو.*|اذاعه.*|.*@.*)$/i;
  const NOISE = /\b(official|video|videoclip|lyrics?|letra|audio|hd|hq|4k|clip|visuali[sz]er|remaster(ed)?|explicit|clean|version|album|single|original mix|radio edit|mono|stereo|prod|full song|exclusive|new|short|intro|outro|edit|extended|dirty|main|\d{4}|\d+ ?k(bps)?)\b|كلمات|حصري|فيديو|كليب|جوده|البوم|النسخه|الاصليه|كامله/i;
  const MIXES = /\b(best of|megamix|mix(tape)?|playlist|full album|medley|collection|interview|podcast|episode|jingle|non ?stop|hour|greatest hits|set)\b|اجمل|افضل|اروع|كوكتيل|ميكس|مجموعه|البوم كامل|روائع|حلقه/i;
  const tidy = s => s.replace(/[([{][^()[\]{}]*[)\]}]/g, m => NOISE.test(plain(m.replace(/[-_/]/g, ' '))) || /^.[\w-]{4,12}.$/.test(m) && /\d/.test(m) ? ' ' : m).replace(/[([{][^()[\]{}]*$/, '').replace(/ §\d+$/, '').replace(/( (official|lyrics?|video|audio|music video|hd|hq|4k|with lyrics))+$/i, '').replace(/\s+/g, ' ').replace(/^[\s"'.,-]+|[\s"',-]+$/g, '');
  function known(p, first) {
    const W = names(), k = key(p); let a = W.get(k); if (a) return first || k.includes(' ') || a.ar ? a : null;
    for (const x of p.split(/\s*(?:,|&|;|\/|\+| x | vs\.? | feat\.? | ft\.? | featuring | with | and | و ?(?=[\u0600-\u06ff]))\s*/i)) if (x && (a = W.get(key(x))) && (first || key(x).includes(' ') || a.ar)) return a;
    return null;
  }
  function parse(raw, from = '') {
    const station = from.name || from, own = from.solo && Crate.by[from.solo];
    raw = String(raw || '').replace(/[\uFEFF\u200e\u200f\u202a-\u202e]/g, '').replace(/_+/g, ' ').replace(/\.(mp3|wav|m4a|flac|aac|ogg|wma)\b/gi, '').replace(/\sll\s/g, ' | ').replace(/\s+/g, ' ').trim(); if (raw.length < 4 || Safe.rip(raw) || Safe.bad(raw)) return null;
    let P = raw.split(/\s+[-–—]+\s+|\s*(?:\||•|~|::)+\s*|\s+[-–—]|[-–—]\s+/).map(s => s.replace(/^\d{1,3}[ .)-]+(?=\D)/, '').trim()).filter(s => s && !JUNK.test(plain(s)) && !JUNK.test(s) && key(s) !== key(station));
    if (P.length === 1) { const m = P[0].match(/^(.{2,60}) by (.{2,50})$/i); if (m) P = [m[2], m[1]] } if (P.length === 1 && own) P.unshift(own.name); if (P.length < 2) return null;
    let i = P.findIndex((p, n) => known(p, n === 0)); const a = i < 0 ? own || null : known(P[i], i === 0); if (i < 0) i = 0;
    const same = p => a && (known(p, true) === a), rest = [...P.slice(i + 1), ...P.slice(0, i).reverse()].filter(p => !same(p)); let title = '';
    for (const p of rest) { let t = tidy(p); if (a) for (const n of [a.ar, a.name]) if (n) t = t.replace(new RegExp(`(^|\\s)${n.replace(/[^\p{L}\p{N} ]/gu, '.')}(?=\\s|$)`, 'iu'), ' ').replace(/\s+/g, ' ').trim(); if (t.length > 1 && t.length < 90 && !JUNK.test(plain(t))) { title = t; break } }
    if (!title || MIXES.test(plain(title)) || a && title.length > 60) return null; const by = tidy(P[i]);
    return { title: up(title), artist: a ? (/[\u0600-\u06ff]/.test(title) && a.ar || a.name) : up(by), who: a };
  }
  /* some stations shout and some whisper */
  const up = s => s.length > 3 && s === s.toUpperCase() && /[A-Z]{3}/.test(s) || s === s.toLowerCase() && /[a-z]{3}/.test(s) ? s.toLowerCase().replace(/(^|[\s([-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : s;

  /* ---- hearing the announcement ---- */
  const app = () => !!window.LaffaAndroid?.title, zeno = u => /^https:\/\/stream\.zeno\.fm\/([\w-]+)/.exec(u)?.[1], open = u => /^https:\/\/([\w-]+\.)*(exclusive\.radio|mystreaming\.net|positivity\.radio|uber\.radio)\//.test(u), at = t => t.via || t.url;
  const can = t => !!t && t.k === 'r' && (!!zeno(at(t)) || open(at(t)) || app());
  const line = m => new EventSource('https://api.zeno.fm/mounts/metadata/subscribe/' + m), said = e => { try { return JSON.parse(e.data).streamTitle || '' } catch { return '' } };
  const one = m => new Promise(ok => { const e = line(m), end = v => { clearTimeout(t); e.close(); ok(v) }, t = setTimeout(() => end(''), 7000); e.onmessage = x => end(said(x)); e.onerror = () => end('') });
  /* the title travels inside the sound: after every so many bytes comes one that says how long the title is */
  async function inside(u) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 9000); try {
      const r = await fetch(u, { headers: { 'Icy-MetaData': '1' }, signal: c.signal, cache: 'no-store', referrerPolicy: 'no-referrer' }), gap = +r.headers.get('icy-metaint'); if (!r.ok || !(gap > 0 && gap < 70000)) return '';
      const rd = r.body.getReader(); let left = gap, need = -1, got = [], round = 0;
      for (; ;) {
        const { done, value } = await rd.read(); if (done) return ''; let i = 0;
        while (i < value.length) {
          if (left > 0) { const n = Math.min(left, value.length - i); left -= n; i += n; continue }
          if (need < 0) { need = value[i++] * 16; got = []; if (!need) { if (++round > 2) return ''; need = -1; left = gap } continue }
          got.push(value[i++]); if (got.length === need) { const s = new TextDecoder().decode(new Uint8Array(got)), m = /StreamTitle='([\s\S]*?)';/.exec(s); if (m && m[1].trim()) return m[1]; if (++round > 2) return ''; need = -1; left = gap }
        }
      }
    } catch { return '' } finally { clearTimeout(t); c.abort() }
  }
  let asked = 0; const waits = window.laffaTitle = {};
  const phone = u => new Promise(ok => { const n = ++asked, end = v => { clearTimeout(t); delete waits[n]; ok(v || '') }, t = setTimeout(() => end(''), 12000); waits[n] = end; LaffaAndroid.title(u, n) });
  const hear = t => { const u = at(t), z = zeno(u); return z ? one(z) : app() ? phone(u) : open(u) ? inside(u) : Promise.resolve('') };
  /* follow one station while it plays: tell(song) each time the song changes */
  function follow(t, tell) {
    if (!can(t)) return () => { }; let off = false, last = null, e = null, k = 0; const z = zeno(at(t));
    const got = raw => { if (off || raw === last) return; last = raw; const p = parse(raw, t); tell(p); if (p) look(p, t).then(x => x && !off && last === raw && tell(p)) };
    if (z) { e = line(z); e.onmessage = x => got(said(x)) } else (async function again() { got(await hear(t)); if (!off) k = setTimeout(again, document.hidden ? 60000 : S.lite ? 60000 : 25000) })();
    return () => { off = true; clearTimeout(k); e?.close() };
  }

  /* a song's cover, from the singer's own list. One network cuts its titles at the apostrophe: "Hips Don" is made whole when only one song fits, and gets dots when it could be several */
  const looked = new Map(), CUT = /(^| )(don|can|won|isn|ain|didn|doesn|wouldn|couldn|shouldn|aren|wasn|haven|hasn|i|you|he|she|it|that|what|there|here|let|we|they|who|how|where|n|o)$/i;
  function look(p, from) {
    if (S.lite) return Promise.resolve(null); const cuts = !!from && open(from.url || ''), k = key(p.artist) + '|' + key(p.title) + cuts; if (!looked.has(k)) looked.set(k, (async () => {
      const id = p.who?.id; if (!id) { const r = await Cat.find(p.artist + ' ' + p.title), t = r.songs.find(t => songKey(t.title) === songKey(p.title) && key(t.artist).includes(key(p.artist))); return t ? { art: t.art, big: t.big } : null }
      const { hit: t, all } = await Api.songOf(id, p.title); if (t) return { art: t.art, big: t.big }; if (!cuts || !CUT.test(p.title)) return null;
      const fit = all.filter(t => t.title.toLowerCase().replace(/’/g, "'").startsWith(p.title.toLowerCase() + "'")), keys = fit.map(t => songKey(t.title)).sort((x, y) => x.length - y.length), one = keys.length > 0 && keys.every(x => x.startsWith(keys[0])) && fit.find(t => songKey(t.title) === keys[0]);
      return one ? { art: one.art, big: one.big, title: one.title.replace(/\s*[([].*(remaster|version|edit).*$/i, '') } : { title: p.title + '…' };
    })().catch(() => null)); return looked.get(k).then(x => x && Object.assign(p, x));
  }

  /* ---- famous songs on the air this minute ---- */
  const unpack = (l, solo) => l.split('\n').filter(Boolean).map(x => { const f = x.split('\t'), a = solo ? f.shift() : 0, [id, name, url, br, cc, g] = f; return { k: 'r', id, name, cc, art: '', url: url.replace('~x', 'https://streaming.exclusive.radio/er/').replace('~z', 'https://stream.zeno.fm/'), alt: '', br: +br || 0, hls: 0, codec: 'MP3', tags: [], home: '', clicks: 0, state: '', ...(solo ? { solo: a } : { g }) } });
  const all = unpack(DATA.air), ok = t => !Safe.hidden(t.id) && Date.now() - (S.rest[t.id] || 0) > 864e5, light = t => zeno(t.url) || !S.lite;
  const board = { at: 0, slots: [] };
  /* asks stations in a mixed order until every place on the board has a famous song, then keeps listening to those stations for the next one.
     tell(place, row) when a place is filled or its song changes, tell(-1) when the search is over */
  function watch({ want = 10, half = 6, again = false }, tell) {
    let off = false, busy = 0; const lines = new Map(), A = C.arab ? half : 0, use = t => ok(t) && can(t) && light(t), pool = { a: mix(all.filter(t => t.g === 'a' && use(t))), w: mix(all.filter(t => t.g !== 'a' && use(t))) };
    const slots = !again && Date.now() - board.at < 9e4 && board.slots.length === want ? board.slots : board.slots = Array(want).fill(null), taken = p => slots.some(r => r && r.song.who.id === p.who.id), free = g => slots.findIndex((r, i) => !r && (g === 'a' ? i < A : i >= A));
    const paint = (i, r) => { tell(i, r); const p = r.song; look(p, r.st).then(x => x && !off && slots[i] === r && r.song === p && tell(i, r)) };
    const keep = (i, r) => { const z = zeno(r.st.url); if (!z || lines.size > 34) return; const e = line(z); let first = true; lines.set(r.st.id, e); e.onmessage = x => { const p = parse(said(x), r.st), f = first; first = false; if (!p?.who || p.title === r.song.raw || p.title === r.song.title) return; p.raw = p.title; r.song = p; r.since = f ? 0 : Date.now(); board.at = Date.now(); paint(i, r) } };
    const put = (i, st, song) => { song.raw = song.title; const r = slots[i] = { st, song, since: 0 }; board.at = Date.now(); keep(i, r); paint(i, r) };
    async function ask(g) {
      busy++; for (let t; !off && free(g) >= 0 && (t = pool[g].shift());) { const p = parse(await hear(t), t); if (off) return; const i = free(g); if (p?.who && i >= 0 && !taken(p) && !slots.some(r => r?.st.id === t.id)) put(i, t, p) }
      if (--busy || off) return; if (g !== 'x' && slots.includes(null) && pool.w.length) { pool.x = pool.w; const any = slots.findIndex.bind(slots); busy = 0; for (let i = 0; i < 6; i++) rest(any) } else tell(-1);
    }
    /* places the Arab stations left open go to the rest of the world */
    async function rest(any) { busy++; for (let t; !off && any(r => !r) >= 0 && (t = pool.w.shift());) { const p = parse(await hear(t), t); if (off) return; const i = any(r => !r); if (p?.who && i >= 0 && !taken(p)) put(i, t, p) } if (!--busy && !off) tell(-1) }
    if (slots.every(Boolean)) setTimeout(() => { if (off) return; slots.forEach((r, i) => { keep(i, r); tell(i, r) }); tell(-1) }); else { if (A) for (let i = 0; i < 7; i++) ask('a'); for (let i = 0; i < 6; i++) ask('w') }
    return () => { off = true; lines.forEach(e => e.close()); lines.clear() };
  }

  /* asks every station that can answer in a few letters, for finding one artist or one song */
  const swept = { at: 0, p: null };
  function sweep() {
    if (S.lite) return Promise.resolve(board.slots.filter(Boolean)); if (swept.p && Date.now() - swept.at < 6e4) return swept.p; swept.at = Date.now(); const l = all.filter(t => zeno(t.url) && ok(t)), out = [];
    return swept.p = new Promise(done => { const t = setTimeout(() => done(out), 6500); let busy = 0; const run = async () => { busy++; for (let x; x = l.shift();) { const p = parse(await hear(x), x); if (p?.who) out.push({ st: x, song: p, since: 0 }) } if (!--busy) { clearTimeout(t); done(out) } }; for (let i = 0; i < 26; i++) run() });
  }

  /* ---- stations that play one artist all day ---- */
  const solo = new Map(); for (const t of unpack(DATA.solo, true)) { const a = Crate.by[t.solo]; if (!a) continue; t.art = a.art; t.star = a.name; solo.has(t.solo) ? solo.get(t.solo).push(t) : solo.set(t.solo, [t]) }
  const stars = () => { const l = [...solo.keys()].map(id => Crate.by[id]).filter(a => solo.get(a.id).some(t => !Safe.hidden(t.id))); return C.arab ? [...l.filter(a => a.ar), ...l.filter(a => !a.ar)] : l };
  const soloOf = id => (solo.get(String(id)) || []).filter(t => !Safe.hidden(t.id));
  return { parse, names, can, hear, look, follow, watch, sweep, board, stars, soloOf, has: id => soloOf(id).length > 0 };
})();
