/* Laffa's own song list: ten million songs by 460,000 artists, in small files next to the app, so looking
   something up is reading a file and nobody is asked who is searching for what.
     a/  one file for every few artists: their songs, albums and similar artists
     w/  words: which songs and artists have this word in their name
     p/  the starts of words, for names that are half typed or misspelled
     l/  ready lists: by country, by genre, A to Z
   Made by cat/*.mjs from the open LAION-DISCO-12M song index (Apache 2.0), ListenBrainz, MusicBrainz and Wikidata (CC0). */
const Cat = (() => {
  const got = new Map(), lines = s => s ? s.split('\n').filter(Boolean) : [];
  const open = async r => { if (window.DecompressionStream) return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text(); await old(); return new TextDecoder().decode(window.gunzip(new Uint8Array(await r.arrayBuffer()))) };
  const old = () => window.gunzip ? 0 : old.p ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/gunzip.js'; s.onload = ok; s.onerror = () => { old.p = null; no(new Error('gunzip')) }; document.head.append(s) });   // Safari before 16.4
  async function read(path) { for (let i = 0; ; i++) try { const r = await fetch(`${Site.base()}${CONFIG.LIST}/${path}.z`, AbortSignal.timeout ? { signal: AbortSignal.timeout(20000) } : {}); if (r.status === 404) return ''; if (!r.ok) throw new Error(r.status); return await open(r) } catch (e) { if (i > 1 || navigator.onLine === false) throw e; await wait(500 + 900 * i) } }
  /* the last ninety files stay in memory */
  function file(path) { let p = got.get(path); if (p) { got.delete(path); got.set(path, p); return p } p = read(path); got.set(path, p); p.catch(() => got.delete(path)); if (got.size > 90) got.delete(got.keys().next().value); return p }
  const part = (s, head) => { const i = s.startsWith(head) ? 0 : s.indexOf('\n' + head) + 1; if (!i && !s.startsWith(head)) return ''; const e = s.indexOf('\n' + head[0], i + 1); return s.slice(i, e < 0 ? undefined : e) };

  /* covers come with the video. The square in the middle of the picture is the album's cover */
  const small = id => `https://i.ytimg.com/vi/${id}/${S.lite ? 'default' : 'mqdefault'}.jpg`, large = id => `https://i.ytimg.com/vi/${id}/${S.lite ? 'mqdefault' : 'hq720'}.jpg`;
  const make = (id, title, artist, aid, d, p, more) => ({ k: 'y', id, title, artist, aid, dur: parseInt(d, 36) || 0, ex: d.includes('!'), ok: d.includes('+'), p: +p || 0, art: small(id), big: large(id), url: 'https://www.youtube.com/watch?v=' + id, ...more });
  const song = l => { const f = l.split('\t'); return f.length < 5 ? null : make(f[0].slice(0, 11), f[1], f[2], f[3], f[4], f[5]) };
  const face = (id, name, ar, v, p, ok) => ({ k: 'y', id, name, ar: ar || '', ok: ok === '1', art: v ? small(v) : '', big: v ? large(v) : '', p: +p || 0 });
  const singer = l => { const f = l.slice(1).split('\t'); return face(...f) };

  /* everything about one artist */
  const pages = new Map();
  async function artist(id) {
    const c = pages.get(id); if (c) return c; const s = part(await file('a/' + Words.file(id)), '@' + id + '\t'); if (!s) throw new Error('none'); const L = s.split('\n'), [, name, ar, uc, p, cc, g, ok] = L[0].split('\t'), albums = L[2].slice(1).split('\t').filter(Boolean);
    const songs = L.slice(3).filter(Boolean).map(l => { const f = l.split('\t'), alt = f[0].slice(11), al = f[5] ? f[5].split(',').map(x => parseInt(x, 36)) : []; return make(f[0].slice(0, 11), f[1], f[2] || name, id, f[3], f[4], { ...(alt && { alt }), ...(al.length && { al }) }) });
    const o = { ...face(id, name, ar, songs[0]?.id, p, ok), uc, cc, g: g ? g.split('|') : [], url: uc ? 'https://www.youtube.com/channel/' + uc : '', like: L[1].slice(1).split('\t').filter(Boolean).map(x => { const [i, n, v] = x.split('|'); return face(i, n, '', v) }), albums, songs }; pages.set(id, o); if (pages.size > 30) pages.delete(pages.keys().next().value); return o;
  }
  const raw = name => file('l/' + name), list = async name => lines(await file('l/' + name)).map(l => l[0] === '@' ? singer(l) : song(l)).filter(Boolean);

  /* ---------- search ---------- */
  const word = async w => { const s = part(await file('w/' + Words.shard(w)), '=' + w + '\n'), o = { songs: [], artists: [] }; for (const l of lines(s).slice(1)) l[0] === '@' ? o.artists.push(singer(l)) : o.songs.push(song(l)); return o };
  const far = (a, b, max) => { if (Math.abs(a.length - b.length) > max) return 9; let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; let low = i; for (let j = 1; j <= b.length; j++) { q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); low = Math.min(low, q[j]) } if (low > max) return 9; p = q } return p[b.length] };
  /* the words someone may mean: the word itself, words it is the start of, or one that is a letter or two away */
  async function meant(w, last) {
    const k = [...w].slice(0, 2).join(''); if ([...w].length < 2) return [w]; const l = lines(part(await file('p/' + Words.hex(parseInt(Words.shard(k), 16) & 1023)), '=' + k + '\n')).slice(1).map(x => { const i = x.lastIndexOf(' '); return [x.slice(0, i), +x.slice(i + 1)] }), it = l.find(x => x[0] === w), more = last ? l.filter(x => x[0] !== w && x[0].startsWith(w)).slice(0, 3) : [];
    if (it || more.length) return it ? [w, ...more.filter(x => x[1] > it[1] - 6).slice(0, 2).map(x => x[0])] : more.map(x => x[0]); const max = w.length > 7 ? 2 : w.length > 3 ? 1 : 0, near = max ? l.map(x => [x[0], x[1] - 14 * far(w, x[0], max)]).filter(x => x[1] > 26).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]) : []; return near.length ? near : [w];
  }
  const seen = new Map();
  function find(q) { const k = plain(q); let p = seen.get(k); if (p) return p; p = look(q); seen.set(k, p); p.catch(() => seen.delete(k)); if (seen.size > 40) seen.delete(seen.keys().next().value); return p }
  async function look(q) {
    const W = Words.split(q), qk = songKey(q), none = { songs: [], artists: [] }; if (!W.length) return none; const own = W.filter(w => !Words.STOP.has(w)), use = own.length ? own : W, end = W[W.length - 1];
    const opts = new Map(await Promise.all(use.slice(0, 7).map(async w => [w, await meant(w, w === end)]))), all = [...new Set([...opts.values()].flat())], B = await Promise.all(all.map(word)), S1 = new Map(), A1 = new Map(); for (const b of B) { for (const s of b.songs) S1.set(s.id, s); for (const a of b.artists) A1.set(a.id, a) }
    /* does a name have this word, or for the word still being typed, a word that starts like it? */
    const has = (N, w) => N.includes(w) || (opts.get(w) || []).some(o => N.includes(o)) || w === end && w.length > 1 && N.some(n => n.startsWith(w));
    /* artists whose whole name was typed, and artists who have everything that was typed in their name */
    const like = (w, n) => n === w || !(opts.get(w) || [w]).includes(w) && opts.get(w).includes(n), key = s => Words.split(s).join(' '), wk = W.join(' '), exact = x => [x.a.name, x.a.ar].some(n => n && (key(n) === wk || plain(n) === plain(q)));
    const art = [...A1.values()].map(a => { const n1 = Words.all(a.name), n2 = a.ar ? Words.all(a.ar) : [], hit = n => !!n && Words.split(n).every(n => W.some(w => like(w, n))), x = { a, in1: W.every(w => has(n1, w) || has(n2, w)), len: n1.length }; x.whole = exact(x) || hit(a.name) || hit(a.ar); return x }).filter(x => x.whole || x.in1);
     art.sort((x, y) => (y.a.p + (exact(y) ? 30 : y.whole ? 10 * Math.min(2, y.len) : 0)) - (x.a.p + (exact(x) ? 30 : x.whole ? 10 * Math.min(2, x.len) : 0)));
    const score = new Map(), put = (s, n) => { const k = songKey(s.title) + '|' + s.aid, o = score.get(k); if (!o || o.n < n) score.set(k, { s, n }) }, worth = s => { const k = songKey(s.title); return s.p + (k === qk ? 24 : k.startsWith(qk) ? 7 : 0) };
    for (const s of S1.values()) { const N = Words.all(s.title + ' ' + s.artist); if (W.every(w => has(N, w))) put(s, worth(s)) }
    /* "adele hello": the artist is known, the rest is the song */
    const names = art.filter(x => x.whole).slice(0, 3); await Promise.all(names.map(async x => {
      const N = [...Words.all(x.a.name), ...Words.all(x.a.ar)], rest = W.filter(w => !N.some(n => like(w, n))), p = await artist(x.a.id).catch(() => null); if (!p) return; if (!x.a.art) Object.assign(x.a, { art: p.art, big: p.big });
      if (!rest.length) return p.songs.slice(0, 24).forEach((s, i) => put(s, s.p + (exact(x) ? 30 : 12) - i * .2)); const b = Words.bones(rest.join(' ')); for (const s of p.songs) { const T = Words.all(s.title); if (rest.every(w => T.includes(w) || (opts.get(w) || []).some(o => T.includes(o)) || w === end && T.some(t => t.startsWith(w)))) put(s, s.p + 34); else if (b.length > 2 && s.title.split(' / ').some(t => Words.bones(t) === b)) put(s, s.p + 26) }
    }));
    /* a name made of everyday words has its own entry, and so does an Arabic name written in the other alphabet */
    const extra = []; if (score.size < 12 || use.every(w => (B[all.indexOf(w)]?.songs.length || 0) >= 50)) extra.push('t:' + qk); const bone = Words.bones(q); if (bone.length > 2 && (score.size < 6 || /[\u0600-\u06ff]/.test(q))) extra.push('b:' + bone);
    for (const o of await Promise.all(extra.map(word))) for (const s of o.songs) put(s, worth(s) + 4);
    /* nothing has every word: take what has most of them */
    if (!score.size && W.length > 1) for (const s of S1.values()) { const N = Words.all(s.title + ' ' + s.artist), n = use.filter(w => has(N, w)).length; if (n >= Math.max(1, use.length - 1)) put(s, s.p + n * 12 - 40) }
    const songs = [...score.values()].sort((a, b) => b.n - a.n).map(x => x.s), twice = new Set(); return { songs: songs.filter(s => { const k = songKey(s.title) + '|' + plain(s.artist); return !twice.has(k) && twice.add(k) }).slice(0, 80), artists: art.slice(0, 24).map(x => x.a), sure: !!art[0] && exact(art[0]) && art[0].a.id };
  }
  return { raw, artist, list, find, make, face, small, large, clear: () => { got.clear(); pages.clear(); seen.clear() } };
})();
