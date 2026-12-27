/* ---------- the sound between stations ---------- */
const Noise = (() => {
  let ctx, buf, src, gain;
  return {
    on() {
      if (!S.noise || src) return;
      try {
        ctx ??= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume();
        if (!buf) { buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = buf.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * .72 + (Math.random() * 2 - 1) * .28; d[i] = l * 1.6 * (.6 + .4 * Math.sin(i / 2300) * Math.sin(i / 7100)) } }
        src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; const f = ctx.createBiquadFilter(), t = ctx.currentTime; f.type = 'bandpass'; f.Q.value = .7; f.frequency.setValueAtTime(700, t); f.frequency.linearRampToValueAtTime(2100, t + 1.6); f.frequency.linearRampToValueAtTime(1100, t + 4);
        gain = ctx.createGain(); gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(.11 * S.vol, t + .18); src.connect(f).connect(gain).connect(ctx.destination); src.start();
      } catch { src = null }
    },
    off() { if (!src) return; const s = src; src = null; try { gain.gain.cancelScheduledValues(ctx.currentTime); gain.gain.setTargetAtTime(0, ctx.currentTime, .22) } catch { } setTimeout(() => { try { s.stop(); if (!src) ctx.suspend() } catch { } }, 1100) }
  };
})();

/* ---------- YouTube's own player, for full songs by famous artists ----------
   YouTube's rules: the video stays in view while it plays, nothing covers it, and it stops when the phone is locked. */
const Tube = (() => {
  let api, pl, tick, on = false, ready = false, turn = 0, tell = null, begun = false, slow = 0; const web = /^http/.test(location.protocol), app = !!window.LaffaAndroid, not = new Set();
  const load = () => api ??= new Promise((ok, no) => { const s = document.createElement('script'), end = () => { api = null; s.remove(); no(new Error('youtube')) }, t = setTimeout(end, 12000); window.onYouTubeIframeAPIReady = () => { clearTimeout(t); ok() }; s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { clearTimeout(t); end() }; document.head.append(s) });
  /* the video sits in its place on the player page, or in the corner while you look around */
  function place() {
    const d = $('#dock'); if (d.hidden) return; const spot = $('#now:not([hidden]) .vid');
    if (spot) { const b = spot.getBoundingClientRect(); d.style.cssText = `left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px;right:auto;bottom:auto;z-index:45;box-shadow:none` } else d.style.cssText = '';
  }
  addEventListener('resize', place); addEventListener('scroll', place, true);
  const dock = v => { $('#dock').hidden = !v; document.body.classList.toggle('docked', v); if (!v) $('#dock').innerHTML = '' };
  const put = (id, at) => at > 1 ? { videoId: id, startSeconds: Math.floor(at) } : id;
  return {
    can: t => web && S.whole && (!t || t.k === 'y' && !not.has(t.id)), miss: t => not.add(t.id), lost: t => not.has(t.id), load, place, get on() { return on }, get ready() { return ready },
    async play(id, cb, at = 0) {
      const me = ++turn; await load(); if (me !== turn) return; tell = cb; begun = false; clearTimeout(slow); slow = setTimeout(() => me === turn && !begun && tell?.blocked(), 60000);   // two ads can take the better part of a minute
      if (on && ready) return pl.loadVideoById(put(id, at));   // one player for the whole list keeps the permission to play that the first tap gave
      on = true; ready = false; dock(true); $('#dock').innerHTML = '<div class="vid"><div id="yt"></div></div>'; place(); clearInterval(tick);
      const mine = pl = new YT.Player('yt', { width: '100%', height: '100%', videoId: id, playerVars: { autoplay: 1, playsinline: 1, rel: 0, origin: location.origin, ...(at > 1 && { start: Math.floor(at) }), ...(app && { fs: 0 }) }, events: {
        onReady: e => { if (pl !== mine) return; ready = true; $('#dock iframe')?.setAttribute('title', 'The song on YouTube'); e.target.setVolume(S.vol * 100); e.target.playVideo() },
        onStateChange: e => { if (pl !== mine) return; if (e.data === 1 || e.data === 3) begun = true; if (e.data !== 2 || begun) tell?.state(e.data) }, onError: e => pl === mine && tell?.error(e.data), onAutoplayBlocked: () => pl === mine && tell?.blocked() } });
      tick = setInterval(() => { try { if (begun) tell?.time(pl.getCurrentTime(), pl.getDuration()) } catch { } }, 400);
    },
    /* the player page slides in, so follow the video's place until it stands still */
    settle() { const t0 = performance.now(), f = () => { place(); if (on && performance.now() - t0 < 900) requestAnimationFrame(f) }; f() },
    stop() { turn++; tell = null; clearTimeout(slow); if (!on) return; on = ready = false; clearInterval(tick); try { pl.destroy() } catch { } pl = null; dock(false) },
    toggle(p) { if (p && app && document.hidden) return; try { p ? pl.playVideo() : pl.pauseVideo() } catch { } }, seek(s) { try { pl.seekTo(s, true) } catch { } }, vol(v) { try { pl.setVolume(v * 100) } catch { } }
  };
})();

/* ---------- the player ---------- */
const Play = (() => {
  const au = new Audio(); au.preload = 'auto'; au.setAttribute('playsinline', '');
  const st = { q: Array.isArray(S.q) ? S.q : [], i: S.qi, status: 'idle', shuffle: false, repeat: 'off', pos: 0, dur: 0, sleep: 0, song: null, tube: false };
  if (!st.q[st.i]) { st.i = st.q.length ? 0 : -1 } if (st.i >= 0) { const t = st.q[st.i]; st.status = 'paused'; st.dur = t.dur || 0 }
  let hls = null, timer = 0, tries = 0, my = 0, order = null, heard = 0, warm = false, fading = 0, lost = 0, since = 0, stall = 0, calm = 0, misses = 0; const app = !!window.LaffaAndroid;
  /* the slider follows the ear: half way sounds about half as loud */
  const ear = v => v ** 1.7; let even = 1, ramp = 0;
  const apply = () => { if (!fading) au.volume = Math.max(0, Math.min(1, ear(S.vol) * even)) };
  function toLevel(to, ms) { cancelAnimationFrame(ramp); if (!ms || document.hidden) { even = to; return apply() } const a = even, t0 = performance.now(), f = t => { const k = Math.min(1, Math.max(0, (t - t0) / ms)); even = a + (to - a) * k; apply(); if (k < 1) ramp = requestAnimationFrame(f) }; ramp = requestAnimationFrame(f) }
  async function level(t, n) { if (!S.even) return toLevel(1); if (live(t)) return toLevel(st.lufs == null ? Level.RADIO : Level.trim(st.lufs), 0); toLevel(.62); try { const l = await Level.find(t); if (n === my) { st.lufs = l; toLevel(Level.trim(l), st.pos > .4 ? 500 : 0) } } catch { if (n === my) toLevel(.62) } }
  /* once a station plays, hear a few seconds of it on the side: turn a loud one down, and move on from one that sends silence */
  let sampled = 0;
  function sample(t, n) {
    if (sampled === n) return; sampled = n; setTimeout(async () => { if (n !== my) return; const l = await Level.station(t).catch(() => null); if (n !== my || l == null) return; if (l < -60) { if (st.q.length > 1 && st.status !== 'paused') { say(`${t.name} is silent right now. Trying the next station.`); rests([t.id]); step(1) } return } st.lufs = l; if (S.even) toLevel(Level.trim(l), 600) }, 900);
  }
  const cur = () => st.q[st.i] || null, live = t => !!t && t.k === 'r', same = (a, b) => !!a && !!b && a.k === b.k && a.id === b.id;
  const tell = n => document.dispatchEvent(new CustomEvent('play:' + n));
  const set = s => { if (st.status === s) return; st.status = s; tell('state'); remote() };
  const remember = () => { S.q = st.q.slice(0, 200); S.qi = st.i; save() };

  /* phones only let sound start from a tap; playing a silent moment in the first tap unlocks the rest */
  function unlock() { if (warm) return; warm = true; if (au.src) return; au.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA='; au.play().catch(() => { }) }
  addEventListener('pointerdown', unlock, { capture: true, once: true }); addEventListener('keydown', unlock, { capture: true, once: true });

  function halt(keep) { clearTimeout(timer); clearTimeout(heard); clearTimeout(stall); deaf(); if (hls) { hls.destroy(); hls = null } if (keep && st.tube) Tube.toggle(false); else { Tube.stop(); st.tube = false } }
  /* flow: the list is moving on (1) or back (-1), so a song that can't play here is passed over */
  async function start(at = 0, flow) {
    const t = cur(); if (!t) return; Ads.cancel(); const whole = t.k === 'y', shut = whole && app && document.hidden;   // YouTube's player may only play while it can be seen
    if (whole && (shut || !Tube.can(t))) {
      if (flow && ++misses < 15 && st.q.some(x => x.k !== 'y' || !shut && Tube.can(x))) return step(flow < 0 ? -1 : 1, true);
      my++; halt(); Noise.off(); au.pause(); st.pos = 0; st.dur = t.dur; st.song = null; st.status = ''; tell('item'); set('paused'); remember(); return shut ? 0 : S.whole ? say(`YouTube can’t play ${t.title} here.`) : askTube()
    }
    const n = ++my; halt(whole); au.pause(); st.pos = at; st.dur = live(t) ? 0 : t.dur || 0; st.song = live(t) && t.now && Date.now() - t.now.at < 6e4 ? t.now : null; st.status = ''; st.ad = false; set('loading'); st.lufs = null; tell('item'); remember();
    if (!at && Ads.due(t)) { await Ads.pause(); if (n !== my) return } if (!at) Ads.count(t); if (!whole) level(t, n);
    if (live(t)) { Noise.on(); Api.played(t.id) } else Noise.off();
    timer = setTimeout(() => n === my && st.status === 'loading' && drops(), live(t) ? odd(t) ? 6500 : 11000 : 22000);
    try {
      if (whole) { try { return await tube(t, n, at, flow) } catch { if (n !== my) return; clearTimeout(timer); Tube.stop(); st.tube = false; if (flow && navigator.onLine !== false && ++misses < 15 && st.q.some(x => x.k !== 'y')) return step(flow < 0 ? -1 : 1, true); tell('item'); set('paused'); return say(navigator.onLine === false ? 'You’re offline. Famous songs need the internet.' : 'YouTube isn’t answering. Try again in a moment.') } }
      let mineU = ''; if (Files.has(t)) { mineU = await Files.link(t.id).catch(() => ''); if (n !== my) return } st.local = !!mineU;
      const src = mineU || (t.k === 'a' ? Api.stream(t.id, t.again) : t.k === 'l' ? Api.sound(t) : t.via || t.url); if (!src) return fail();
      if (t.hls || /\.m3u8(\?|$)/.test(src)) await playHls(src, n); else { au.src = src; if (at > 1) au.currentTime = at; await go(n) }
    } catch { if (n === my) drops() }
  }
  const askTube = () => dlg('Famous songs are off', h`<p class="note" style="margin-bottom:16px">This song plays in YouTube’s own player, which may show an ad of its own. You turned that off.</p><button class="btn go" id="yes" style="padding:0 24px">Turn on and play</button> <button class="btn" data-act="undlg">Keep it off</button>`, d => $('#yes', d).onclick = () => { undlg(); S.whole = true; save(); start() });
  async function tube(t, n, at, flow) {
    const l = [t.id, t.alt].filter(Boolean); let i = 0, seen = 0, moved = 0, again = 0; clearTimeout(timer); timer = setTimeout(() => { if (n === my && st.status === 'loading') { st.ad = true; tell('state') } }, 3500);   // YouTube doesn't say when an ad is on, so the bar says that one can be
    const cb = {
      state(s) { if (n !== my) return; if (s === 1) { tries = misses = 0; clearTimeout(timer); st.ad = false; set('playing'); if (cb.noted) return; cb.noted = 1; note() } else if (s === 2) set('paused'); else if (s === 3) set('loading'); else if (s === 0) ended() },
      blocked() { if (n !== my) return; set('paused'); say('If the video hasn’t started, tap it.') }, time(p, d) {
        st.pos = p || 0; if (d) st.dur = d; tell('time'); if (p !== seen || !p || st.status === 'paused') { seen = p; moved = Date.now(); return }
        /* the song started and then stood still: load it again from the same second once, then move on */
        if (Date.now() - moved < (again ? 30000 : 20000)) return; moved = Date.now(); if (navigator.onLine === false) return fail(); if (!again++) return void Tube.play(l[i], cb, p); say('YouTube stopped sending this song. Trying the next one.'); step(1, true);
      },
      error() { if (n !== my) return; if (++i < l.length) return Tube.play(l[i], cb); Tube.miss(t); if (st.q.length < 2) return start(); if (!flow) say(`YouTube can’t play ${t.title} here. Trying the next one.`); step(flow < 0 ? -1 : 1, true) }
    };
    if (!st.tube) { st.tube = true; tell('item') } await Tube.play(l[0], cb, at);
  }
  async function go(n) { try { await au.play() } catch (e) { if (n !== my) return; if (e.name === 'NotAllowedError') { clearTimeout(timer); Noise.off(); set('paused'); say('Press play to start the music.') } else if (e.name !== 'AbortError') drops() } }
  /* stations sent in small pieces (HLS): Apple's browsers do this best themselves, elsewhere the library is more reliable and the browser's own player is the spare */
  const hlsLib = () => window.Hls ? Promise.resolve() : hlsLib.p ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = CONFIG.HLS[0]; if (CONFIG.HLS[1]) { s.integrity = CONFIG.HLS[1]; s.crossOrigin = 'anonymous' } s.onload = ok; s.onerror = () => { hlsLib.p = null; s.remove(); no(new Error('hls')) }; document.head.append(s) });
  async function playHls(src, n) {
    const own = !!au.canPlayType('application/vnd.apple.mpegurl'), apple = /AppleWebKit/.test(navigator.userAgent) && !/Chrome\/|Android/.test(navigator.userAgent), direct = () => { hls?.destroy(); hls = null; au.src = src; return go(n) };
    if (own && apple) return direct(); let ok = true; try { await hlsLib() } catch { ok = false } if (n !== my) return; if (!ok || !Hls.isSupported()) { if (own) return direct(); throw new Error('hls') }
    let spare = own; hls = new Hls({ enableWorker: false, maxBufferLength: 20, backBufferLength: 10 });
    hls.on(Hls.Events.ERROR, (_, d) => { if (!d.fatal || n !== my) return; if (spare && !since) { spare = false; direct() } else drops() }); hls.loadSource(src); hls.attachMedia(au); return go(n);
  }
  /* what the station says it is playing, from the moment it plays until it stops */
  let deaf = () => { };
  function listen() { const t = cur(), n = my; deaf(); deaf = Air.follow(t, p => { if (n !== my || cur() !== t) return; const a = st.song; if (a && p && a.title === p.title && a.artist === p.artist && a.art === p.art) return; st.song = p && { ...p }; t.now = p && { ...p, at: Date.now() }; tell('song'); remote() }) }

  /* a station that never started gets one try at its other address, then one at the address the phone finds for it */
  function other(t) {
    if (!live(t) || navigator.onLine === false) return false;
    if (t.alt && !t.swap) { t.swap = 1; [t.url, t.alt] = [t.alt, t.url]; start(); return true }
    if (window.LaffaAndroid?.find && !t.found) { const n = ++my; t.found = 1; found[n] = u => { delete found[n]; if (n !== my) return; if (u) { t.via = u; start() } else fail() }; halt(); LaffaAndroid.find(t.url, n); setTimeout(() => found[n]?.(''), 9000); return true }
    return false;
  }
  const found = window.laffaFound = {}, mute = [];
  /* some networks, such as a campus or an office, block the unusual ports many stations use: after two of those fail, move to one on the ordinary port */
  const odd = t => Api.odd(t.via || t.url); let odds = 0;
  /* once another station plays, the ones that didn't answer on the way are put at the end of their lists for a day */
  const rests = ids => { for (const id of ids) S.rest[id] = Date.now(); const k = Object.keys(S.rest); if (k.length > 150) k.sort((a, b) => S.rest[a] - S.rest[b]).slice(0, k.length - 150).forEach(i => delete S.rest[i]); save() };
  /* the connection dropped in the middle: try the same station, or the same second of the song, before moving on */
  function drops() {
    const t = cur(); if (!t) return; if (!since && other(t)) return;
    if (!since && !live(t) && !t.again && navigator.onLine !== false) { t.again = 1; const n = ++my; halt(); set('loading'); return void setTimeout(() => n === my && st.status === 'loading' && start(), 1300) }   // a song that didn't start gets a second go, from the spare address
    if (since && Date.now() - since < 5000) lost++; if (!since || lost >= 3 || navigator.onLine === false && !live(t)) return fail();
    lost++; const n = ++my, at = live(t) ? 0 : st.pos; halt(); set('loading'); setTimeout(() => n === my && st.status === 'loading' && start(at), 700 * lost * lost);
  }
  function fail() {
    const t = cur(); if (!t) return; my++; since = lost = 0; halt(); Noise.off(); au.pause(); const name = live(t) ? t.name : t.title;
    if (navigator.onLine === false) { const i = st.q.findIndex((x, k) => k > st.i && Files.has(x)); tries = 0; if (i > 0) { st.i = i; say('You’re offline, so this is one of your downloads.'); return start() } set('paused'); return say(S.down.length ? 'You’re offline. Your downloads still play.' : 'You’re offline. Connect to the internet to play music.') }
    if (live(t)) mute.push(t.id);
    if (++tries > 4 || st.q.length < 2) { tries = 0; set('paused'); say(live(t) ? `${name} isn’t answering right now.` : `${name} won’t play right now.`); return }
    if (live(t) && odd(t) && ++odds >= 2) { const i = st.q.findIndex((x, k) => k > st.i && live(x) && !odd(x)); if (i > 0) st.i = i - 1 }
    say(live(t) ? `${name} isn’t answering. Trying the next station.` : `${name} won’t play. Skipping it.`); step(1);
  }
  function note() {
    const t = cur(); if (!t) return; S.recent = [t, ...S.recent.filter(x => !same(x, t))].slice(0, 60); save();
    if (live(t) && !t.solo) { clearTimeout(heard); heard = setTimeout(() => { if (same(cur(), t) && st.status === 'playing' && C.by[t.cc]) { const first = !S.heard[t.cc]; S.heard[t.cc] = Date.now(); save(); if (first) tell('heard') } }, 12000) }
  }
  au.addEventListener('playing', () => { if (!cur() || st.tube || au.src.startsWith('data:')) return; clearTimeout(timer); clearTimeout(stall); tries = misses = 0; since = Date.now(); clearTimeout(calm); calm = setTimeout(() => { lost = 0 }, 20000); Noise.off(); set('playing'); delete cur().again; note(); if (live(cur())) { if (odd(cur())) S.odd = odds = 0; else if (odds >= 2) S.odd = Date.now(); delete S.rest[cur().id]; if (mute.length) rests(mute.splice(0).filter(i => i !== cur().id)); sample(cur(), my); if (listen.n !== my) { listen.n = my; listen() } } });
  au.addEventListener('waiting', () => { if (st.status === 'playing' && !st.tube) { set('loading'); clearTimeout(stall); const n = my; stall = setTimeout(() => n === my && st.status === 'loading' && drops(), 12000) } });
  au.addEventListener('pause', () => { if (st.status === 'playing' && !au.ended && !st.tube) set('paused') });
  au.addEventListener('ended', () => { if (!st.tube && !au.src.startsWith('data:')) live(cur()) ? drops() : ended() });
  au.addEventListener('error', () => { if (cur() && !st.tube && au.getAttribute('src') && !au.src.startsWith('data:') && ['loading', 'playing'].includes(st.status)) drops() });
  au.addEventListener('timeupdate', () => { if (st.tube || !cur() || live(cur())) return; st.pos = au.currentTime; if (isFinite(au.duration) && au.duration > 0) st.dur = au.duration; tell('time') });

  async function ended() { if (st.sleep === 'end') { st.sleep = 0; tell('state'); return set('paused') } since = lost = 0; if (st.repeat === 'one') return start(); step(1, true) }
  async function step(d, auto) {
    const n = st.q.length; if (!n) return; let i = st.i + d;
    if (i >= n) { if (live(cur()) || st.repeat === 'all') i = 0; else { const more = await extend(); if (!more) { st.i = 0; tell('item'); return set('paused') } i = n } } if (i < 0) i = live(cur()) ? n - 1 : 0;
    since = lost = 0; st.i = i; start(0, d);
  }
  /* when a list ends, carry on with songs like the last one */
  async function extend() { const t = cur(); try { const have = new Set(st.q.map(x => x.k + x.id)), m = mix((await Api.similar(t)).filter(x => !have.has(x.k + x.id))).slice(0, 20); st.q.push(...m); if (m.length) tell('queue'); return m.length } catch { return 0 } }

  function list(items, i = 0, o = {}) {
    if (!items.length) return; tries = 0; order = null; i = Math.max(0, Math.min(items.length - 1, i));
    if (live(items[0])) { const t = items[i], g = groupOf(t); items = [...items.filter(x => groupOf(x) === g), ...items.filter(x => groupOf(x) !== g)]; i = items.indexOf(t) } // music follows music, talk follows talk
    st.q = items.slice(); st.i = i;
    if (o.shuffle ?? (st.shuffle && !live(items[0]))) { st.shuffle = true; order = st.q.slice(); const c = o.shuffle ? null : st.q[st.i], rest = mix(st.q.filter(x => x !== c)); st.q = c ? [c, ...rest] : rest; st.i = 0 } else if (o.shuffle === false) st.shuffle = false;
    since = lost = 0; misses = 0; start(0, !!o.flow); tell('queue');
  }
  function toggle() {
    const t = cur(); if (!t) return; if (st.status === 'playing' || st.status === 'loading') { if (st.tube && Tube.ready) { Tube.toggle(false); return set('paused') } my++; Ads.cancel(); clearTimeout(timer); if (st.tube) { Tube.stop(); st.tube = false } deaf(); Noise.off(); set('paused'); au.pause(); if (live(t)) { if (hls) { hls.destroy(); hls = null } au.removeAttribute('src'); au.load() } return }
    if (st.tube) return Tube.toggle(true); if (live(t) || !au.getAttribute('src') || au.src.startsWith('data:') || au.error) return start(live(t) ? 0 : st.pos); const n = my; au.play().then(() => n === my && set('playing')).catch(() => start(st.pos));
  }
  function seek(s) { if (live(cur())) return; s = Math.max(0, Math.min((st.dur || 1) - .25, s)); st.pos = s; if (st.tube) Tube.seek(s); else if (au.getAttribute('src')) { try { au.currentTime = s } catch { } } tell('time'); remote() }
  function shuffle() { if (live(cur())) return; st.shuffle = !st.shuffle; const c = cur(); if (st.shuffle) { order = st.q.slice(); st.q = [...st.q.slice(0, st.i + 1), ...mix(st.q.slice(st.i + 1))] } else if (order) { const left = new Set(st.q); st.q = [...order.filter(x => left.has(x)), ...st.q.filter(x => !order.includes(x))]; st.i = Math.max(0, st.q.indexOf(c)); order = null } remember(); tell('state'); tell('queue') }
  const loop = () => { st.repeat = { off: 'all', all: 'one', one: 'off' }[st.repeat]; tell('state') };
  function volume(v) { S.vol = Math.max(0, Math.min(1, v)); apply(); Tube.vol(S.vol); save(); tell('vol') } apply();
  function add(t, nextUp) { if (!st.q.length || live(cur())) { list([t]); return } st.q.splice(nextUp ? st.i + 1 : st.q.length, 0, { ...t }); remember(); tell('queue') }
  function drop(i) { if (i === st.i) return; st.q.splice(i, 1); if (i < st.i) st.i--; remember(); tell('queue') }

  /* signing out empties the player */
  function clear() { my++; Ads.cancel(); clearTimeout(timer); halt(); Noise.off(); au.pause(); au.removeAttribute('src'); st.q = []; st.i = -1; st.song = null; st.status = 'idle'; tell('state') }

  /* sleep timer: fades out over the last ten seconds */
  function sleep(m) { st.sleep = m === 'end' ? 'end' : m ? Date.now() + m * 6e4 : 0; fading = 0; apply(); tell('state') }
  setInterval(() => { if (typeof st.sleep !== 'number' || !st.sleep) return; const left = st.sleep - Date.now(); if (left <= 0) { st.sleep = 0; fading = 0; if (st.status !== 'paused') toggle(); setTimeout(() => { apply(); Tube.vol(S.vol) }, 400); tell('state'); say('Sleep timer finished. Good night.') } else if (left < 1e4) { fading = 1; au.volume = Math.max(0, Math.min(1, ear(S.vol) * even * left / 1e4)); Tube.vol(S.vol * left / 1e4) } else tell('sleep') }, 1000);

  /* YouTube's player may only play while it can be seen, so it pauses when the phone is locked or another app is opened */
  const away = () => { if (st.tube) Tube.toggle(false) }; if (app) { document.addEventListener('visibilitychange', () => document.hidden && away()); window.laffaAway = away }

  /* lock screen, headphone buttons and the Android app */
  const ms = navigator.mediaSession, act = { play: () => st.status === 'paused' && toggle(), pause: () => st.status !== 'paused' && toggle(), nexttrack: () => step(1), previoustrack: () => back(), seekto: d => seek(d.seekTime), seekforward: () => seek(st.pos + 10), seekbackward: () => seek(st.pos - 10), stop: () => st.status === 'playing' && toggle() };
  if (ms) for (const k in act) { try { ms.setActionHandler(k, act[k]) } catch { } }
  function back() { if (!live(cur()) && st.pos > 4) return seek(0); step(-1) }
  function remote() {
    const t = cur(), p = live(t) && st.song; if (!t) return; const title = p ? p.title : t.star || (live(t) ? t.name : t.title), by = p ? (t.solo ? `${p.artist}, nonstop` : `${iso(p.artist)} on ${iso(t.name)}`) : live(t) ? (C.by[t.cc]?.name || 'Radio') : t.artist, pic = p?.big || p?.who?.art || t.big || t.art || '';
    if (ms) { try { ms.metadata = new MediaMetadata({ title, artist: by, album: CONFIG.NAME, artwork: pic ? [{ src: pic, sizes: '480x480' }] : [] }); ms.playbackState = st.status === 'paused' ? 'paused' : 'playing'; if (!live(t) && st.dur > 0) ms.setPositionState({ duration: st.dur, position: Math.min(st.pos, st.dur), playbackRate: 1 }); else ms.setPositionState?.() } catch { } }
    try { window.LaffaAndroid?.update(title, by, pic, st.status !== 'paused' && st.status !== 'idle', live(t), Math.round(st.pos * 1000), Math.round(st.dur * 1000)) } catch { }
  }
  window.laffaRemote = (c, v) => app && document.hidden && st.tube && c !== 'pause' ? 0 : ({ play: () => st.status === 'paused' && toggle(), pause: () => st.status !== 'paused' && toggle(), toggle, next: () => step(1), prev: back, seek: () => seek(v / 1000) }[c]?.());
  return { st, cur, live, same, list, clear, toggle, next: () => { tries = 0; step(1) }, prev: () => { tries = 0; back() }, seek, shuffle, loop, volume, add, drop, sleep, jump: i => { tries = since = lost = 0; st.i = i; start() }, clearNext: () => { st.q = st.q.slice(0, st.i + 1); remember(); tell('queue') }, unlock, noise: Noise, relevel: () => cur() && !st.tube && level(cur(), my), isOn: t => same(cur(), t), get audio() { return au } };
})();
