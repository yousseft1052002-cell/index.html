/* Full songs by famous artists. Small lists link each song to its official audio on YouTube, and YouTube's own
   player plays it. No account and no key are needed. A song is looked up by a short code made from its artist and
   title, so the player only reads the one small list it needs: one line for each song, the code and then the video. The lists are made by full/build.mjs from the open
   LAION-DISCO-12M song index (Apache 2.0) and the open ListenBrainz lists (CC0). */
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
  const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', web = /^http/.test(location.protocol);
  /* which list a song is in (00 to ff), and its five-letter code there */
  function code(s) {
    let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) }
    a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909); a >>>= 0; b >>>= 0;
    return [(a & 255).toString(16).padStart(2, '0'), B[b & 63] + B[b >>> 6 & 63] + B[b >>> 12 & 63] + B[b >>> 18 & 63] + B[b >>> 24 & 63]];
  }
  /* the website has its own lists. The phone app and the single file ask the website first, which is the newest, and the phone app also carries a copy */
  const from = web && !window.LaffaAndroid ? [''] : window.LaffaAndroid ? [CONFIG.SITE, ''] : [CONFIG.SITE], got = {};
  const list = n => got[n] ??= (async () => { for (const at of from) try { const r = await fetch(`${at}full/${n}.txt`, at && AbortSignal.timeout ? { signal: AbortSignal.timeout(4000) } : {}); if (r.ok) return await r.text() } catch { } delete got[n]; return '' })();
  /* the video ids for a song, best first */
  async function ids(t) {
    const who = akey(t.artist);
    for (const f of forms(t.title)) { const [n, k] = code(who + '|' + f), s = await list(n), o = []; for (let i = 0; i < s.length; i += 17) if (s.startsWith(k, i)) o.push(s.slice(i + 5, i + 16)); if (o.length) return o } return [];
  }
  /* famous songs that are known to have no full version, so their rows can say so */
  let none = null; const lacks = t => !!none && none.has(code(akey(t.artist) + '|' + songKey(t.title))[1]);
  async function learn() { if (none) return; const s = await list('none'); none = new Set(); for (let i = 0; i < s.length; i += 6) none.add(s.slice(i, i + 5)); document.dispatchEvent(new CustomEvent('full:ready')) }
  return { code, ids, lacks, learn, warm: t => { for (const f of forms(t.title).slice(0, 1)) list(code(akey(t.artist) + '|' + f)[0]) } };
})();
