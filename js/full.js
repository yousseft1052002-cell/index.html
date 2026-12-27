/* Full songs. Small lists link nearly ten million songs to their official audio on YouTube, and YouTube's own player
   plays it. No account and no key are needed. A song is looked up by a short code made from its artist and title: the
   first part of the code says which of 16,384 small lists to read, so finding a song takes about 10 KB. Each line is
   the rest of the code and then the video. The lists are made by full/build.mjs and full/big.mjs from the open
   LAION-DISCO-12M song index (Apache 2.0), the open ListenBrainz lists (CC0) and the artists' own channels. */
const akey = s => plain(s).replace(/^the /, '');
/* the ways one title can be written: "Samra / سمرة" is also "Samra", and "Name (Other name)" is also "Other name" */
const VERSION_OF = /\b(live|remix|rmx|karaoke|instrumental|acoustic|sped ?up|slowed|cover|medley|mashup|demo|unplugged|orchestral?)\b|حفل|ريمكس/i;
const NOT_A_NAME = /feat|ft\.|remaster|version|live|remix|edit|with |ao vivo|en vivo|en directo|from |bonus|acoustic|sped|slowed|official|album|mono|stereo|deluxe|prod|intro|outro|interlude|skit|original|radio|mix|instrumental|demo|cover|karaoke|part|pt\b|vol|\d/i;
const forms = t => {
  const o = new Set([songKey(t)]), s = String(t).replace(/\s*[([](feat|ft|with|avec|prod)\b[^()[\]]*[)\]]/ig, ''); if (VERSION_OF.test(s)) return [...o];
  for (const p of s.split(/\s*[/|]\s*|\s+[-–—]\s+/)) if (p.trim().length > 1 && !/^(single|ep|bonus.*|radio edit|official.*|remaster.*|\d+|.* version|.*edit|from .*|feat.*)$/i.test(p.trim())) o.add(songKey(p));
  const b = s.match(/[([]([^()[\]]{3,})[)\]]/); if (b && !NOT_A_NAME.test(b[1])) o.add(songKey(b[1])); o.delete(''); return [...o];
};
const Full = (() => {
  const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', web = /^http/.test(location.protocol), got = {}, known = new Map();
  /* which list a song is in (0000 to 3fff), and its five-letter code there */
  function code(s) {
    let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) }
    a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909); a >>>= 0; b >>>= 0;
    return [(a & 16383).toString(16).padStart(4, '0'), B[b & 63] + B[b >>> 6 & 63] + B[b >>> 12 & 63] + B[b >>> 18 & 63] + B[b >>> 24 & 63]];
  }
  /* the website has the lists next to it. The phone app asks the website, and carries a small copy of the famous songs for when that doesn't answer */
  async function read(path, far) { const r = await fetch(path, far && AbortSignal.timeout ? { signal: AbortSignal.timeout(6000) } : {}); if (!r.ok) throw new Error(r.status); return r.text() }
  const list = n => got[n] ??= (async () => {
    const far = CONFIG.LISTS; try { return await read(`${far}full/${n === 'none' ? n : n.slice(0, 2) + '/' + n.slice(2)}.txt`, far) } catch { }
    if (far && web) try { return await read(`full/${n === 'none' ? n : n.slice(2)}.txt`) } catch { } throw new Error('lists')
  })().catch(e => { delete got[n]; throw e });
  const name = t => code(akey(t.artist) + '|' + songKey(t.title)).join('');
  /* the video ids for a song, best first */
  async function ids(t) {
    const who = akey(t.artist), me = name(t); let o = [];
    for (const f of forms(t.title)) { const [n, k] = code(who + '|' + f), s = await list(n); for (let i = 0; i < s.length; i += 17) if (s.startsWith(k, i)) o.push(s.slice(i + 5, i + 16)); if (o.length) break }
    if (known.get(me) !== !!o.length) { known.set(me, !!o.length); if (!o.length) told() } return o;
  }
  /* songs that are known to have no full version, so their rows can say so */
  let none = null, late = 0; const lacks = t => { const c = name(t), k = known.get(c); return k === undefined ? !!none && none.has(c.slice(4)) : !k };
  const told = () => { clearTimeout(late); late = setTimeout(() => document.dispatchEvent(new CustomEvent('full:ready')), 200) };
  async function learn() { if (none) return; const s = await list('none').catch(() => ''); if (!s || none) return; none = new Set(); for (let i = 0; i < s.length; i += 6) none.add(s.slice(i, i + 5)); told() }
  /* look songs up ahead of time, a few at once */
  let busy = 0; const line = []; function next() { while (busy < 5 && line.length) { const t = line.shift(); busy++; ids(t).catch(() => { }).finally(() => { busy--; next() }) } }
  const look = t => { if (S.lite || lacks(t) || known.has(name(t))) return; line.push(t); if (line.length > 60) line.shift(); next() };
  return { code, ids, lacks, learn, look, warm: t => ids(t).catch(() => { }) };
})();
