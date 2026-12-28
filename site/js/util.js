/* Settings you may want to change */
const CONFIG = {
  NAME: 'Laffa',          // the app's name, also used when asking Audius for songs
  V: '1.3.2',
  SITE: 'https://music.laffa.workers.dev/', // Laffa's address. The phone app starts there
  LIST: 'c1',             // the folder with Laffa's own song list, next to the app or on the website for the phone app
  HLS: ['lib/hls.light.min.js', ''] // plays stations that send their sound in small pieces
};

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
class Html { constructor(s) { this.s = s } toString() { return this.s } }
const show = v => v == null || v === false || v === true ? '' : v instanceof Html ? v.s : Array.isArray(v) ? v.map(show).join('') : esc(v);
/* h`...` builds HTML and escapes every value put into it, so names from the internet stay text */
const h = (p, ...v) => new Html(p.reduce((a, s, i) => a + show(v[i - 1]) + s));
const yn = v => v ? 'true' : 'false';
const wait = ms => new Promise(r => setTimeout(r, ms));
const later = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms) } };
const pick = a => a[Math.floor(Math.random() * a.length)];
const mix = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a };
/* keeps an Arabic name in its place inside an English line */
const iso = s => /[\u0590-\u08ff]/.test(s) ? `\u2068${s}\u2069` : s;
const mmss = s => { s = Math.max(0, Math.round(s || 0)); const H = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, z = String(s % 60).padStart(2, '0'); return H ? `${H}:${String(m).padStart(2, '0')}:${z}` : `${m}:${z}` };
const many = (n, one, more = one + 's') => `${Number(n).toLocaleString('en')} ${n === 1 ? one : more}`;
/* one spelling for matching: no accents, no Arabic vowel marks, one form of alef, yeh and teh marbuta */
const LETTER = { 'ø': 'o', 'ð': 'd', 'đ': 'd', 'ł': 'l', 'ı': 'i', 'æ': 'ae', 'œ': 'oe', 'ß': 'ss', 'þ': 'th', 'ə': 'e', 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ی': 'ي', 'ک': 'ك', 'ة': 'ه', 'ؤ': 'و', 'ئ': 'ي' };
const plain = s => String(s).toLowerCase().normalize('NFD').replace(/[\p{M}\u0640]/gu, '').normalize('NFC').replace(/[øðđłıæœßþəأإآٱىیکةؤئ]/g, c => LETTER[c]).replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();
/* one key for the same song under its different titles: "Hello (feat. X) [Remastered]" is "hello", but a live version or a remix stays its own song */
const songKey = t => { const inner = /[([{][^()[\]{}]*[)\]}]/g, keep = m => /remix|live|acoustic|instrumental|karaoke|sped|slowed|cover|demo|unplugged|orchestr|piano|حفل|ريمكس/i.test(m) ? ` ${m.slice(1, -1)} ` : ' '; return plain(String(t).replace(inner, keep).replace(inner, keep).replace(/ [-–] (.*(remaster|version|radio edit|original mix|soundtrack).*|from .*)$/i, '').replace(/ (feat|ft)\.? .*$/i, '')) };
/* land colours, shared by the record, the posters and the shelf */
const LAND = ['#FFC043', '#FF7F5C', '#FF9FBA', '#6FD0B4', '#B9A6F7'];
const hue = s => { let n = 7; for (const c of String(s)) n = (n * 31 + c.charCodeAt(0)) >>> 0; return LAND[n % 5] };

/* ---------- icons ---------- */
const ICON = {
  home: '<path d="M4 11.200 12 4l8 7.200V19a1 1 0 0 1-1 1h-4.500v-6h-5v6H5a1 1 0 0 1-1-1z"/>',
  world: '<circle cx="10.500" cy="13.500" r="7.500"/><circle class="f" cx="10.500" cy="13.500" r="1.700"/><path d="M21 3v5.500l-6 5"/>',
  artists: '<path d="M3 11h18v9H3zM5.500 11V6.500h5.500V11M13 11V4h5.500v7"/>',
  search: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="m20 20-4.700-4.700"/>',
  library: '<path d="M4.500 4v16M9 4v16M13.500 4v16M17 5l3.700 14.500"/>',
  play: '<path class="f" d="M7.500 4.300v15.400L20 12z"/>', pause: '<path class="f" d="M6.500 4.500h4v15h-4zM13.500 4.500h4v15h-4z"/>',
  next: '<path class="f" d="M5 5v14l10.500-7zM16.500 5H19v14h-2.500z"/>', prev: '<path class="f" d="M19 5v14L8.500 12zM5 5h2.500v14H5z"/>',
  shuffle: '<path d="M3 7h3.200C11.500 7 12 17 17.200 17H21M3 17h3.200c1.700 0 2.900-1 3.800-2.400M13.500 9.400C14.400 8 15.500 7 17.200 7H21M18 4l3 3-3 3M18 14l3 3-3 3"/>',
  repeat: '<path d="M4 12V9.500A3.500 3.500 0 0 1 7.500 6H20M17 3l3 3-3 3M20 12v2.500a3.500 3.500 0 0 1-3.500 3.500H4M7 21l-3-3 3-3"/>',
  one: '<path d="M4 12V9.500A3.500 3.500 0 0 1 7.500 6H20M17 3l3 3-3 3M20 12v2.500a3.500 3.500 0 0 1-3.500 3.500H4M7 21l-3-3 3-3M11 10.500l1.500-1v5"/>',
  heart: '<path class="h" d="M12 20S3.500 15 3.500 9.200A4.700 4.700 0 0 1 12 6.600a4.700 4.700 0 0 1 8.500 2.600C20.500 15 12 20 12 20z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', dots: '<circle class="f" cx="5" cy="12" r="1.900"/><circle class="f" cx="12" cy="12" r="1.900"/><circle class="f" cx="19" cy="12" r="1.900"/>',
  vol: '<path class="f" d="M3.500 9.300v5.400H7l5 4.300V5L7 9.300z"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18.300 6.300a8 8 0 0 1 0 11.400"/>', mute: '<path class="f" d="M3.500 9.300v5.400H7l5 4.300V5L7 9.300z"/><path d="m16 9.500 5 5M21 9.500l-5 5"/>',
  queue: '<path d="M4 6h16M4 11h16M4 16h7"/><path class="f" d="M14.500 14v7l6-3.500z"/>', moon: '<path d="M20 14.300A8.300 8.300 0 1 1 9.700 4 6.800 6.800 0 0 0 20 14.300z"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>', back: '<path d="m15 5-7 7 7 7"/>', down: '<path d="m5 9 7 7 7-7"/>',
  out: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>', share: '<path d="M12 3v12M8 7l4-4 4 4M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"/>',
  trash: '<path d="M5 7h14M10 4h4M7 7l1 13h8l1-13"/>', gear: '<path d="M4 7h8.500M17.500 7H20M4 17h2.500M11.500 17H20"/><circle cx="15" cy="7" r="2.300"/><circle cx="9" cy="17" r="2.300"/>',
  get: '<path d="M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14"/>', check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>', spin: '<path d="M20 12a8 8 0 1 1-2.400-5.700M20 3.500v4h-4"/><circle class="f" cx="12" cy="12" r="1.800"/>',
  radio: '<path d="M4 9.500h16V20H4zM7 9.500 16.500 4"/><circle cx="9" cy="14.700" r="2.300"/><path d="M14.500 13h2.500M14.500 16.500h2.500"/>', person: '<circle cx="12" cy="8" r="4"/><path d="M4.500 20c.8-4 3.800-6 7.500-6s6.700 2 7.500 6"/>', edit: '<path d="m5 19 1-4L16.500 4.500l3 3L9 18z"/>', flag: '<path d="M5.500 21V4.500M5.500 5c4-2.500 7.500 2 13 0v9c-5.500 2-9-2.500-13 0"/>', eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>', help: '<path d="M4 5.500h16v11h-9l-4.500 4v-4H4z"/><path d="M9.800 9.300a2.300 2.300 0 1 1 3.200 2.100c-.7.300-1 .7-1 1.300"/><circle class="f" cx="12" cy="14.300" r=".6"/>', person: '<circle cx="12" cy="8.300" r="3.800"/><path d="M4.500 20c1-4 4-5.600 7.500-5.600s6.500 1.600 7.500 5.600"/>', disc: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.800"/>', copy: '<path d="M8.500 8.500h11v11h-11z"/><path d="M15.500 8.500v-4h-11v11h4"/>',
  /* the official sign is a small record with a check on its label */
  seal: '<circle class="f" cx="12" cy="12" r="10.500"/><path class="v" d="m7.400 12.400 3.200 3.200 6-6.600"/>'
};
const I = n => new Html(`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`);

/* ---------- what the app remembers, on this device only ---------- */
const S = (() => {
  let d = {}; try { d = JSON.parse(localStorage.getItem('laffa')) || {} } catch { }
  return Object.assign({ liked: [], stations: [], artists: [], lists: [], recent: [], down: [], hide: [], heard: {}, rest: {}, vol: matchMedia('(pointer: coarse)').matches ? 1 : .9, sky: 'music', noise: true, even: true, lite: false, whole: true, cc: '', lv: {}, q: [], qi: -1 }, d);
})();
const keep = () => { try { localStorage.setItem('laffa', JSON.stringify(S)) } catch { } dispatchEvent(new Event('laffa:kept')) }, save = later(keep, 250);
addEventListener('pagehide', keep); document.addEventListener('visibilitychange', () => document.hidden && keep());

/* ---------- countries ---------- */
const C = (() => {
  const en = new Intl.DisplayNames(['en'], { type: 'region' }), ar = new Intl.DisplayNames(['ar'], { type: 'region' });
  const own = { PS: 'Palestine', HK: 'Hong Kong', MO: 'Macau', CD: 'DR Congo', CG: 'Congo', MM: 'Myanmar', TR: 'Türkiye', SY: 'Syria', FK: 'Falkland Islands' };
  const spell = { 'Sao Paulo': 'São Paulo', 'Bogota': 'Bogotá', 'Asuncion': 'Asunción', 'Ho Chi Minh': 'Ho Chi Minh City', 'El Aaiun': 'Laayoune', 'Port-au-Prince': 'Port-au-Prince', 'Reunion': 'Réunion', 'Noumea': 'Nouméa', 'Curacao': 'Curaçao' };
  const list = DATA.countries.filter(c => c.c !== 'TF' && c.c !== 'IO'), by = {};
  for (const c of list) { c.name = own[c.c] || en.of(c.c); c.ar = c.c === 'PS' ? 'فلسطين' : ar.of(c.c); const t = c.z.split('/').pop().replace(/_/g, ' '); c.city = spell[t] || t; c.p ??= [c.a, c.o]; by[c.c] = c }
  const fmt = {}, clock = z => { fmt[z] ??= new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: z }); const [t, m] = fmt[z].format(new Date()).replace(/\u202f/g, ' ').split(' '); return { t, m: m.toLowerCase() } };
  const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone } catch { return '' } })();
  const region = (() => { try { return new Intl.Locale(navigator.language).region } catch { return '' } })();
  const home = (list.find(c => c.z === tz) || by[DATA.tz?.[tz]] || by[region] || by.EG).c;
  return { list, by, dots: DATA.dots, clock, home, arab: by[home].r === 'Arab world' || /^ar/.test(navigator.language || ''), phase: c => Sky.phase(c.p[0], c.p[1]), sun: c => Sky.height(c.p[0], c.p[1]) };
})();
