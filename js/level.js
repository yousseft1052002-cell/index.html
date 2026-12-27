/* Even volume. Songs are mastered at very different levels: a loud one can sound more than
   twice as loud as a quiet one. This finds each song's loudness and turns loud ones down. */
const Level = (() => {
  const TARGET = -14, RATE = 44100, known = S.lv; let oc;                                   // the level big streaming apps aim for
  /* loudness the way broadcasters measure it (ITU-R BS.1770): weighted for the ear, silence ignored */
  function lufs(ab) {
    const n = ab.length, hop = RATE / 10, bins = Math.floor(n / hop), e = new Float64Array(bins);
    for (let c = 0; c < Math.min(2, ab.numberOfChannels); c++) {
      const x = ab.getChannelData(c); let a1 = 0, a2 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bins; i++) { let s = 0; for (let k = i * hop, end = k + hop; k < end; k++) { let w = x[k] + 1.6636551132560204 * a1 - .7125954280732254 * a2; const y = 1.5308412300503478 * w - 2.6509799951547297 * a1 + 1.169079079921587 * a2; a2 = a1; a1 = w; w = y + 1.9891696736297957 * b1 - .9891990357870394 * b2; const z = w - 2 * b1 + b2; b2 = b1; b1 = w; s += z * z } e[i] += s / hop }
    }
    const q = []; for (let i = 0; i + 4 <= bins; i++) q.push((e[i] + e[i + 1] + e[i + 2] + e[i + 3]) / 4); const db = v => -.691 + 10 * Math.log10(v || 1e-12), avg = l => l.reduce((a, b) => a + b, 0) / l.length;
    const loud = q.filter(v => db(v) > -70); if (loud.length < 5) return bins > 30 && !loud.length ? -99 : null; const gate = db(avg(loud)) - 10, l = loud.filter(v => db(v) > gate); return l.length ? db(avg(l)) : null;
  }
  async function hear(buf) { oc ??= new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, RATE, RATE); return lufs(await oc.decodeAudioData(buf)) }
  /* listen to two places in the song and trust the louder one */
  async function two(part) { const l = await Promise.all([.28, .62].map(async m => { try { const b = await part(m); return b ? await hear(b) : null } catch { return null } })), ok = l.filter(v => v != null); return ok.length ? Math.max(...ok) : null }
  async function find(t) {
    if (known[t.id] != null) return known[t.id]; if (DATA.lv[t.id] != null) return DATA.lv[t.id]; let v = null;
    if (t.k === 'd') v = await Api.gain(t.id);
    else if (Files.has(t)) { const b = await (await fetch(await Files.link(t.id))).blob(); v = await two(async m => b.slice(Math.floor(b.size * m), Math.floor(b.size * m) + 300000).arrayBuffer()) }
    else if (!S.lite) v = await two(async m => { const a = Math.floor(t.dur * 40000 * m), r = await fetch(Api.stream(t.id), { headers: { Range: `bytes=${a}-${a + 230000}` } }); return r.status === 206 ? r.arrayBuffer() : null });
    if (v == null || !isFinite(v) || v < -60) return null; v = Math.round(v * 10) / 10; known[t.id] = v; const k = Object.keys(known); if (k.length > 900) delete known[k[0]]; save(); return v;
  }
  /* a station is also heard on the side for a few seconds, when it allows that, so loud ones can be turned down */
  const air = new Map();
  async function station(t) {
    if (t.hls || S.lite) return null; const c = air.get(t.id); if (c && Date.now() - c[1] < 36e5) return c[0];
    const ac = new AbortController(), parts = []; let n = 0, v = null; const stop = setTimeout(() => ac.abort(), 9000);
    try { const r = await fetch(t.via || t.url, { signal: ac.signal, referrerPolicy: 'no-referrer' }); if (!r.ok || !r.body) return null; const rd = r.body.getReader(); while (n < 150000) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length } } catch { } finally { clearTimeout(stop); ac.abort() }
    if (n > 40000) try { v = await hear(await new Blob(parts).arrayBuffer()) } catch { } if (v != null) air.set(t.id, [v, Date.now()]); return v;
  }
  /* how far to turn this song down: 1 leaves it alone */
  const trim = l => l == null ? 1 : Math.max(.22, Math.min(1, 10 ** ((TARGET - l) / 20)));
  return { find, station, trim, lufs, RADIO: 1 };   // a station that won't be measured is left as it is
})();
