/* How Laffa's own song list is filed. The same code files the songs (cat/*.mjs) and finds them again (cat.js):
   every artist has a short number made from their channel, and every word of a name says which small file to read. */
const Words = (() => {
  const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', hex = n => n.toString(16).padStart(4, '0');
  function mix53(s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) } a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909); return [a >>> 0, b >>> 0] }
  /* seven letters for an artist, from the number of their YouTube channel (or from the name when there is none) */
  const artist = s => { const [a, b] = mix53(s); return B[a & 63] + B[a >>> 6 & 63] + B[a >>> 12 & 63] + B[a >>> 18 & 63] + B[b & 63] + B[b >>> 6 & 63] + B[b >>> 12 & 63] };
  const file = id => hex(B.indexOf(id[0]) | B.indexOf(id[1]) << 6 | (B.indexOf(id[2]) & 1) << 12), shard = w => hex(mix53(w)[0] & 8191);
  /* words that say too little to look anything up by, unless the whole name is made of them */
  const STOP = new Set('the a an of in on to and or for is it i you me my we be feat ft de la el los las le les un una une o e y da do dos das em no na en con por que se te di il lo del der die und ich du mi tu al x vs يا في من و ما لا على علي عن'.split(' '));
  const bare = w => /^ال../.test(w) && !/^(الله|الي|اللي|الا)$/.test(w) ? w.slice(2) : w;   // "الحب" and "حب" are filed together
  const sign = s => s.replace(/\$/g, 's').replace(/!(?=\p{L})/gu, 'i').replace(/@(?=\p{L})/gu, 'a');
  function split(s) {
    const o = [], add = t => { for (const w of plain(t).split(' ')) if (w) { const b = bare(w); if (!o.includes(b)) o.push(b) } };
    add(sign(String(s).replace(/[’'`´ʼ]/g, '')).replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')); return o;
  }
  /* every way a name may be typed: "AC/DC" as "ac dc" or "acdc", "P!nk" as "pink", "Ke$ha" as "kesha" */
  function all(s) { const o = split(s); if (/[\p{L}\p{N}][^\p{L}\p{M}\p{N}\s’'`´ʼ]+[\p{L}\p{N}]/u.test(s)) for (const w of plain(sign(String(s))).split(' ')) if (w && !o.includes(bare(w))) o.push(bare(w)); return o }
  const keys = s => { const w = all(s), k = w.filter(x => !STOP.has(x)); return k.length ? k : w };
  /* only the strong consonants, the same for Arabic letters and for Arabic written in Latin letters: "تملي معاك" and "Tamally Maak" */
  const AR = { 'ب': 'b', 'ت': 't', 'ث': 't', 'ج': 'g', 'خ': 'x', 'د': 'd', 'ذ': 'd', 'ر': 'r', 'ز': 'z', 'س': 's', 'ش': 'c', 'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'z', 'غ': 'g', 'ف': 'f', 'ق': 'k', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ڤ': 'f', 'پ': 'b', 'چ': 'g', 'گ': 'g' };
  function bones(t) {
    let s = plain(String(t).replace(/[([{][^()[\]{}]*[)\]}]/g, ' ')); if (!s) return ''; if (/[\u0600-\u06ff]/.test(s)) s = s.split(' ').map(w => w.replace(/^(وال|بال|فال|ال|لل)(?=..)/, m => m[0] === 'ا' ? '' : m[0] === 'ل' ? 'ل' : m[0])).join(' ').replace(/[\u0600-\u06ff]/g, c => AR[c] || '');
    else s = s.split(' ').map(w => w.replace(/^(el|al|il|l)$/, '')).join(' ').replace(/\b(el|al|il)(?=[^aeiou\s][a-z0-9]{2})/g, '').replace(/sh|ch/g, 'c').replace(/kh|5/g, 'x').replace(/gh|8/g, 'g').replace(/th/g, 't').replace(/dh/g, 'd').replace(/ph|v/g, 'f').replace(/[73296]/g, m => ({ '7': '', '3': '', '2': '', '9': 's', '6': 't' }[m])).replace(/[qc](?=.)/g, m => m === 'q' ? 'k' : m).replace(/p/g, 'b').replace(/j/g, 'g').replace(/[aeiouywh0-9]/g, '');
    return s.replace(/ +/g, '').replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1').replace(/^m?rgn(?=.{3})/, '');
  }
  return { artist, file, shard, split, all, keys, bones, STOP, hex };
})();
