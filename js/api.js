/* Where the music comes from.
   Audius         full songs, free, from artists who publish there
   Deezer         every artist, as 30-second previews with a link to the song
   Radio Browser  live radio from almost every country

   Everything becomes one of two shapes:
   song    { k:'a'|'d', id, title, artist, aid, art, big, dur, url, ... }
   station { k:'r', id, name, cc, art, url, br, hls, tags, ... } */
const Api = (() => {
  const AU = ['https://api.audius.co/v1', 'https://discoveryprovider.audius.co/v1'], RB = ['https://de1.api.radio-browser.info', 'https://fi1.api.radio-browser.info', 'https://all.api.radio-browser.info'];
  const cache = new Map(); let rb = 0, jn = 0;
  async function memo(key, min, make) {
    const c = cache.get(key); if (c && Date.now() - c.t < min * 6e4) return c.v;
    const v = make(); cache.set(key, { t: Date.now(), v }); try { return await v } catch (e) { cache.delete(key); throw e }
  }
  async function json(url, ms = 14000) {
    const a = new AbortController(), t = setTimeout(() => a.abort(), ms);
    try { const r = await fetch(url, { signal: a.signal }); if (!r.ok) throw new Error(r.status); return await r.json() } finally { clearTimeout(t) }
  }
  const qs = o => new URLSearchParams(Object.entries(o).filter(([, v]) => v != null && v !== '')).toString();

  /* ---- Audius ---- */
  /* the service asks fast callers to slow down (429): then wait a little longer before asking again */
  const later = e => wait(e.message === '429' ? 1200 + Math.random() * 900 : 350);
  async function audius(path, o = {}) {
    const q = qs({ ...o, app_name: CONFIG.NAME }); let err;
    for (const base of [AU[0], AU[0], AU[1]]) { try { const d = await json(`${base}${path}?${q}`); if (d.data) return d.data; throw new Error('empty') } catch (e) { err = e; await later(e) } }
    throw err;
  }
  const audiusMany = async ids => { const q = ids.map(i => 'id=' + i).join('&') + '&app_name=' + encodeURIComponent(CONFIG.NAME); for (const base of [AU[0], AU[1], AU[0]]) { try { const d = await json(`${base}/tracks?${q}`); if (d.data) return d.data } catch (e) { await later(e) } } throw new Error('audius') };
  const mirrors = a => a && a.mirrors ? a.mirrors : [];
  /* many uploads are called "Artist - Title". Where that is clearly what it is, each part goes in its own line */
  const NOT = /^[(\[]?(the )?(official|original|extended|radio|club|live|acoustic|instrumental|edit|remix|mix|version|intro|outro|vip|sped|slowed|feat|ft|prod|pt|part|reprise|demo|remaster|single|ep|album|master|snippet|preview|clean|explicit|loop)\b/i;
  function named(raw, by) {
    let t = raw.replace(/\s+/g, ' ').trim(), m = t.match(/^\d{1,2} ?[.)-] ?(\D.{2,})$/); by = by.trim(); if (m) t = m[1];
    if (by.length > 2 && t.toLowerCase().startsWith(by.toLowerCase()) && (m = t.slice(by.length).match(/^ ?[-–—:|] ?(.{2,})$/)) && !NOT.test(m[1])) return [m[1], by, ''];
    m = t.match(/^(.{2,80}?) [-–—] (.{2,})$/); if (!m || NOT.test(m[2])) return [t, by, ''];
    const a = plain(m[1]), b = plain(by), w = a.split(' '), own = b.length > 2 && a.includes(b) || a.length > 3 && b.includes(a) || b.split(' ').some(x => x.length > 3 && w.includes(x));
    return own || /\b(records?|recordings|productions)\b/i.test(by) ? [m[2], m[1].replace(/^\W*(premiere|exclusive|free (dl|download))\W+/i, '').trim(), by] : [t, by, ''];
  }
  const songA = t => { const [title, artist, up] = named(t.title, t.user.name); return ({ k: 'a', id: t.id, title, artist, up, aid: t.user.id, art: t.artwork?.['150x150'] || '', big: t.artwork?.['480x480'] || '', am: mirrors(t.artwork), dur: t.duration, url: 'https://audius.co' + t.permalink, ex: t.parental_warning_type === 'explicit', dl: t.is_downloadable && !t.is_download_gated && t.access?.download ? 1 : 0, hq: t.is_original_available && /\.(wav|flac|aiff?)$/i.exec(t.orig_filename || '')?.[1].toLowerCase() || '', from: (t.user.location || '').trim().slice(0, 60), g: t.genre }) };
  const okA = t => t && t.user && t.is_streamable !== false && !t.is_delete && !t.is_unlisted && !t.is_stream_gated && t.access?.stream !== false && t.duration > 20;
  const songsA = (d, searching) => d.filter(t => okA(t) && Safe.song(t, searching)).map(songA), short = l => l.filter(t => t.dur < 660);
  const listA = p => ({ id: p.id, title: p.playlist_name, by: p.user?.name || '', art: p.artwork?.['480x480'] || p.artwork?.['150x150'] || '', am: mirrors(p.artwork), n: p.track_count, album: p.is_album, note: p.description || '', to: '#/playlist/' + p.id });
  const faceA = u => ({ k: 'a', id: u.id, name: u.name, art: u.profile_picture?.['150x150'] || '', big: u.profile_picture?.['480x480'] || '', am: mirrors(u.profile_picture), fans: u.follower_count, n: u.track_count, from: u.location || '', bio: u.bio || '', url: 'https://audius.co/' + u.handle });

  /* ---- Deezer: its public API answers web pages through a script tag ---- */
  function deezer1(path, o) {
    return new Promise((ok, no) => {
      const cb = 'laffaDz' + (++jn), s = document.createElement('script');
      const end = (f, v) => { clearTimeout(t); s.remove(); setTimeout(() => delete window[cb], 3e4); window[cb] = () => { }; f(v) };
      const t = setTimeout(() => end(no, new Error('slow')), 14000);
      window[cb] = d => d && d.error ? end(no, Object.assign(new Error(d.error.message || 'error'), { code: d.error.code })) : end(ok, d);
      s.onerror = () => end(no, new Error('network')); s.referrerPolicy = 'no-referrer'; s.src = `https://api.deezer.com${path}?${qs({ ...o, output: 'jsonp', callback: cb })}`; document.head.append(s);
    });
  }
  async function deezer(path, o = {}) { try { return await deezer1(path, o) } catch (e) { if (e.code === 800) return { data: [] }; await wait(e.code === 4 ? 2500 : 500); return deezer1(path, o) } }
  const cover = (md5, kind = 'cover') => md5 ? `https://cdn-images.dzcdn.net/images/${kind}/${md5}/` : '';
  const songD = (t, alb) => { const m = t.md5_image || t.album?.md5_image || alb?.md5_image, c = cover(m); return { k: 'd', id: t.id, title: t.title, artist: t.artist?.name || alb?.artist?.name || '', aid: t.artist?.id || alb?.artist?.id, art: c && c + (S.lite ? '56x56' : '120x120') + '-000000-80-0-0.jpg', big: c && c + '500x500-000000-80-0-0.jpg', dur: 30, len: t.duration, p: t.preview, url: `https://www.deezer.com/track/${t.id}`, ex: !!t.explicit_lyrics, al: t.album?.id || alb?.id } };
  const songsD = d => (d.data || []).filter(t => t.preview && t.artist).map(t => songD(t));
  const faceD = a => ({ k: 'd', id: a.id, name: a.name, art: `https://api.deezer.com/artist/${a.id}/image?size=medium`, big: a.picture_xl || a.picture_big || `https://api.deezer.com/artist/${a.id}/image?size=big`, fans: a.nb_fan, url: a.link || `https://www.deezer.com/artist/${a.id}` });
  const listD = a => ({ id: a.id, title: a.title, by: (a.release_date || '').slice(0, 4), art: a.cover_medium || '', to: '#/album/' + a.id });

  /* ---- Radio Browser ---- */
  async function radio(path, o) {
    let err; for (let i = 0; i < RB.length; i++) { const base = RB[(rb + i) % RB.length]; try { const d = await json(`${base}/json${path}?${qs(o)}`); rb = (rb + i) % RB.length; return d } catch (e) { err = e } } throw err;
  }
  const tidy = s => String(s || '').replace(/[\t\r\n]+/g, ' ').replace(/\s*[\[(](?:\d+\s*k(?:bps|b\/s)?|mp3|aac\+?|hq|hd|\d+\s*kbps[^)\]]*)[\])]/gi, '').replace(/\s{2,}/g, ' ').replace(/^[-_|.\s*]+|[-_|\s*]+$/g, '').slice(0, 90);
  const canOgg = (() => { try { return !!new Audio().canPlayType('audio/ogg; codecs="vorbis"') } catch { return false } })();
  /* a secure page may only play secure links: use them as they are, or the secure twin of a plain one when that host has it. Session tokens go stale, so those links are rebuilt */
  const TLS = new Set(DATA.tls.split(' '));
  const secure = u => {
    u = String(u || ''); let m; if ((m = u.match(/^https?:\/\/[\w-]+\.radiojar\.com\/([\w.-]+)/))) return 'https://stream.radiojar.com/' + m[1]; if ((m = u.match(/^https?:\/\/stream[\w-]*\.zeno\.fm\/([\w-]+)/))) return 'https://stream.zeno.fm/' + m[1];
    if (/^https:\/\//.test(u)) return u; m = u.match(/^http:\/\/([^/:]+)(?::80)?(\/.*)?$/i); return m && (TLS.has(m[1].toLowerCase()) || /^\d+\.live\.streamtheworld\.com$/.test(m[1])) ? 'https://' + m[1] + (m[2] || '/') : '';
  };
  /* a link with a pass that has run out will only refuse */
  const stale = u => { const m = u.match(/[?&](?:token|jwt|zt)=[\w-]+\.([\w-]+)\./); if (!m) return false; try { return JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))).exp * 1000 < Date.now() } catch { return false } };
  /* laut.fm asks other apps not to play its stations */
  const okR = s => { if (!Safe.station(s)) return false; const c = (s.codec || '').toUpperCase(), u = secure(s.url_resolved) || secure(s.url); return u && !/^https:\/\/([\w-]+\.)*laut\.fm\//.test(u) && !stale(u) && !/H\.?264|AVC|HEVC|FLV|WMA/.test(c) && (canOgg || !/OGG|OPUS/.test(c)) && tidy(s.name).length > 1 };
  /* the directory files Cairo's Sha3by FM under Afghanistan */
  const MOVED = { 'd611bf5f-988e-418d-b017-400762ac2a30': { countrycode: 'EG', tags: 'sha3by,mahraganat,arabic' } };
  const station = s => { s = MOVED[s.stationuuid] ? { ...s, ...MOVED[s.stationuuid] } : s; const url = secure(s.url_resolved) || secure(s.url), b = secure(s.url), alt = b && b !== url && !/\.(pls|m3u|asx|xspf)(\?|$)/i.test(b) ? b : ''; return { k: 'r', id: s.stationuuid, name: tidy(s.name), cc: s.countrycode, art: /^https:/.test(s.favicon) ? s.favicon : '', url, alt, br: s.bitrate, hls: s.hls ? 1 : 0, codec: s.codec, tags: (s.tags || '').split(',').map(t => t.trim()).filter(t => t && t.length < 22).slice(0, 5), home: /^https?:/.test(s.homepage) ? s.homepage : '', clicks: s.clickcount, state: s.state } };
  const unique = l => { const by = new Map(), urls = new Set(), out = []; for (const s of l) { if (urls.has(s.url)) continue; urls.add(s.url); const n = plain(s.name) + s.cc, i = by.get(n); if (i == null) { by.set(n, out.length); out.push(s) } else { const o = out[i], better = S.lite ? s.br && (!o.br || s.br < o.br) : s.br > o.br && s.br <= 512; if (better && s.clicks * 6 > o.clicks) out[i] = { ...s, art: s.art || o.art } } } return out };
  const stations = d => { let l = unique(d.filter(okR).map(station)); if (S.lite) l = [...l.filter(s => s.br && s.br <= 64), ...l.filter(s => !(s.br && s.br <= 64))]; return l };
  /* a station that didn't answer in the last day waits at the end of the list, so Play starts with one that works */
  const odd = u => /^https?:\/\/[^/]+:(?!443\b|80\b)\d+/.test(u);   // for the next hour the same goes for unusual ports, if this network blocks them
  const awake = l => { const now = Date.now(), blocked = now - (S.odd || 0) < 36e5, off = s => now - (S.rest[s.id] || 0) < 864e5 || blocked && odd(s.url); return l.some(off) ? [...l.filter(s => !off(s)), ...l.filter(off)] : l };
  const RQ = { hidebroken: true, order: 'clickcount', reverse: true };

  return {
    odd,
    /* full free songs */
    stream: (id, spare) => `${AU[spare ? 1 : 0]}/tracks/${id}/stream?app_name=${encodeURIComponent(CONFIG.NAME)}`,
    file: id => `https://api.audius.co/v1/tracks/${id}/download?app_name=${encodeURIComponent(CONFIG.NAME)}`,
    /* the hand-checked crate of songs their artists let everyone download */
    crate: k => memo('cr' + k, 60, async () => { const ids = k ? DATA.free[k] : Object.values(DATA.free).flatMap(l => l.slice(0, 7)), got = []; for (let i = 0; i < ids.length; i += 50) got.push(...await audiusMany(ids.slice(i, i + 50))); const at = Object.fromEntries(got.map(t => [t.id, t])); return songsA(ids.map(i => at[i]).filter(Boolean), true).filter(t => t.dl) }),
    /* full songs by Arab artists, picked by hand */
    arab: () => memo('arab', 60, async () => { const got = await audiusMany(DATA.arab), at = Object.fromEntries(got.map(t => [t.id, t])); return songsA(DATA.arab.map(i => at[i]).filter(Boolean), true) }),
    trending: (o = {}) => memo('tr' + qs(o), 20, async () => short(songsA(await audius('/tracks/trending', { limit: 100, time: 'week', ...o })))),
    rising: () => memo('ug', 20, async () => short(songsA(await audius('/tracks/trending/underground', { limit: 60 })))),
    mood: m => memo('md' + m, 60, async () => short(songsA(await audius('/tracks/search', { query: '', mood: m, sort_method: 'popular', limit: 60 })))),
    freeSearch: q => memo('fs' + q, 10, async () => songsA(await audius('/tracks/search', { query: q, limit: 40 }), true)),
    lists: () => memo('pl', 30, async () => (await audius('/playlists/trending', { time: 'week', limit: 30 })).filter(p => p.track_count > 3 && Safe.list(p)).map(listA)),
    list: id => memo('p' + id, 30, async () => { const [p, t] = await Promise.all([audius('/playlists/' + id), audius(`/playlists/${id}/tracks`)]), l = Array.isArray(p) ? p[0] : p; if (!Safe.list(l)) throw new Error('hidden'); return { ...listA(l), songs: songsA(t, true) } }),
    faceA: id => memo('ua' + id, 30, async () => { const u = await audius('/users/' + id); if (!Safe.artist(u)) throw new Error('hidden'); return faceA(u) }),
    songsOfA: id => memo('ut' + id, 30, async () => songsA(await audius(`/users/${id}/tracks`, { limit: 60, sort_method: 'plays' }), true)),

    /* every artist */
    chart: id => memo('ch' + id, 60, async () => songsD(await deezer(`/playlist/${id}/tracks`, { limit: 100 }))),
    genreHits: id => memo('gh' + id, 60, async () => songsD(await deezer(`/chart/${id}/tracks`, { limit: 60 }))),
    search: q => memo('ds' + q, 10, async () => songsD(await deezer('/search', { q, limit: 50 }))),
    songOf: (a, t) => memo(`so${a}|${t}`, 600, async () => songsD(await deezer('/search', { q: `artist:"${a.replace(/"/g, '')}" track:"${t.replace(/"/g, '')}"`, limit: 8 }))),
    faces: q => memo('df' + q, 10, async () => (await deezer('/search/artist', { q, limit: 12 })).data.map(faceD)),
    faceD: id => memo('da' + id, 60, async () => faceD(await deezer('/artist/' + id))),
    topOf: id => memo('dt' + id, 60, async () => songsD(await deezer(`/artist/${id}/top`, { limit: 100 }))),
    albumsOf: id => memo('dl' + id, 60, async () => { const s = new Set(); return (await deezer(`/artist/${id}/albums`, { limit: 100 })).data.sort((a, b) => (b.release_date || '').localeCompare(a.release_date || '')).filter(a => { const n = plain(a.title); if (s.has(n)) return false; s.add(n); return true }).map(listD) }),
    likeThem: id => memo('dr' + id, 60, async () => (await deezer(`/artist/${id}/related`, { limit: 12 })).data.map(faceD)),
    album: id => memo('db' + id, 60, async () => { const a = await deezer('/album/' + id); return { id: a.id, title: a.title, by: a.artist?.name, aid: a.artist?.id, year: (a.release_date || '').slice(0, 4), art: a.cover_big || a.cover_medium, url: a.link, songs: (a.tracks?.data || []).filter(t => t.preview).map(t => songD(t, a)) } }),
    similar: t => t.k === 'd' ? deezer(`/artist/${t.aid}/radio`, { limit: 25 }).then(songsD) : audius('/tracks/trending', { genre: t.g, time: 'month', limit: 60 }).then(d => short(songsA(d))),
    /* preview links stop working after a few minutes, so ask for a new one when needed */
    fresh: t => { const m = /exp=(\d+)/.exec(t.p || ''); return !!t.p && (!m || m[1] * 1000 - Date.now() > 30000) },
    track: id => memo('tk' + id, 5, () => deezer('/track/' + id)), preview: async id => (await Api.track(id)).preview, gain: async id => { const g = (await Api.track(id)).gain; return typeof g === 'number' && g < 0 ? g : null },

    /* radio */
    stations: async (cc, state) => awake(await memo(`rs${cc}${state || ''}${S.lite}`, 15, async () => { const more = state ? [] : Object.keys(MOVED).filter(i => MOVED[i].countrycode === cc), [a, b] = await Promise.all([radio('/stations/search', { ...RQ, countrycode: cc, state, limit: 260 }), more.length ? radio('/stations/byuuid', { uuids: more.join() }).catch(() => []) : []]); return stations([...a.slice(0, 6), ...b, ...a.slice(6)]).filter(s => s.cc === cc).slice(0, 180) })),
    /* Egypt's street songs: a few big ones from each singer, a new mix every half hour */
    street: () => memo('street', 30, async () => { await Full.learn(); const l = (await Promise.all(mix(STREET).slice(0, 11).map(id => Api.topOf(id).catch(() => [])))).map(x => x.filter(t => Tube.can(t)).slice(0, 14)), o = []; for (let i = 0; i < 5; i++) for (const x of l) { const t = x.splice(Math.floor(Math.random() * Math.min(x.length, i < 1 ? 3 : 6)), 1)[0]; if (t && !o.some(y => songKey(y.title) === songKey(t.title))) o.push(t) } if (!o.length) throw new Error('empty'); return o }),
    byTag: tag => memo('rt' + tag + S.lite, 15, async () => stations(await radio('/stations/search', { ...RQ, tag, limit: 130 }))),
    byName: q => memo('rn' + q, 10, async () => stations(await radio('/stations/search', { ...RQ, name: q, limit: 70 }))),
    played: id => { fetch(`${RB[rb]}/json/url/${id}`).catch(() => { }) },
    clear: () => cache.clear()
  };
})();

/* singers of mahraganat and sha3by, by their Deezer number: Hassan Shakosh, Omar Kamal, Hamo Bika, Essam Sasa, Reda El Bahrawy, Hamo El Morshedy, Eslam Kabonga, Nour El Tot, Ahmed Moza, Hoda Bondok,
   Double Zuksh, 3enba, Oka Wi Ortega, El Sawareekh, Ali Loka, Mahmoud El Leithy, Abdel Basset Hamouda, Ahmed Sheba, Ahmed Adaweya, Bosy, Sadat */
const STREET = [69192612, 11231698, 52675902, 51535612, 11986234, 264943292, 89841042, 52675922, 93072922, 67543282, 89863832, 96861692, 13233327, 11677719, 106323122, 11986160, 6396486, 10929758, 6191928, 6919463, 5198024];

/* ---------- genres: a chart, a free shelf and a radio tag for each ---------- */
const GENRES = [
  { id: 'arabic', name: 'Arabic', d: 12, r: 'arabic', full: () => Api.arab() }, { id: 'mahraganat', name: 'Mahraganat', street: 1, r: 'mahraganat', st: 'Sha3by FM' }, { id: 'pop', name: 'Pop', d: 132, a: 'Pop', r: 'pop' }, { id: 'hip-hop', name: 'Hip-hop', d: 116, a: 'Hip-Hop/Rap', r: 'hip hop' }, { id: 'k-pop', name: 'K-pop', pl: 1362510315, r: 'kpop' },
  { id: 'rock', name: 'Rock', d: 152, a: 'Rock', r: 'rock' }, { id: 'rnb', name: 'R&B', d: 165, a: 'R&B/Soul', r: 'rnb' }, { id: 'latin', name: 'Latin', d: 197, a: 'Latin', r: 'latin' }, { id: 'electronic', name: 'Electronic', d: 106, a: 'Electronic', r: 'electronic' },
  { id: 'lo-fi', name: 'Lo-fi', a: 'Lo-Fi', r: 'lofi' }, { id: 'jazz', name: 'Jazz', d: 129, a: 'Jazz', r: 'jazz' }, { id: 'african', name: 'African', d: 2, r: 'afrobeats' }, { id: 'house', name: 'House', a: 'House', r: 'house' },
  { id: 'indian', name: 'Indian', d: 81, r: 'bollywood' }, { id: 'classical', name: 'Classical', d: 98, a: 'Classical', r: 'classical' }, { id: 'reggae', name: 'Reggae', d: 144, a: 'Reggae', r: 'reggae' }, { id: 'dance', name: 'Dance', d: 113, r: 'dance' },
  { id: 'metal', name: 'Metal', d: 464, a: 'Metal', r: 'metal' }, { id: 'folk', name: 'Folk', d: 466, a: 'Folk', r: 'folk' }, { id: 'brazilian', name: 'Brazilian', d: 75, r: 'sertanejo' }, { id: 'soul', name: 'Soul and funk', d: 169, a: 'Funk', r: 'soul' },
  { id: 'country', name: 'Country', d: 84, a: 'Country', r: 'country' }, { id: 'blues', name: 'Blues', d: 153, a: 'Blues', r: 'blues' }, { id: 'techno', name: 'Techno', a: 'Techno', r: 'techno' }, { id: 'soundtracks', name: 'Soundtracks', d: 173, a: 'Soundtrack', r: 'soundtrack' },
  { id: 'indie', name: 'Indie', d: 85, a: 'Alternative', r: 'indie' }, { id: 'ambient', name: 'Ambient', a: 'Ambient', r: 'ambient' }, { id: 'drum-and-bass', name: 'Drum and bass', a: 'Drum & Bass', r: 'drum and bass' }, { id: 'kids', name: 'Kids', d: 95, r: 'kids' }
];
const MOODS = [['Peaceful', 'Peaceful'], ['Upbeat', 'Upbeat'], ['Romantic', 'Romantic'], ['Energizing', 'Energizing'], ['Melancholy', 'Melancholy'], ['Easygoing', 'Easygoing'], ['Empowering', 'Empowering'], ['Tender', 'Tender'], ['Fiery', 'Fiery'], ['Yearning', 'Yearning'], ['Cool', 'Cool'], ['Brooding', 'Brooding'], ['Sophisticated', 'Sophisticated'], ['Rowdy', 'Rowdy']].map(([id, name]) => ({ id, name }));
/* what kind of station is it: worked out from its tags and name */
const KINDS = [
  ['Pop and hits', /\bpop\b|hits?\b|top ?40|charts?|اغاني|أغاني|nogoum|نجوم/i], ['Oldies', /oldies|classic hits|\b[5-9]0s?\b|retro|طرب|classics|kalthoum|kalthom|كلثوم|زمان/i], ['Rock', /rock|metal|punk|grunge/i], ['Dance', /dance|house|techno|trance|electro|edm|club/i],
  ['Hip-hop and R&B', /hip.?hop|\brap\b|r&b|rnb|urban|trap/i], ['Jazz and soul', /jazz|soul|blues|funk|lounge|smooth/i], ['Classical', /classical|opera|orchest|symphon|baroque/i], ['Folk and local', /folk|tradition|country|regional|sertanejo|arabesk|chaabi|شعبي|world music/i],
  ['Chill', /chill|ambient|lo.?fi|relax|sleep|meditat/i], ['News and talk', /news|talk|info\b|informa|notici|nachricht|politic|sport|jazeera|world service|iran international|g[ée]n[ée]ralist|g[ée]naralist|europe ?1\b|france ?(inter|culture)|caracol radio|deutschlandfunk|أخبار|اخبار|إخبار|الجزيرة|رياض|مقاوم|新闻|新聞|财经|財經/i], ['Quran and faith', /quran|qur'an|coran|kuran|islam|muslim|sunnah|salaf|tijani|zawiya|zaouia|al-badr\.net|al7eah|recitation|christian|kristi|cristian|catholic|cat[óo]lic|gospel|church|religio|worship|evang[eé]l|iglesia|igreja|radio maria\b|vatican|jes[uú]s|blessing|agape|bible|biblia|قرآن|قران|تلاو|ترتيل|تراتيل|الشيخ|القارئ|رواية|مشاري|العفاسي|ياسر الدوسري|الحصري|المنشاوي|عبد الباسط|مصطفى إسماعيل|السديس|الشريم|المعيقلي|الغامدي|العجمي|سراج الدين|سلفي|السيرة|الأنبياء|الصحابة|الفتاو|الفقه|أذكار|رقية|المديح|الزاوية|الإيمان|المحبة|الصفا ❦|السيادة|المقرن/i]
];
const kindOf = s => { const t = s.tags.join(' ') + ' ' + s.name, host = t + ' ' + s.url.split('/')[2]; return KINDS.filter(k => k[0] === 'Quran and faith' ? k[1].test(host) && !/christmas|xmas|weihnacht|navid|noël/i.test(s.name) : k[1].test(t)).map(k => k[0]) };
const groupOf = s => { const k = kindOf(s); return k.includes('Quran and faith') ? 'faith' : isMusic(s) ? 'music' : 'talk' };
const isMusic = s => { const k = kindOf(s); return !k.includes('News and talk') && !k.includes('Quran and faith') && !/drama|دراما|sport|fm sport/i.test(s.name) };
