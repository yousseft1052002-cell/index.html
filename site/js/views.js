/* ---------- pieces every page uses ---------- */
const LISTS = new Map(); let listN = 0;
const reg = l => { const id = 'l' + (++listN); LISTS.set(id, l); return id };
const nameOf = t => t.name || t.title || '', keyOf = t => t.k + t.id;
const initial = n => [...String(n)].find(c => /[\p{L}\p{N}]/u.test(c))?.toUpperCase() || 'L';
const art = (t, cls = '', big) => { const n = nameOf(t), u = big ? t.big || t.art : t.art; return h`<span class="art ${cls}" style="--c:${hue(n)}"><i aria-hidden="true">${initial(n)}</i>${u && h`<img src="${u}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-m="${(t.am || []).join(' ')}"${(t.k === 'a' || t.k === 'l') && Files.has(t) && new Html(` data-cov="${esc(t.id)}"`)}>`}</span>` };
const covers = (r = document) => $$('img[data-cov]', r).forEach(async i => { const id = i.dataset.cov; i.removeAttribute('data-cov'); const u = await Files.link('c' + id).catch(() => ''); if (u) { i.dataset.m = ''; i.src = u } });
const EQ = h`<span class="eq" aria-hidden="true"><b></b><b></b><b></b></span>`;
const saved = t => (t.k === 'r' ? S.stations : S.liked).some(x => Play.same(x, t));
const heart = (t, l, i) => h`<button class="ic" data-act="like" data-l="${l}" data-i="${i}" aria-pressed="${saved(t) ? 'true' : 'false'}" aria-label="${t.k === 'r' ? 'Save station' : 'Like'} ${nameOf(t)}">${I('heart')}</button>`;
const more = (t, l, i) => h`<button class="ic" data-act="menu" data-l="${l}" data-i="${i}" aria-haspopup="menu" aria-label="More for ${nameOf(t)}">${I('dots')}</button>`;
const perHour = s => s.br > 0 && s.br < 900 ? `${Math.round(s.br * .45)} MB an hour` : '';
const what = s => { if (s.solo) return `Plays ${s.star} all day`; const k = kindOf(s); return k.includes('Quran and faith') ? 'Quran and faith' : s.tags.slice(0, 3).join(', ') || k[0] || 'Live radio' };
const ringP = p => h`<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" opacity=".28"/><circle cx="12" cy="12" r="9" pathLength="100" stroke-dasharray="${Math.max(3, Math.round(p * 100))} 100" transform="rotate(-90 12 12)"/></svg>`;
const getBtn = (t, l, i) => { if (!Files.can(t)) return ''; const j = Files.job(t), d = Files.has(t), n = d ? 'On this device. Options for' : j ? 'Stop downloading' : 'Download'; return h`<button class="ic dl${d ? ' done' : ''}" data-act="get" data-id="${t.id}" data-l="${l}" data-i="${i}" aria-label="${n} ${t.title}" title="${d ? 'On this device' : j ? `${Math.round(j.p * 100)}%` : 'Download'}">${d ? I('check') : j ? ringP(j.p) : I('get')}</button>` };
const byline = t => t.aid ? h`<a href="#/artist/${t.k === 'a' ? 'a' : 'y'}/${t.aid}">${t.artist}</a>` : t.artist;

const metaOf = t => h`<span class="meta">${t.dur ? mmss(t.dur) : ''}</span>`;
const song = (t, i, l, o = {}) => h`<li class="row${Play.isOn(t) ? ' cur' : ''}" data-k="${keyOf(t)}"><button class="hit" data-act="play" data-l="${l}" data-i="${i}"><span class="vh">Play ${t.title} by ${t.artist}</span></button>
  ${o.rank && h`<span class="rank">${i + 1}${o.moves && moved(o.moves[i])}</span>`}${o.flat ? '' : h`<span style="position:relative">${art(t)}${EQ}</span>`}
  <span class="txt"><b dir="auto">${t.title}</b><small dir="auto">${t.ex && h`<abbr title="Explicit">E</abbr> `}${byline(t)}${tick(t)}</small></span>
  ${metaOf(t)}${getBtn(t, l, i)}${heart(t, l, i)}${more(t, l, i)}</li>`;
const tuned = (s, i, l, o = {}) => h`<li class="row${Play.isOn(s) ? ' cur' : ''}" data-k="${keyOf(s)}"><button class="hit" data-act="play" data-l="${l}" data-i="${i}"><span class="vh">Play ${s.name}</span></button>
  <span style="position:relative">${art(s, 'rnd')}<span style="border-radius:50%;overflow:hidden;position:absolute;inset:0">${EQ}</span></span>
  <span class="txt"><b dir="auto">${s.name}</b><small dir="auto">${o.where && C.by[s.cc] ? C.by[s.cc].name + ', ' : ''}${what(s)}</small></span>
  ${perHour(s) && !o.tight && h`<span class="meta" title="${perHour(s)}">${Math.round(s.br * .45)} MB/h</span>`}${heart(s, l, i)}${more(s, l, i)}</li>`;
const row = (t, i, l, o) => t.k === 'r' ? tuned(t, i, l, o) : song(t, i, l, o);
const rows = (list, o = {}) => { const l = reg(list), n = o.max || 1e3; return h`<ol class="rows${o.c2 ? ' c2' : ''}">${list.slice(0, n).map((t, i) => row(t, i, l, o))}</ol>${list.length > n && h`<button class="btn sm more" style="margin-top:14px" data-act="moreRows" data-l="${l}" data-o="${JSON.stringify({ ...o, max: 0 })}">Show all ${list.length}</button>`}` };
const ghosts = (n = 6, c2) => h`<ol class="rows${c2 ? ' c2' : ''}" aria-hidden="true">${Array.from({ length: n }, () => h`<li class="row ghost"><span class="art"></span><span class="txt"><b>.</b><small>.</small></span></li>`)}</ol>`;
const playDot = (to, name) => h`<button class="pl" data-act="playto" data-to="${to}" aria-label="Play ${name}">${I('play')}</button>`;
const sleeve = p => h`<div class="sleeve" style="--c:${hue(p.title + 'v')}"><a href="${p.to}"><span class="cov">${art({ name: p.title, art: p.art, am: p.am })}</span><b dir="auto">${p.title}</b><small dir="auto">${p.by}</small></a>${playDot(p.to, p.title)}</div>`;
const strip = l => h`<div class="strip">${l.map(sleeve)}</div>`, wall = l => h`<div class="wall">${l.map(sleeve)}</div>`;
const face = a => h`<div class="face1"><a href="#/artist/${a.k}/${a.id}">${art(a, 'rnd')}<span class="txt"><b dir="auto"><bdi>${a.name}</bdi>${tick(a)}</b>${(a.ar && a.ar !== a.name || a.fans) && h`<small dir="auto">${a.ar || h`${short(a.fans)} fans`}</small>`}</span></a>${playDot(`#/artist/${a.k}/${a.id}`, a.name)}</div>`;
const short = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + ' million' : n >= 1e4 ? Math.round(n / 1e3) + ' thousand' : Number(n || 0).toLocaleString('en');
const folk = (l, rtl) => h`<div class="folk"${rtl === true && new Html(' dir="rtl"')}>${l.map(face)}</div>`;
const sec = (id, title, o = {}) => h`<section class="sec" id="${id}"><header>${o.play && h`<button class="secplay" data-act="playsec" aria-label="Play ${title}">${I('play')}</button>`}<h2>${title}</h2>${o.link && h`<a href="${o.link}">${o.more || 'See all'}</a>`}${o.btn}</header>${o.note && h`<p class="note">${o.note}</p>`}<div class="body">${o.body || ghosts(o.n || 6, o.c2)}</div></section>`;
/* what the lists of famous songs say about themselves */
const wholeNote = () => S.whole ? 'Whole songs, in YouTube’s player.' : 'These play in YouTube’s player, which you turned off. Tap one to turn it on.';
/* countries with a list of their own */
const LANDS = new Set(DATA.lands.split(' ')), landOf = cc => LANDS.has(cc) ? cc : 'world', hitsOf = cc => cc === 'world' ? Api.world() : Api.land(cc).then(d => d.songs);

/* famous artists with a station of their own: each one is a record, and one tap plays it */
const rec = a => { const on = Play.cur()?.solo === a.id; return h`<button class="rec${on ? ' cur' : ''}" data-act="solo" data-a="${a.id}" aria-pressed="${yn(on)}"><span class="lp">${art({ name: a.name, art: a.art }, 'rnd')}</span><span class="vh">Play</span><b dir="auto">${a.name}</b>${a.ar && h`<small lang="ar">${a.ar}</small>`}</button>` };
function playSolo(id) { const l = Air.stars(), i = l.findIndex(a => a.id === id), after = i < 0 ? l : [...l.slice(i + 1), ...l.slice(0, i)], own = Air.soloOf(id); if (own.length) Play.list([...own, ...after.map(a => Air.soloOf(a.id)[0])], 0, { shuffle: false }) }

/* famous songs on the air: whose song, and which station */
const airPic = r => h`${art({ name: r.song.artist, art: r.song.art || r.song.who.art })}${EQ}`, airTxt = r => h`<b dir="auto">${r.song.title}</b><small><a href="#/artist/y/${r.song.who.id}"><bdi>${r.song.artist}</bdi></a> on <bdi>${r.st.name}</bdi></small>`, airSay = r => `Play ${r.song.title} by ${r.song.artist} on ${r.st.name}`, isNew = r => Date.now() - r.since < 45e3;
const airRow = (r, i, l) => { const one = l || reg([r.st]), n = l ? i : 0; return h`<li class="row${Play.isOn(r.st) ? ' cur' : ''}" data-k="${keyOf(r.st)}" data-s="${r.st.id}"><button class="hit" ${l ? new Html(`data-act="play" data-l="${l}" data-i="${i}"`) : new Html(`data-act="onair" data-s="${esc(r.st.id)}"`)}><span class="vh">${airSay(r)}</span></button><span class="pic">${airPic(r)}</span>
  <span class="txt">${airTxt(r)}</span><span class="meta pre fresh"${!isNew(r) && new Html(' hidden')}>Just started</span>${heart(r.st, one, n)}${more(r.st, one, n)}</li>` };
let airMore = null;
/* fills a section with what's on the air and keeps it true while the page is open. Rows change in place, so a tap never misses */
function onAir(id, want, half) {
  let stop = () => { }; const late = new Set(), box = () => $(`#${id} .body`);
  const tell = (i, r) => {
    const b = box(), ol = b && $('ol', b); if (!ol) return stop();
    if (i < 0) { const have = Air.board.slots.filter(Boolean); if (!have.length) b.innerHTML = String(h`<p class="note">${navigator.onLine === false ? 'You’re offline. Connect to the internet to see what’s on air.' : 'No station is announcing a famous song this minute. Try again soon.'}</p>`); else $$('.ghost', ol).forEach(x => x.remove()); return }
    const li = $(`[data-s="${CSS.escape(r.st.id)}"].row`, ol); if (!li) { const w = document.createElement('div'); w.innerHTML = String(airRow(r)); const g = $$('.ghost', ol), at = ol.children[i]; (at?.classList.contains('ghost') ? at : g[0])?.replaceWith(w.firstElementChild); return lit() }
    $('.pic', li).innerHTML = String(airPic(r)); $('.txt', li).innerHTML = String(airTxt(r)); $('.hit .vh', li).textContent = airSay(r); $('.fresh', li).hidden = !isNew(r); if (isNew(r)) { const t = setTimeout(() => { late.delete(t); $('.fresh', li).hidden = !isNew(r) }, 45500); late.add(t) }
  };
  const go = again => { stop(); const b = box(); if (!b) return; b.innerHTML = String(ghosts(want, 1)); $('ol', b).removeAttribute('aria-hidden'); $$('.ghost', b).forEach(x => x.setAttribute('aria-hidden', 'true')); stop = Air.watch({ want, half, again }, tell) }; airMore = () => go(true);
  /* nothing listens while the screen is off, and an old list is asked again when it comes back */
  let on = false; const eyes = () => { if (!on) return; if (document.hidden) stop(); else go(Date.now() - Air.board.at > 9e4) }; document.addEventListener('visibilitychange', eyes);
  const see = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { see.disconnect(); on = true; go() } }, { rootMargin: '500px' }); see.observe($('#' + id)); return () => { document.removeEventListener('visibilitychange', eyes); see.disconnect(); stop(); late.forEach(clearTimeout); airMore = null };
}

/* fill a section when its music arrives; offer another try if it doesn't */
async function fill(id, load, draw, o = {}) {
  const box = $(`#${id} .body`); if (!box) return;
  try { const d = await load(); if (!box.isConnected) return; const empty = !d || (Array.isArray(d) && !d.length); if (empty && !o.empty) return $(`#${id}`)?.remove(); box.innerHTML = empty ? String(o.empty) : String(draw(d)); lit() }
  catch { if (!box.isConnected) return; if (o.quiet) return $(`#${id}`)?.remove(); reach(); box.innerHTML = String(h`<div class="oops"><p>${navigator.onLine === false ? 'You’re offline. Connect to the internet and try again.' : 'This list didn’t load. Check your connection and try again.'}</p><button class="btn sm">Try again</button></div>`); $('button', box).onclick = () => { box.innerHTML = String(ghosts(o.n || 6, o.c2)); fill(id, load, draw, o) } }
}
/* some previews and work networks block outside music; say so once */
async function reach() { if (reach.done) return; reach.done = 1; let ok = false; try { await fetch('https://de1.api.radio-browser.info/json/stats'); ok = true } catch { } if (!ok && navigator.onLine !== false && !$('.banner')) $('#main').insertAdjacentHTML('afterbegin', `<p class="banner">Laffa can’t reach any music from here. If you’re looking at a preview, download the file and open it in Chrome, Edge or Safari.</p>`) }

/* ---------- a country under its own sky ---------- */
const WORD = { dawn: 'Sunrise', day: 'Daytime', dusk: 'Sunset', night: 'Night' };
const PLACES = [['US', 'California', 'Los Angeles', 'America/Los_Angeles', 34, -118.2], ['US', 'Hawaii', 'Honolulu', 'Pacific/Honolulu', 21.3, -157.9], ['US', 'Alaska', 'Anchorage', 'America/Anchorage', 61.2, -149.9], ['US', 'Colorado', 'Denver', 'America/Denver', 39.7, -105], ['CA', 'British Columbia', 'Vancouver', 'America/Vancouver', 49.3, -123.1], ['AU', 'Western Australia', 'Perth', 'Australia/Perth', -31.9, 115.9], ['MX', 'Baja California', 'Tijuana', 'America/Tijuana', 32.5, -117], ['BR', 'Amazonas', 'Manaus', 'America/Manaus', -3.1, -60]].map(([cc, state, city, z, la, lo]) => ({ cc, state, city, z, p: [la, lo] }));
function poster(c, o = {}) {
  const pl = o.place, p = pl ? pl.p : c.p, a = Sky.height(p[0], p[1]), ph = o.ph || Sky.phase(p[0], p[1]), k = C.clock(pl ? pl.z : c.z), y = Math.max(-.12, Math.min(1, a / 62)), x = { dawn: '17%', day: '40%', dusk: '56%', night: '62%' }[ph];
  return h`<button class="poster${o.big ? ' big' : ''}${!o.big && Tuner.cc === c.c ? ' cur' : ''}" data-sky="${ph}" style="--c:${LAND[c.k]};--y:${y.toFixed(2)};--x:${x}" data-act="go" data-cc="${c.c}" data-pl="${pl ? PLACES.indexOf(pl) : ''}">
    <span class="cl">${o.big ? o.word : h`${k.t}<small>${k.m}</small>`}</span>${o.big && h`<span class="wh">${k.t} ${k.m} in ${pl ? pl.city : c.city}</span>`}<span class="disk"></span><svg viewBox="0 0 100 100" aria-hidden="true"><path d="${c.s || 'M50 35a15 15 0 1 0 .1 0z'}"/></svg>
    ${!o.big && S.heard[c.c] && h`<span class="hd" title="You’ve listened here"></span>`}<span class="nm">${c.name}</span></button>`;
}
function fourSkies() {
  const all = [...C.list.filter(c => c.n >= 14 && c.d).map(c => ({ c, p: c.p })), ...PLACES.map(pl => ({ c: C.by[pl.cc], place: pl, p: pl.p }))].filter(x => x.c.c !== Tuner.cc).map(x => { const a = Sky.height(...x.p); return { ...x, a, up: Sky.rising(...x.p) } }), by = f => all.filter(f), low = (l, f) => l.sort((x, y) => f(x) - f(y)).slice(0, 3);
  const near = (up, soon, late) => { let l = by(x => x.up === up && x.a > -6 && x.a < 7); if (l.length) return [pick(l)]; l = low(by(x => x.up === up && x.a >= 7), x => x.a); const m = low(by(x => x.up === up && x.a <= -6), x => -x.a); return l.length && (!m.length || l[0].a - 7 < -6 - m[0].a) ? [pick(l), late] : m.length ? [pick(m), soon] : [] };
  const day = by(x => x.a > 28), night = by(x => x.a < -20);
  return [['dawn', ...near(true, 'Before sunrise', 'Early morning')], ['day', pick(day.length ? day : by(x => x.a > 9))], ['dusk', ...near(false, 'After sunset', 'Late afternoon')], ['night', pick(night.length ? night : by(x => x.a < -7))]].map(([ph, x, word]) => x && poster(x.c, { big: true, place: x.place, ph, word: word || WORD[ph] })).filter(Boolean);
}

/* ---------- the tuner: one country under the needle, shared by Home and World ---------- */
const Tuner = {
  cc: C.by[S.cc] ? S.cc : C.home, place: null, list: [], st: null, deck: null, box: null, after: null, n: 0, state: 'load',
  attach(host, layout, draw, after) {
    this.deck?.destroy(); this.deck = new Deck(host, { mode: 'world', layout, pick: cc => this.tune(cc, { play: true }), pass: cc => this.peek(cc) }); this.draw = draw; this.after = after;
    this.deck.aim(this.cc, true); this.deck.playing(this.live()); this.draw(); if (this.loading !== this.cc && (!this.list.length || this.list.cc !== this.cc)) this.tune(this.cc, { place: this.place });
  },
  detach() { this.deck?.destroy(); this.deck = null; this.draw = () => { }; this.after = null },
  draw() { },
  poke() { $$('[data-tb]').forEach(b => swap(b, tuneButtons())); const s = this.shown(), k = s ? keyOf(s) : this.state; $$('[data-air]').forEach(b => { if (b.dataset.air !== k) { b.dataset.air = k; b.innerHTML = String(airLine()) } }); this.deck?.playing(this.live() && Play.st.status === 'playing') },
  live() { const t = Play.cur(); return Play.live(t) && t.cc === this.cc && Play.st.status !== 'paused' },
  shown() { const t = Play.cur(); return Play.live(t) && t.cc === this.cc && Play.st.status !== 'idle' ? t : this.st },
  peek(cc) { const c = C.by[cc], p = $('.place'), w = $('.when'); if (p) { p.textContent = c.name; p.classList.toggle('lg', c.name.length > 11) } if (w) w.textContent = this.when(c) },
  when(c, pl) { const k = C.clock(pl ? pl.z : c.z); return `${k.t} ${k.m} in ${pl ? pl.city : c.city}` },
  async tune(cc, { play, turns = 0, place = null } = {}) {
    const n = ++this.n, c = C.by[cc]; this.cc = cc; this.place = place; S.cc = cc; save(); this.st = null; this.list = []; this.state = 'load'; this.loading = cc; if (play) { Play.unlock(); Play.noise.on() }
    this.draw(); paintSky(); const glide = this.deck?.aim(cc, false, turns); this.after?.(cc); let l;
    try { l = await Api.stations(cc, place?.state); if (place && !l.length) l = await Api.stations(cc) } catch { if (n !== this.n) return; this.loading = null; Play.noise.off(); this.state = 'fail'; this.draw(); this.after?.(cc); reach(); return }
    if (turns) await Promise.race([glide, wait(3200)]); if (n !== this.n) return; this.loading = null; l = [...l.filter(isMusic), ...l.filter(s => !isMusic(s))]; this.list = l; l.cc = cc;   // music first, then talk and faith
    this.state = l.length ? 'ok' : 'none';
    if (!l.length) { Play.noise.off(); this.draw(); this.after?.(cc); return say(`No station in ${c.name} is on air right now.`) }
    const i = Math.max(0, l.findIndex(isMusic)); this.st = l[i]; if (play) Play.list(l, i, { shuffle: false }); else Play.noise.off(); this.draw(); this.after?.(cc);
  },
  spin() { const c = pick(C.list.filter(x => x.n >= 12 && x.c !== this.cc && x.d)); this.tune(c.c, { play: true, turns: Math.random() < .5 ? 2 : -2 }) },
  toggle() { const s = this.shown(); if (!s) return this.tune(this.cc, { play: true, place: this.place }); if (Play.isOn(s)) return Play.toggle(); Play.list(this.list, this.list.findIndex(x => Play.same(x, s)), { shuffle: false }) }
};
const airLine = () => { const s = Tuner.shown(); return s ? h`${art(s, 'rnd')}<span><b dir="auto">${s.name}</b><small dir="auto">${what(s)}</small></span>` : h`<span>${{ load: 'Finding stations', fail: 'The radio list didn’t load. Press play to try again.', none: 'No station is on air here right now.' }[Tuner.state] || ''}</span>` };
const tuneButtons = () => { const on = Tuner.live(), many = Tuner.list.length > 1; return h`<button class="btn go" data-act="tune">${I(on ? 'pause' : 'play')}${on ? 'Pause' : 'Play'}</button>${many && h`<button class="btn sq" data-act="hop" aria-label="Next station" title="Next station">${I('next')}</button>`}<button class="btn" data-act="spin">${I('spin')}Spin the world</button>` };

/* ---------- pages ---------- */
const View = {};

View.home = () => ({
  title: 'Home',
  html: h`<div class="home"><div class="stage"><span class="brand">Laffa <span lang="ar">لفّة</span></span><a class="ic accb" href="#/account" aria-label="Your account and help">${I('person')}<em class="news" data-news hidden></em></a><button class="ic gear" data-act="settings" aria-label="Settings">${I('gear')}</button><div id="deck"></div><div class="words" id="words"></div></div>
    <div class="paper cut">
    ${S.recent.length > 2 && sec('again', 'Back to it', { play: 1, link: '#/library/history', body: rows(S.recent.slice(0, 6), { c2: true, where: true, tight: true }) })}
    ${sec('hits', LANDS.has(C.home) ? `${C.by[C.home].name} Top 10` : 'Most played in the world', { play: 1, link: LANDS.has(C.home) ? '#/top/' + C.home : '#/hits/world', more: LANDS.has(C.home) && 'Open the album', c2: true, n: 10, note: wholeNote() })}
    ${sec('tops', 'Top 10 of every country', { link: '#/tops', n: 3, note: TOPNOTE, btn: h`<span class="byarr"><button data-by="-1" aria-label="Albums before" hidden>${I('back')}</button><button data-by="1" aria-label="Albums after" hidden>${I('back')}</button></span>`, body: h`<div class="strip" aria-hidden="true">${Array.from({ length: 8 }, () => h`<span class="sleeve ghost"><span class="cov"><span class="art"></span></span></span>`)}</div>` })}
    ${Me.songs.length > 0 && sec('lic', 'Licensed to Laffa', { play: 1, link: Me.songs.length > 6 && '#/licensed', c2: true, note: 'The owners of these songs gave Laffa written permission. They play here with no YouTube, and most can be downloaded.', body: rows(Api.licensed().slice(0, 6), { c2: true }) })}
    ${C.home === 'EG' && S.whole && sec('street', 'Mahraganat and sha3by', { play: 1, link: '#/genre/mahraganat', c2: true, n: 10, note: 'Shakosh, Bika, Essam Sasa and more, in full.' })}
    ${sec('stars', 'Famous artists, nonstop', { link: '#/nonstop', note: 'Each record is a station that plays one artist all day, in full songs. Tap it and it plays.', body: h`<div class="strip recs">${Air.stars().slice(0, 24).map(rec)}</div>` })}
    ${sec('air', 'Famous songs on air now', { play: 1, link: '#/onair', c2: true, n: 10, note: 'Full songs, live. You come in wherever the song has got to.' })}
    ${Ads.card()}
    ${sec('skies', 'Pick a time of day', { btn: h`<button data-act="reskies">Other places</button>`, note: 'Hear a place where it’s that time right now.', body: h`<div class="posters big">${fourSkies()}</div>` })}
    ${C.arab && sec('arab', 'Independent Arab artists', { play: 1, link: '#/genre/arabic', note: 'Singers, rappers and producers, from Cairo to Casablanca.', c2: true, n: 10 })}
    ${sec('free', 'Independent artists', { play: 1, link: '#/free', note: 'Trending on Audius this week. Full songs with no ads.', c2: true, n: 10 })}
    ${sec('keep', 'Download and keep', { play: 1, link: '#/downloads', more: 'All downloads', note: 'The artists let everyone download these. They play with no internet.', c2: true, n: 6 })}
    ${sec('genres', 'Genres', { body: shelf(GENRES.map(g => ({ ...g, to: '#/genre/' + g.id }))) })}
    ${sec('az', 'Every artist, A to Z', { link: '#/artists', more: 'Open the crate', body: crateRow() })}
    ${sec('lists', 'Playlists people are sharing', { body: h`<div class="strip" aria-hidden="true">${Array.from({ length: 6 }, () => h`<span class="sleeve ghost"><span class="cov"><span class="art"></span></span></span>`)}</div>` })}
    ${sec('moods', 'Moods', { note: 'Tap one and it starts playing, in full.', body: shelf(MOODS.map(m => ({ ...m, to: '#/mood/' + m.id })), 3) })}
    ${sec('rising', 'Small artists to hear early', { play: 1, c2: true, n: 6 })}
    </div></div>`,
  mount() {
    const draw = () => { const b = $('#words'); if (!b) return; const c = C.by[Tuner.cc]; b.innerHTML = String(h`<p class="when">${Tuner.when(c, Tuner.place)}</p><h1 class="place${c.name.length > 11 ? ' lg' : ''}">${c.name}</h1><div class="air" data-air="" aria-live="polite">${airLine()}</div><div class="acts" data-tb>${tuneButtons()}</div><p class="hint">Turn the record or tap a country to hear its radio.</p>`) };
    Tuner.attach($('#deck'), 'home', draw); notch();
    if ($('#street')) fill('street', () => Api.street(), d => rows(d.slice(0, 10), { c2: true }), { c2: true, n: 10, quiet: true });
    let day = null; if (LANDS.has(C.home)) fill('hits', () => Tops.album(C.home).then(a => (day = a.moves, a.songs)), d => rows(d, { c2: true, rank: true, moves: day }), { c2: true, n: 10 }); else fill('hits', () => hitsOf('world'), d => rows(d.slice(0, 10), { c2: true, rank: true }), { c2: true, n: 10 }); const shut = topShelf();
    if (C.arab) fill('arab', () => Api.arab(), d => rows(d.slice(0, 10), { c2: true }), { c2: true, n: 10 });
    fill('free', () => Api.trending(), d => rows(d.slice(0, 10), { c2: true, rank: true }), { c2: true, n: 10 });
    fill('keep', async () => mix(await Api.crate()).slice(0, 6), d => rows(d, { c2: true }), { c2: true }); fill('lists', () => Api.lists(), d => strip(d.slice(0, 16)));
    fill('rising', () => Api.rising(), d => rows(d.slice(0, 8), { c2: true }), { c2: true });
    const quiet = onAir('air', 10, 6); return () => { quiet(); shut(); Tuner.detach() };
  }
});
const notch = () => { const l = Tuner.deck?.l, p = $('.paper.cut'); if (l && p) p.style.setProperty('--nx', Math.min(l.cx, innerWidth - 40) + 'px') };

function shelf(items, off = 0) {
  const col = [...LAND, '#6B3A78', '#FFE3C2'];
  return h`<div class="shelf">${items.map((g, i) => { const c = col[(i * 3 + off) % col.length]; return h`<a class="spine${c === '#6B3A78' ? ' dk' : ''}" href="${g.to}" style="--c:${c};--h:${190 + (i * 37 + off * 11) % 34}px;--w:${48 + (i * 23) % 17}px"><b>${g.name}</b></a>` })}</div><div class="plank"></div>`;
}

View.world = cc => {
  if (cc && C.by[cc] && cc !== Tuner.cc) { Tuner.cc = cc; Tuner.list = []; Tuner.st = null; Tuner.place = null }
  const regions = ['Arab world', 'Africa', 'Asia', 'Europe', 'North America', 'Central America & Caribbean', 'South America', 'Oceania'], mine = C.by[C.home].r; regions.sort((a, b) => (b === mine) - (a === mine));
  return {
    title: 'World',
    html: h`<div class="world"><div class="split"><div class="stage"><div id="deck"></div></div><section class="panel" id="panel" aria-label="Stations"></section></div>
      <div class="paper">${Ads.card()}<section class="sec"><header><h2>Every country, right now</h2></header><p class="note">Each one shows its own sky and local time. A red dot marks the places you’ve listened to.</p>
      <label class="field" style="margin-bottom:26px;border-color:var(--ink2)">${I('search')}<input id="findcc" type="search" placeholder="Find a country" autocomplete="off" aria-label="Find a country"></label>
      ${regions.map(r => { const l = C.list.filter(c => c.r === r).sort((a, b) => a.name.localeCompare(b.name)); return h`<div class="region"><h3>${r}</h3><div class="posters">${l.map(c => poster(c))}</div></div>` })}</section></div></div>`,
    mount() {
      let kind = '', open = false, was = '';
      const draw = () => {
        const b = $('#panel'); if (!b) return; const c = C.by[Tuner.cc]; if (was !== Tuner.cc) { kind = ''; open = false; was = Tuner.cc; $$('.poster.cur').forEach(p => p.classList.remove('cur')); $$(`.posters:not(.big) [data-cc="${Tuner.cc}"]`).forEach(p => p.classList.add('cur')); history.replaceState(history.state, '', '#/world/' + Tuner.cc) }
        const n = {}; Tuner.list.forEach(s => kindOf(s).forEach(k => n[k] = (n[k] || 0) + 1)); const talk = x => /^(News|Quran)/.test(x[0]), ks = Object.entries(n).filter(x => x[1] > 1).sort((a, b) => b[1] - a[1]), kinds = [...ks.filter(x => !talk(x)).slice(0, 5), ...ks.filter(talk)]; const l = kind === 'best' ? Tuner.list.filter(s => s.br >= 192).sort((a, b) => b.br - a.br) : kind === 'light' ? Tuner.list.filter(s => s.br && s.br <= 64) : kind ? Tuner.list.filter(s => kindOf(s).includes(kind)) : Tuner.list; const light = Tuner.list.filter(s => s.br && s.br <= 64).length, best = Tuner.list.filter(s => s.br >= 192).length;
        b.innerHTML = String(h`<p class="when">${Tuner.when(c, Tuner.place)}</p><h1 class="place${c.name.length > 11 ? ' lg' : ''}">${c.name}</h1><div class="acts" data-tb>${tuneButtons()}</div>
          ${Tuner.state === 'fail' ? h`<div class="oops"><p>The radio list didn’t load. Check your connection and try again.</p><button class="btn sm" data-act="retune">Try again</button></div>` : Tuner.state === 'none' ? h`<div class="blank"><h3>Nothing on air</h3><p class="note">No station in ${c.name} is answering right now. Spin the world, or pick a neighbour.</p></div>` : h`
          <section class="sec" style="margin-top:0"><header><h2>On the radio</h2></header>${Tuner.list.length > 5 && h`<div class="chips" role="group" aria-label="Kind of station"><button class="chip" data-kind="" aria-pressed="${yn(!kind)}">All</button>${kinds.map(([k]) => h`<button class="chip" data-kind="${k}" aria-pressed="${yn(kind === k)}">${k}</button>`)}${best > 1 && h`<button class="chip" data-kind="best" aria-pressed="${yn(kind === 'best')}">High quality</button>`}${light > 1 && h`<button class="chip" data-kind="light" aria-pressed="${yn(kind === 'light')}">Light on data</button>`}</div>`}
          ${Tuner.list.length ? h`${rows(open ? l : l.slice(0, 9), { full: 1 })}${!open && l.length > 9 && h`<button class="btn sm more" id="allst">Show all ${l.length}</button>`}` : ghosts(8)}</section>`}
          ${LANDS.has(Tuner.cc) && h`<section class="sec" id="cchits"><header><h2>${c.name} Top 10</h2><a href="#/top/${Tuner.cc}">Open the album</a></header><div class="body">${ghosts(5)}</div></section>`}`);
        $$('[data-kind]', b).forEach(x => x.onclick = () => { kind = x.dataset.kind; open = false; draw(); $(`[data-kind="${kind}"]`, b)?.focus({ preventScroll: true }) }); const a = $('#allst', b); if (a) a.onclick = () => { open = true; draw() };
        if (LANDS.has(Tuner.cc)) fill('cchits', () => Tops.album(Tuner.cc).then(a => a.songs), d => rows(d.slice(0, 5), { rank: true }), { n: 5, quiet: true });
      };
      Tuner.attach($('#deck'), 'world', draw);
      $('#findcc').oninput = e => { const q = plain(e.target.value); $$('.region').forEach(r => { let any = false; $$('.poster', r).forEach(p => { const c = C.by[p.dataset.cc], ok = !q || plain(c.name).includes(q) || plain(c.ar).includes(q) || plain(c.city).includes(q); p.hidden = !ok; any ||= ok }); r.hidden = !any }) };
      return () => Tuner.detach();
    }
  };
};

/* a strip of letter dividers that opens the crate */
const crateRow = () => h`<div class="crate">${[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((l, i) => h`<a href="#/artists/en-${l}" style="--c:${LAND[(i * 2) % 5]}" aria-label="Artists starting with ${l}">${l}</a>`)}<a href="#/artists/ar-%D8%B9" style="--c:#FFE3C2" lang="ar" aria-label="Artists in Arabic">ع</a></div><div class="plank"></div>`;
/* the crate of artists, A to Z in two alphabets */
const Crate = (() => {
  const all = DATA.artists.map(([id, name, ar, v, ok]) => ({ k: 'y', id, name, ar: ar || '', ok: !!ok, art: v ? Cat.small(v) : '', big: v ? Cat.large(v) : '', key: plain(name), kar: ar ? plain(ar) : '' }));
  const find = q => { q = plain(q); if (q.length < 2) return []; const s = a => { const n = [a.key, a.kar]; return n.includes(q) ? 4 : n.some(x => x && x.startsWith(q)) ? 3 : n.some(x => x && (' ' + x).includes(' ' + q)) ? 2 : n.some(x => x && q.length > 3 && x.includes(q)) ? 1 : q.length > 5 && n.some(x => x.length > 4 && q.includes(x)) ? 1 : 0 }; return all.map(a => [s(a), a]).filter(x => x[0]).sort((x, y) => y[0] - x[0]).map(x => x[1]) };
  return { all, have: new Set(DATA.az), latin: [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '#'], arabic: [...'ابتثجحخدذرزسشصضطظعغفقكلمنهوي'], find, by: Object.fromEntries(all.map(a => [a.id, a])) };
})();
View.artists = path => {
  let [script, letter] = (path || '').split('-'); const ar = script === 'ar', set = ar ? Crate.arabic : Crate.latin; letter = decodeURIComponent(letter || ''); if (letter === 'num') letter = '#'; if (!set.includes(letter) || !Crate.have.has(letter)) letter = ar ? 'ع' : 'A';
  const to = (s, l) => `#/artists/${s}-${l === '#' ? 'num' : encodeURIComponent(l)}`, file = ar ? 'ar-' + letter.codePointAt(0).toString(16) : 'az-' + (letter === '#' ? 'num' : letter);
  return {
    title: 'Artists', stay: true,
    html: h`<div class="bandhead" style="padding-bottom:0"><h1>Artists, A to Z</h1><p class="note">Flip through the crate, or search for anyone at all.</p>
      <label class="field">${I('search')}<input id="findart" type="search" placeholder="Find an artist" autocomplete="off" aria-label="Find an artist"></label>
      <div class="seg" role="group" aria-label="Alphabet"><button data-go="${to('en', 'A')}" aria-pressed="${yn(!ar)}">A to Z</button><button data-go="${to('ar', 'ع')}" aria-pressed="${yn(ar)}" lang="ar">أ إلى ي</button></div></div>
      <div class="crate" role="tablist" aria-label="Letters" dir="${ar ? 'rtl' : 'ltr'}">${set.map((l, i) => h`<button role="tab" data-go="${to(ar ? 'ar' : 'en', l)}" aria-selected="${yn(l === letter)}" ${!Crate.have.has(l) && new Html('disabled')} style="--c:${LAND[(i * 2) % 5]}">${l === 'ا' ? 'أ' : l}</button>`)}</div>
      <div class="paper" id="bin"><div class="letter"${ar && new Html(' dir="rtl"')}><span>${letter === 'ا' ? 'أ' : letter}</span><small id="howmany"${ar && new Html(' dir="ltr"')}></small></div><div id="names"><div class="body">${ghosts(12, 1)}</div></div></div>`,
    mount(live) {
      $$('[data-go]').forEach(b => b.onclick = () => { location.replace(b.dataset.go) }); const bin = $('#bin'); let n = 0, was = null;
      const page = () => fill('names', async () => { const l = await Api.letter(file); if (live() && $('#howmany')) $('#howmany').textContent = `${many(l.length, 'famous artist')} here. Search finds everyone else.`; return ar ? l.map(a => ({ ...a, name: a.ar || a.name, ar: a.ar && a.ar !== a.name ? a.name : '' })) : l }, l => folk(l, ar), { n: 12, c2: 1 }); page();
      $('#findart').oninput = later(async e => { const q = e.target.value.trim(), my = ++n; if (!q) { bin.innerHTML = was || ''; return void page() } was ??= bin.innerHTML; const near = Crate.find(q).slice(0, 24); bin.innerHTML = String(near.length ? folk(near) : h`<p class="note">Looking for “${q}”</p>`);
        try { const far = (await Api.find(q)).artists; if (my !== n) return; const have = new Set(near.map(a => a.id)), rest = far.filter(a => !have.has(a.id)); bin.innerHTML = String(near.length || rest.length ? folk([...near, ...rest]) : h`<div class="blank"><h3>No artist called “${q}”</h3><p class="note">Check the spelling, or try the name in the other alphabet.</p></div>`) } catch { } }, 220);
    }
  };
};

/* search: everything at once, best free options first */
View.search = q0 => {
  const q = decodeURIComponent(q0 || ''); let tab = 'all';
  const browse = h`${sec('az', 'Every artist, A to Z', { link: '#/artists', more: 'Open the crate', body: crateRow() })}${sec('genres', 'Genres', { body: shelf(GENRES.map(g => ({ ...g, to: '#/genre/' + g.id }))) })}${sec('moods', 'Moods', { note: 'Tap one and it starts playing, in full.', body: shelf(MOODS.map(m => ({ ...m, to: '#/mood/' + m.id })), 3) })}${sec('charts', 'Most played, by the singers’ country', { body: h`<div class="chips"><a class="chip" href="#/hits/world">Worldwide</a>${chartList().map(c => h`<a class="chip" href="#/hits/${c.c}">${c.name}</a>`)}</div>` })}`;
  return {
    title: 'Search', stay: true,
    html: h`<div class="bandhead"><h1 class="vh">Search</h1><label class="field" style="margin-top:0">${I('search')}<input id="q" type="search" value="${q}" placeholder="Songs, artists, stations, countries" autocomplete="off" enterkeyhint="search" aria-label="Search for songs, artists, stations and countries"><button class="ic" id="qx" type="button" aria-label="Clear search" ${!q && new Html('hidden')}>${I('close')}</button></label></div><div class="paper" id="found">${q ? '' : browse}</div>`,
    mount() {
      const inp = $('#q'), box = $('#found'); let n = 0; if (matchMedia('(hover:hover)').matches) inp.focus({ preventScroll: true });
      const run = later(() => go(inp.value), 320); inp.oninput = () => { $('#qx').hidden = !inp.value; run() }; $('#qx').onclick = () => { inp.value = ''; $('#qx').hidden = true; go(''); inp.focus() }; inp.onkeydown = e => { if (e.key === 'Enter') { inp.blur(); go(inp.value) } };
      let last = null;
      const go = v => {
        v = v.trim(); if (v === last) return; last = v; history.replaceState(history.state, '', '#/search' + (v ? '/' + encodeURIComponent(v) : '')); const my = ++n; if (!v) { box.innerHTML = String(browse); return }
        const near = Crate.find(v), best = near[0], sure = best && [best.key, best.kar].includes(plain(v)), arab = /[\u0600-\u06ff]/.test(v), ask = sure && arab ? best.name : v, p = plain(v), look = Api.find(v), mineL = Api.licensed().filter(t => [t.title, t.artist, t.title + ' ' + t.artist, t.artist + ' ' + t.title].some(x => p.length > 1 && plain(x).includes(p))), lands = C.list.filter(c => [c.name, c.ar, c.city].some(x => { const y = plain(x); return y.startsWith(p) || (p.length > 3 && y.includes(p)) })).slice(0, 6);
        /* the name of a famous artist brings that artist first; anything else is most likely the name of a song */
        const like = best && (sure || best.key.startsWith(p) || best.kar && best.kar.startsWith(p)) ? best : null, songs = h`<div data-in="songs">${sec('s-song', 'Songs', { play: 1, note: wholeNote(), n: 8, c2: true })}</div>`;
        const T = [['all', 'All'], ['songs', 'Songs'], ['artists', 'Artists'], ['radio', 'Radio'], ['full', 'Independent']];
        box.innerHTML = String(h`<div class="chips" role="group" aria-label="Show">${T.map(([k, t]) => h`<button class="chip" data-tab="${k}" aria-pressed="${yn(tab === k)}">${t}</button>`)}</div>
          ${lands.length > 0 && h`<section class="sec" data-in="radio"><header><h2>Countries</h2></header><div class="posters">${lands.map(c => poster(c))}</div></section>`}
          ${like ? '' : songs}<div data-in="artists">${sec('s-art', 'Artists', { body: near.length ? folk(near.slice(0, 6)) : ghosts(2, 1) })}</div>${like ? songs : ''}
          <div data-in="radio">${sec('s-rad', 'Playing on the radio', { play: 1, note: 'Live, in full, and free.', c2: true, n: 3 })}</div>
          <div data-in="full">${sec('s-free', 'Independent artists', { play: 1, c2: true, n: 4 })}</div>`);
        const only = () => { box.dataset.tab = tab; $$('[data-in]', box).forEach(x => x.hidden = tab !== 'all' && x.dataset.in !== tab); $$('[data-tab]', box).forEach(x => x.setAttribute('aria-pressed', x.dataset.tab === tab)) }; only(); $$('[data-tab]', box).forEach(x => x.onclick = () => { tab = x.dataset.tab; only() });
        const none = t => h`<p class="note">${t}</p>`, ok = f => async () => { const d = await f(); if (my !== n) throw 0; return d };
        fill('s-art', ok(async () => { let far = []; try { far = (await look).artists } catch (e) { if (!near.length) throw e } const have = new Set(), l = [...(sure ? [best] : []), ...far, ...near].filter(a => !have.has(a.id) && have.add(a.id)); return l.slice(0, 9) }), folk, { empty: none(`No artist called “${v}”.`) });
        fill('s-rad', ok(() => radioOr('s-rad', [v, sure && best.name, sure && best.ar], like && Air.soloOf(like.id), r => like && r.song.who.id === like.id || p.length > 3 && plain(r.song.title).includes(p), sure && best.ar && best.name)), d => radioRows(d, 6));
        fill('s-song', ok(async () => [...mineL, ...(await look).songs]), d => rows(d, { c2: true, max: 16 }), { empty: none(`No songs found for “${v}”.`) });
        fill('s-free', ok(() => Api.freeSearch(ask)), d => rows(d, { c2: true, max: 10 }), { empty: none('Nothing from independent artists yet.') });
      };
      if (q) go(q);
    }
  };
};
const chartList = () => [...LANDS].map(c => C.by[c]).filter(Boolean).sort((a, b) => (b.r === C.by[C.home].r) - (a.r === C.by[C.home].r) || a.name.localeCompare(b.name));

/* artist, album and playlist pages */
const heroOf = (o, pic, btns) => h`<div class="hero"><div class="face ${o.face ? 'sq cov10' : o.sq && 'sq'} ${!pic && !o.face && 'gen'}" style="--c:${hue(o.title)};${pic && new Html(`background-image:url('${esc(pic).replace(/&#39;/g, '%27')}')`)}">${o.face || !pic && initial(o.title)}</div><div><button class="back" data-act="back">${I('back')}Back</button><h1 dir="auto"><bdi>${o.title}</bdi>${o.tick || ''}</h1>${o.ar && plain(o.ar) !== plain(o.title) && h`<p class="aka" lang="ar">${o.ar}</p>`}<p class="sub">${o.sub}</p><div class="acts">${btns}</div></div></div>`;
const playAll = l => h`<button class="btn go" data-act="all" data-l="${l}">${I('play')}Play</button><button class="btn" data-act="allmix" data-l="${l}">${I('shuffle')}Shuffle</button>`;
const loading = title => ({ title, html: h`<div class="hero"><div><button class="back" data-act="back">${I('back')}Back</button><h1>${title}</h1></div></div><div class="paper">${ghosts(8)}</div>` });
const failed = (e, again) => { reach(); $('#main').innerHTML = String(h`<div class="bandhead"><button class="back" data-act="back">${I('back')}Back</button><h1>This page didn’t load</h1></div><div class="paper"><div class="oops"><p>Check your connection and try again.</p><button class="btn sm" id="again">Try again</button></div></div>`); $('#again').onclick = again };

/* an artist on the radio: the artist's own stations, stations playing one of their songs right now, then stations with the name */
async function radioOf(names, own, match) {
  const whole = x => names.some(n => n && (' ' + plain(x.name) + ' ').includes(' ' + plain(n) + ' ')) || names.length === 1;   // "Adele" is not in "Madeleine"
  const [air, named] = await Promise.all([Air.sweep().then(l => l.filter(match)).catch(() => []), Promise.all([...new Set(names.filter(Boolean))].map(x => Api.byName(x).catch(() => []))).then(l => l.flat().filter(whole))]), s = new Set((own || []).map(x => x.url));
  const out = [...(own || []).map(st => ({ st })), ...air.filter(r => !s.has(r.st.url) && s.add(r.st.url)), ...named.filter(x => !s.has(x.url) && s.add(x.url)).map(st => ({ st }))]; return out;
}
/* when no station is announcing an Arab artist this minute, offer the Arabic songs that are on */
async function radioOr(id, names, own, match, who) { const d = await radioOf(names, own, match); if (d.length || !who) return d; const near = mix((await Air.sweep()).filter(x => x.song.who.ar)).slice(0, 4), s = $('#' + id); if (near.length && s) { $('h2', s).textContent = 'Arabic songs on the radio now'; $('.note', s).textContent = `No station is announcing ${who} this minute. These are on air now, in full.` } return near }
function radioRows(d, max) { d = d.slice(0, max); for (const r of d) if (r.song) r.st.now = { ...r.song, at: Date.now() }; const l = reg(d.map(r => r.st)); d.filter(r => r.st.solo).slice(0, 2).forEach(async r => { const p = Air.parse(await Air.hear(r.st), r.st), e = p && $(`.row[data-k="${CSS.escape(keyOf(r.st))}"] .txt small`); if (e) e.innerHTML = String(h`Now: <bdi>${p.title}</bdi>`) }); return h`<ol class="rows c2">${d.map((r, i) => r.song ? airRow(r, i, l) : tuned(r.st, i, l, { where: !r.st.solo, tight: true }))}</ol>` }

View.artist = (k, id) => {
  if (k === 'd') return View.lost(); const known = k === 'y' && Crate.by[id];
  return {
    ...loading(known ? known.name : 'Artist'), title: known ? known.name : 'Artist',
    async mount(live) {
      try {
        if (k === 'a') {
          const [a, l] = await Promise.all([Api.faceA(id), Api.songsOfA(id)]); if (!live()) return; const r = reg(l); document.title = a.name; const f = { k, id: a.id, name: a.name, art: a.art, fans: a.fans };
          $('#main').innerHTML = String(h`${heroOf({ title: a.name, sub: h`${a.from && a.from + '. '}${many(a.fans, 'follower')} on <a href="${a.url}" target="_blank" rel="noopener">Audius</a>. Every song here plays in full.` }, a.big, h`${l.length > 0 && playAll(r)}${followBtn(f)}`)}<div class="paper">${sec('top', 'Songs', { body: l.length ? rows(l, { c2: true, max: 24 }) : h`<p class="note">No songs to play yet.</p>` })}${a.bio && sec('bio', 'About', { body: h`<p class="note" dir="auto" style="white-space:pre-line">${a.bio.slice(0, 600)}</p>` })}</div>`); lit(); return;
        }
        const a = await Api.singer(id); if (!live()) return; const l = a.songs, r = reg(l), ar = known?.ar || a.ar; document.title = a.name; const f = { k, id: a.id, name: a.name, ar, ok: a.ok, art: a.art, big: a.big }, own = Air.soloOf(id), mine = Api.licensed().filter(t => t.aid === id);
        const from = a.cc.split(' ').map(c => C.by[c]?.name).filter(Boolean)[0], much = l.length > 95 ? 'The most played songs, whole' : many(l.length, 'whole song');
        $('#main').innerHTML = String(h`${heroOf({ title: a.name, ar, tick: tick(a), sub: h`${from && `From ${from}. `}${much}, in YouTube’s player.${a.url && h` <a href="${a.url}" target="_blank" rel="noopener">${a.ok ? 'Official channel' : 'Channel'}</a>`}` }, a.big, h`${l.length > 0 && playAll(r)}${own.length > 0 && h`<button class="btn" data-act="solo" data-a="${id}">${I('radio')}Nonstop station</button>`}${followBtn(f)}`)}
          <div class="paper">${mine.length > 0 && sec('lic', 'Licensed to Laffa', { play: 1, body: rows(mine, { c2: true }) })}${sec('top', 'Top songs', { play: 1, note: !S.whole && wholeNote(), body: l.length ? rows(l, { c2: true, rank: true, max: 12 }) : h`<p class="note">No songs by this artist here yet.</p>` })}${sec('rad', `${a.name} on the radio`, { play: 1, note: 'Live stations that play whole songs, free.', c2: true, n: 2, body: own.length && radioRows(own.map(st => ({ st })), 3) })}${sec('albums', 'Albums and singles')}${sec('like', 'Similar artists')}</div>`); lit();
        const here = x => String(x.song.who.id) === String(id); if (own.length) radioOf([a.name, ar || ''], own, here).then(d => { const b = live() && $('#rad .body'); if (b && d.length > own.length) { b.insertAdjacentHTML('beforeend', String(radioRows(d.slice(own.length), 4))); lit() } });
        else fill('rad', () => radioOr('rad', [a.name, ar || ''], own, here, ar && a.name), d => radioRows(d, 6), { quiet: true });
        fill('albums', async () => Api.albumsOf(a), d => strip(d.slice(0, 40)), { quiet: true }); fill('like', async () => a.like, folk, { quiet: true });
      } catch (e) { live() && failed(e, route) }
    }
  };
};
/* pages that were saved with the old song service */
View.lost = () => ({ title: 'Not here', html: h`<div class="bandhead"><h1>This page has moved</h1><p class="note">Laffa has a new song list. Search for the name and you’ll find it.</p></div><div class="paper"><a class="btn sm" href="#/search">Search</a></div>` });
const followed = f => S.artists.some(a => a.k === f.k && String(a.id) === String(f.id));
const followBtn = f => h`<button class="btn" data-act="follow" data-f="${JSON.stringify(f)}" aria-pressed="${yn(followed(f))}">${I(followed(f) ? 'check' : 'plus')}${followed(f) ? 'In your library' : 'Add to library'}</button>`;

View.album = id => /^[\w-]{7}-[0-9a-z]{1,4}$/.test(id || '') ? ({ ...loading('Album'), title: 'Album', async mount(live) { try { const a = await Api.album(id); if (!live()) return; const r = reg(a.songs); document.title = a.title; $('#main').innerHTML = String(h`${heroOf({ title: a.title, sq: true, sub: h`<a href="#/artist/y/${a.aid}">${a.by}</a>${tick({ ok: a.ok, name: a.by })} ${many(a.songs.length, 'song')} here, in YouTube’s player.` }, a.art, playAll(r))}<div class="paper">${rows(a.songs, { rank: true, flat: true })}</div>`); lit() } catch (e) { live() && failed(e, route) } } }) : View.lost();
View.playlist = id => ({ ...loading('Playlist'), title: 'Playlist', async mount(live) { try { const a = await Api.list(id); if (!live()) return; const r = reg(a.songs); document.title = a.title; $('#main').innerHTML = String(h`${heroOf({ title: a.title, sq: true, sub: h`By ${a.by}. ${many(a.songs.length, 'song')}, all in full.` }, a.art, h`${a.songs.length > 0 && playAll(r)}<button class="btn" data-act="copylist" data-l="${r}" data-t="${a.title}">${I('plus')}Save a copy</button>`)}<div class="paper">${rows(a.songs, { rank: true })}</div>`); lit() } catch (e) { live() && failed(e, route) } } });

View.genre = id => {
  const g = GENRES.find(x => x.id === id) || GENRES[0];
  return {
    title: g.name, html: h`<div class="bandhead"><button class="back" data-act="back">${I('back')}Back</button><h1>${g.name}</h1></div><div class="paper">${(x => S.whole ? [x[2], x[0], x[1]] : x)([(g.a || g.full) && sec('g-full', 'Independent artists', { play: 1, c2: true, n: 9, note: 'Free, and many can be downloaded.' }), sec('g-rad', `${g.name} on the radio`, { play: 1, c2: true, n: 6, note: 'Live stations from around the world.' }), (g.h || g.street) && sec('g-hits', g.street ? 'Mahraganat and sha3by' : 'Most played', { play: 1, c2: true, n: 9, note: wholeNote() })])}${g.h && sec('g-who', 'Artists to start with', { n: 6, c2: true })}</div>`,
    mount() {
      if (g.street) { fill('g-hits', Api.street, d => rows(d, { c2: true, max: 40 }), { c2: true }); return void fill('g-rad', async () => { const [a, b] = await Promise.all([Api.byName(g.st), Api.byTag(g.r)]), s = new Set(); return [...a, ...b].filter(x => !s.has(x.id) && s.add(x.id)) }, d => rows(d, { c2: true, where: true, tight: true, max: 9 }), { c2: true }) }
      if (g.full) fill('g-full', g.full, d => rows(d, { c2: true, max: 40 }), { c2: true }); else if (g.a) fill('g-full', () => Api.trending({ genre: g.a, time: 'month' }), d => rows(d, { c2: true, rank: true, max: 12 }), { c2: true }); fill('g-rad', () => Api.byTag(g.r), d => rows(d, { c2: true, where: true, tight: true, max: 9 }), { c2: true });
      if (g.h) { const p = Api.genreHits(g.id); fill('g-hits', async () => (await p).songs, d => rows(d, { c2: true, rank: true, max: 18 }), { c2: true }); fill('g-who', async () => (await p).artists.slice(0, 18), folk, { quiet: true }) }
    }
  };
};
View.mood = id => { const m = MOODS.find(x => x.id === id) || MOODS[0]; return { title: m.name, html: h`<div class="bandhead"><button class="back" data-act="back">${I('back')}Back</button><h1>${m.name}</h1><p class="note">Full songs, free, from independent artists on Audius.</p></div><div class="paper"><div id="m"><div class="body">${ghosts(12, 1)}</div></div></div>`, mount(live) { const start = View.mood.go; View.mood.go = 0; fill('m', async () => { const d = await Api.mood(m.id); if (start && live()) Play.list(d, 0, { shuffle: false }); return d }, d => h`<div class="acts" style="margin-bottom:18px">${playAll(reg(d))}</div>${rows(d, { c2: true })}`, { c2: true, n: 12, empty: h`<p class="note">Nothing here right now.</p>` }) } } };
View.hits = cc => {
  const c = LANDS.has(cc) && C.by[cc], name = c ? `Most played from ${c.name}` : 'Most played in the world';
  return { title: name, stay: true, html: h`<div class="bandhead"><button class="back" data-act="back">${I('back')}Back</button><h1>${name}</h1><p class="note">${c && `Songs by singers from ${c.name}, by how often they’re played worldwide. `}${wholeNote()}</p></div><div class="paper"><div class="strip" style="grid-auto-columns:max-content;gap:8px;margin-bottom:14px"><a class="chip" href="#/hits/world" aria-current="${yn(!c)}">Worldwide</a>${chartList().map(x => h`<a class="chip" href="#/hits/${x.c}" aria-current="${yn(x === c)}">${x.name}</a>`)}</div><div id="h"><div class="body">${ghosts(12)}</div></div>${c && sec('h-who', `Singers from ${c.name}`, { n: 6, c2: true })}</div>`,
    mount() { $('.chip[aria-current=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); const p = c ? Api.land(cc) : Api.world().then(songs => ({ songs, artists: [] })); fill('h', async () => (await p).songs, d => h`<div class="acts" style="margin-bottom:18px">${playAll(reg(d))}</div>${rows(d, { rank: true, c2: true })}`, { n: 12 }); if (c) fill('h-who', async () => (await p).artists.slice(0, 24), folk, { quiet: true }) } };
};
/* songs with written permission from their owners */
View.licensed = () => { const l = Api.licensed(); return { title: 'Licensed to Laffa', html: h`<div class="bandhead"><button class="back" data-act="back">${I('back')}Back</button><h1>Licensed to Laffa</h1><p class="note">The owners of these songs gave Laffa written permission. They play here from start to end, with no YouTube.</p></div><div class="paper">${l.length ? h`<div class="acts" style="margin-bottom:18px">${playAll(reg(l))}</div>${rows(l, { c2: true })}` : h`<p class="note">Nothing here yet.</p>`}</div>` } };
/* every artist with a station of their own */
View.nonstop = () => { const l = Air.stars(), ar = l.filter(a => a.ar), rest = l.filter(a => !a.ar), wallOf = x => h`<div class="recs wall">${x.map(rec)}</div>`; return {
  title: 'Famous artists, nonstop', html: h`<div class="bandhead"><button class="back" data-act="back">${I('back')}Back</button><h1>Famous artists, nonstop</h1><p class="note">Each record is a station that plays one artist all day, in full songs. Tap it and it plays. Next moves to another artist.</p><label class="field">${I('search')}<input id="findstar" type="search" placeholder="Find an artist" autocomplete="off" aria-label="Find an artist"></label></div><div class="paper" id="stars">${ar.length > 0 && rest.length > 0 ? h`${sec('st-ar', 'Arabic', { body: wallOf(ar) })}${sec('st-en', 'From everywhere', { body: wallOf(rest) })}` : wallOf(l)}</div>`,
  mount() { const box = $('#stars'), was = box.innerHTML; $('#findstar').oninput = e => { const q = plain(e.target.value); if (!q) box.innerHTML = was; else { const hit = l.filter(a => a.key.includes(q) || a.kar.includes(q)); box.innerHTML = String(hit.length ? wallOf(hit) : h`<div class="blank"><h3>No station for “${e.target.value}” yet</h3><p class="note">Search finds the artist’s songs, and any station playing them.</p><a class="btn sm" href="#/search/${encodeURIComponent(e.target.value)}">Search everywhere</a></div>`) } lit() } }
} };
View.onair = () => ({ title: 'Famous songs on air now', html: h`<div class="bandhead"><button class="back" data-act="back">${I('back')}Back</button><h1>Famous songs on air now</h1><p class="note">Full songs, live. You come in wherever the song has got to, and Next moves to another famous song.</p></div><div class="paper">${sec('air', 'Full songs, live', { play: 1, c2: true, n: 24, btn: h`<button data-act="others">Other songs</button>` })}</div>`, mount: () => onAir('air', 30, 12) });
View.free = () => ({ title: 'Independent artists', html: h`<div class="bandhead"><button class="back" data-act="back">${I('back')}Back</button><h1>Independent artists</h1><p class="note">They publish their songs on Audius for anyone to play from start to end, with no ads.</p></div><div class="paper"><div class="chips" role="group" aria-label="Time">${[['week', 'This week'], ['month', 'This month'], ['allTime', 'All time']].map(([k, t], i) => h`<button class="chip" data-time="${k}" aria-pressed="${yn(!i)}">${t}</button>`)}</div><div id="f"><div class="body">${ghosts(12, 1)}</div></div></div>`, mount() { const go = t => fill('f', () => Api.trending({ time: t }), d => h`<div class="acts" style="margin-bottom:18px">${playAll(reg(d))}</div>${rows(d, { rank: true, c2: true })}`, { c2: true, n: 12 }); go('week'); $$('[data-time]').forEach(b => b.onclick = () => { $$('[data-time]').forEach(x => x.setAttribute('aria-pressed', x === b)); go(b.dataset.time) }) } });

/* downloads: what's on this device, and what artists let you take */
View.downloads = () => {
  let kind = '';
  return {
    title: 'Downloads', stay: true,
    html: h`<div class="bandhead"><h1>Downloads</h1><p class="note">Songs here play with no internet, in the best quality their artists gave.</p></div><div class="paper"><section class="sec" id="have"><header><h2>On this device</h2></header><div class="body"></div></section>${Ads.card()}
      <section class="sec" id="crated"><header><button class="secplay" data-act="playsec" aria-label="Play songs you can download">${I('play')}</button><h2>Free to download</h2></header><p class="note">The artists let everyone download these. Tap a song to play it, or the arrow to keep it.</p><div class="chips" role="group" aria-label="Kind of music"><button class="chip" data-fk="" aria-pressed="true">All</button>${Object.keys(DATA.free).map(k => h`<button class="chip" data-fk="${k}" aria-pressed="false">${k}</button>`)}</div><div class="body">${ghosts(10, 1)}</div></section></div>`,
    mount() {
      const have = async () => { const b = $('#have .body'); if (!b) return; const n = S.down.length; b.innerHTML = String(n ? h`<p class="note" style="margin-bottom:14px">${many(n, 'song')}, ${megs(Files.total())}<span id="room"></span>.</p><div class="acts" style="margin-bottom:16px">${playAll(reg(S.down))}<button class="btn" data-act="wipe">${I('trash')}Remove all</button></div><div class="dlrows">${rows(S.down, { c2: true })}</div>` : h`<div class="blank" style="padding:0 0 8px"><h3>Nothing downloaded yet</h3><p class="note">Tap the arrow next to any song below and it stays here for when you’re offline.</p></div>`); lit(); covers(b); const r = await Files.room(), e = $('#room'); if (e && r > 1e8) e.textContent = `, with ${megs(r)} of space left` };
      const free = () => fill('crated', () => Api.crate(kind), d => h`<div class="dlrows">${rows(d, { c2: true, max: 24 })}</div>`, { c2: true, n: 10, empty: h`<p class="note">Nothing here right now.</p>` }); let had = S.down.length; have(); free();
      $$('[data-fk]').forEach(b => b.onclick = () => { kind = b.dataset.fk; $$('[data-fk]').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#crated .body').innerHTML = String(ghosts(10, 1)); free() });
      const on = () => { if (S.down.length !== had) { had = S.down.length; have() } }; document.addEventListener('files', on); return () => document.removeEventListener('files', on);
    }
  };
};

/* library: everything you've kept, on this device */
View.library = tab => {
  tab = ['songs', 'radio', 'lists', 'artists', 'history'].includes(tab) ? tab : 'songs'; const n = Object.keys(S.heard).length;
  const T = [['songs', 'Liked songs', S.liked.length], ['lists', 'Playlists', S.lists.length], ['radio', 'Stations', S.stations.length], ['artists', 'Artists', S.artists.length], ['history', 'History', 0]];
  const none = (t, p, to, b) => h`<div class="blank"><h2>${t}</h2><p class="note">${p}</p><a class="btn sm" href="${to}">${b}</a></div>`;
  const body = {
    songs: () => S.liked.length ? h`<div class="acts" style="margin-bottom:18px">${playAll(reg(S.liked))}</div>${rows(S.liked, { c2: true })}` : none('No liked songs yet', 'Tap the heart on any song and it stays here.', '#/hits/' + landOf(C.home), 'See what’s popular'),
    radio: () => S.stations.length ? rows(S.stations, { c2: true, where: true }) : none('No saved stations yet', 'Tap the heart on a station and it stays here.', '#/world', 'Open the world'),
    lists: () => h`<button class="btn sm" data-act="newlist" style="margin-bottom:22px">${I('plus')}New playlist</button>${S.lists.length ? wall(S.lists.map(l => ({ title: l.name, by: many(l.items.length, 'song'), art: l.items[0]?.big || l.items[0]?.art, to: '#/list/' + l.id }))) : h`<p class="note">Playlists you make show up here. Add songs with the three dots next to them.</p>`}`,
    artists: () => S.artists.length ? folk(S.artists) : none('No artists yet', 'Open an artist and add them to your library.', '#/artists', 'Browse A to Z'),
    history: () => S.recent.length ? h`${rows(S.recent, { c2: true, where: true })}<button class="btn sm" data-act="forget" style="margin-top:20px">${I('trash')}Clear history</button>` : none('Nothing played yet', 'Whatever you play shows up here.', '#/', 'Go to Home')
  };
  return { title: 'Library', stay: true, html: h`<div class="bandhead"><h1>Your library</h1></div><div class="paper"><div class="chips" role="group" aria-label="Library">${T.map(([k, t, c]) => h`<a class="chip" href="#/library/${k}" aria-current="${yn(k === tab)}">${t}${c > 0 && h` <span>${c}</span>`}</a>`)}</div>${body[tab]()}${Ads.card()}
    <section class="sec"><header><h2>Your trip so far</h2></header><div class="tally"><b>${n}</b><span>${n ? `of ${C.list.length} countries heard. ${n < 5 ? 'Spin the world to add another.' : ''}` : `of ${C.list.length} countries. Listen to a station for a few seconds and its country lands here.`}</span></div>${n ? h`<div class="posters">${Object.entries(S.heard).sort((a, b) => b[1] - a[1]).map(([c]) => C.by[c] && poster(C.by[c]))}</div>` : h`<button class="btn sm" data-act="spinhome">${I('spin')}Spin the world</button>`}</section></div>` };
};
View.list = id => {
  const l = S.lists.find(x => x.id === id); if (!l) return { title: 'Playlist', html: h`<div class="bandhead"><h1>That playlist is gone</h1></div><div class="paper"><a class="btn sm" href="#/library/lists">See your playlists</a></div>` };
  const r = reg(l.items); return { title: l.name, html: h`${heroOf({ title: l.name, sq: true, sub: many(l.items.length, 'song') }, l.items[0]?.big || l.items[0]?.art, h`${l.items.length > 0 && playAll(r)}<button class="btn" data-act="renlist" data-id="${id}">${I('edit')}Rename</button><button class="btn" data-act="dellist" data-id="${id}">${I('trash')}Delete</button>`)}<div class="paper" data-list="${id}">${l.items.length ? rows(l.items, { rank: true }) : h`<div class="blank"><h3>Nothing in here yet</h3><p class="note">Find a song, open its three dots, and choose Add to playlist.</p><a class="btn sm" href="#/search">Find songs</a></div>`}</div>` };
};
