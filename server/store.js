/* The one database behind Laffa: accounts, sign-ins, saved libraries, payments, ads and counts.
   A password never arrives here. The browser turns it into a long key first (600,000 rounds of
   PBKDF2), and what is kept is a salted hash of that key. Sign-in tokens are kept as hashes too. */
import { DurableObject } from 'cloudflare:workers';
import * as Paymob from './paymob.js';
import * as Fawry from './fawry.js';
import * as Help from './help.js';
import * as Backup from './backup.js';
import * as Charts from './charts.js';

const DAY = 864e5, HOUR = 36e5, MIN = 6e4, enc = new TextEncoder(), ABC = 'abcdefghijkmnpqrstuvwxyz23456789';
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => ABC[x & 31]).join('');
const same = (a, b) => { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0 };
const day = (t = Date.now()) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
/* text people type: one line, no hidden characters */
const line = (s, max) => String(s ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const mail = s => { s = line(s, 121).toLowerCase(); return s.length <= 120 && /^[^\s@<>"'(),:;\\[\]]{1,64}@[^\s@<>"'(),:;\\[\]]+\.[^\s@<>"'(),:;\\[\].]{2,}$/.test(s) ? s : '' };
const weburl = s => { try { const u = new URL(String(s).trim()); return /^https?:$/.test(u.protocol) && u.href.length < 1000 ? u.href : '' } catch { return '' } };
const num = (v, lo, hi, or) => { v = Math.round(Number(v)); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : or };
const json = (d, status = 200, headers = {}) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
class Stop extends Error { constructor(status, code, more = {}) { super(code); this.status = status; this.more = more } }
const no = (status, code, more) => { throw new Stop(status, code, more) };

/* customer data in the admin page. It is hidden here, on the server, so it doesn't even reach the owner's screen until the password is typed again */
const veilMail = s => { const [a, b] = String(s ?? '').split('@'); return b ? `${a.slice(0, a.length > 3 ? 2 : 1)}•••@${b}` : a };
const veilNo = s => { s = String(s ?? ''); return !s ? '' : s.includes('@') ? veilMail(s) : s.replace(/\D/g, '').length >= 8 ? `${s.slice(0, 3)}•••••${s.slice(-3)}` : s.length > 4 ? `•••${s.slice(-2)}` : '•••' };
const veilName = s => { const [a, ...r] = String(s ?? '').split(' '); return [a, ...r.map(x => [...x][0] + '.')].join(' ') }, veilWho = s => { const i = s.lastIndexOf(', '); return i < 0 ? s : `${veilName(s.slice(0, i))}, ${veilMail(s.slice(i + 2))}` };
const veilText = s => String(s ?? '').replace(/[^\s@<>()]+@[^\s@<>()]+/g, veilMail).replace(/\+?\d[\d -]{6,}\d/g, veilNo), plain = s => s, OPEN = { mail: plain, no: plain, name: plain, who: plain, text: plain }, VEIL = { mail: veilMail, no: veilNo, name: veilName, who: veilWho, text: veilText };

const NAMES = { solo: 'Individual', student: 'Student', duo: 'Duo', family: 'Family' };
/* what the owner can change in the admin page, and what it starts as */
const BASE = {
  must: 1, open: 1, contact: '', notice: '', noticeAt: 0,
  plusOn: 1, days: 30, adsOn: 1, every: 4,
  price: 37, stud: 19, studOn: 1, duo: 55, duoOn: 1, fam: 69, famOn: 1, seats: 6,
  songsV: 1, pepper: '', helpOn: 1, aiOn: 1, usual: 'a day', backAt: 0, backTry: 0, backBad: '',
  vfOn: 0, vfNo: '', vfName: '', ipOn: 0, ipNo: '', ipLink: '',
  pmOn: 0, pmPublic: '', pmSecret: '', pmHmac: '', pmCard: '', pmWallet: '',
  fwOn: 0, fwPage: 0, fwLive: 0, fwCode: '', fwKey: '', fwHours: 48
};
const SECRET = ['pmSecret', 'pmHmac', 'fwKey'], PART = 1 << 20, SONG = 45e6;

export class Store extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.env = env; this.sql = ctx.storage.sql; this.hits = new Map(); this.heap = new Map(); this.tally = { plays: 0, shows: 0, taps: 0 }; this.ads = new Map(); this.tops = new Map(); this.asked = new Map(); this.armed = false;
    ctx.blockConcurrencyWhile(async () => this.setup());
  }
  all(q, ...b) { return this.sql.exec(q, ...b).toArray() } one(q, ...b) { return this.sql.exec(q, ...b).toArray()[0] || null } run(q, ...b) { this.sql.exec(q, ...b) }
  setup() {
    this.run(`CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, salt TEXT, hash TEXT, role TEXT NOT NULL DEFAULT 'user', until INTEGER NOT NULL DEFAULT 0, joined INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0, blocked INTEGER NOT NULL DEFAULT 0, why TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', cc TEXT NOT NULL DEFAULT '', fails INTEGER NOT NULL DEFAULT 0, lock INTEGER NOT NULL DEFAULT 0, plays INTEGER NOT NULL DEFAULT 0,
        plan TEXT NOT NULL DEFAULT 'solo', rate INTEGER NOT NULL DEFAULT 0, invite TEXT, stud INTEGER NOT NULL DEFAULT 0, ask TEXT NOT NULL DEFAULT '', lang TEXT NOT NULL DEFAULT '', told INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS users_joined ON users(joined); CREATE UNIQUE INDEX IF NOT EXISTS users_invite ON users(invite) WHERE invite IS NOT NULL; CREATE INDEX IF NOT EXISTS users_ask ON users(id) WHERE ask <> '';
      CREATE TABLE IF NOT EXISTS seats(user TEXT PRIMARY KEY, head TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS seats_head ON seats(head, at);
      CREATE TABLE IF NOT EXISTS songs(id TEXT PRIMARY KEY, title TEXT NOT NULL, artist TEXT NOT NULL, album TEXT NOT NULL DEFAULT '', aid TEXT NOT NULL DEFAULT '', giver TEXT NOT NULL DEFAULT '', signed INTEGER NOT NULL DEFAULT 0, ends INTEGER NOT NULL DEFAULT 0, share INTEGER NOT NULL DEFAULT 0, dl INTEGER NOT NULL DEFAULT 1, mp3 INTEGER NOT NULL DEFAULT 0, ex INTEGER NOT NULL DEFAULT 0, live INTEGER NOT NULL DEFAULT 1, done INTEGER NOT NULL DEFAULT 0, sec INTEGER NOT NULL DEFAULT 0, lufs REAL, mime TEXT NOT NULL DEFAULT '', size INTEGER NOT NULL DEFAULT 0, pic BLOB, pmime TEXT NOT NULL DEFAULT '', v INTEGER NOT NULL DEFAULT 1, made INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS parts(song TEXT NOT NULL, n INTEGER NOT NULL, data BLOB NOT NULL); CREATE UNIQUE INDEX IF NOT EXISTS parts_at ON parts(song, n);
${Charts.TABLES}
      CREATE TABLE IF NOT EXISTS heard(song TEXT, month TEXT, n INTEGER NOT NULL, PRIMARY KEY(song, month)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS sessions(h TEXT PRIMARY KEY, user TEXT NOT NULL, made INTEGER NOT NULL, seen INTEGER NOT NULL, device TEXT NOT NULL DEFAULT '', admin INTEGER NOT NULL DEFAULT 0, peek INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user);
      CREATE TABLE IF NOT EXISTS codes(h TEXT PRIMARY KEY, user TEXT NOT NULL, kind TEXT NOT NULL, exp INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS library(user TEXT PRIMARY KEY, v INTEGER NOT NULL, at INTEGER NOT NULL, data TEXT NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS payments(id TEXT PRIMARY KEY, user TEXT NOT NULL, who TEXT NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL, days INTEGER NOT NULL, plan TEXT NOT NULL DEFAULT 'solo', status TEXT NOT NULL, src TEXT NOT NULL DEFAULT '', ref TEXT NOT NULL DEFAULT '', ord TEXT, txn TEXT, made INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '') WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS payments_status ON payments(status, made); CREATE INDEX IF NOT EXISTS payments_user ON payments(user); CREATE UNIQUE INDEX IF NOT EXISTS payments_txn ON payments(txn) WHERE txn IS NOT NULL; CREATE INDEX IF NOT EXISTS payments_ord ON payments(ord) WHERE ord IS NOT NULL;
      CREATE TABLE IF NOT EXISTS ads(id TEXT PRIMARY KEY, title TEXT NOT NULL, words TEXT NOT NULL DEFAULT '', link TEXT NOT NULL DEFAULT '', spot TEXT NOT NULL DEFAULT 'both', live INTEGER NOT NULL DEFAULT 1, ends INTEGER NOT NULL DEFAULT 0, weight INTEGER NOT NULL DEFAULT 1, v INTEGER NOT NULL DEFAULT 1, mime TEXT NOT NULL DEFAULT '', pic BLOB, w INTEGER NOT NULL DEFAULT 0, h INTEGER NOT NULL DEFAULT 0, shows INTEGER NOT NULL DEFAULT 0, taps INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS plays(day TEXT, cc TEXT, id TEXT, n INTEGER NOT NULL, title TEXT NOT NULL, artist TEXT NOT NULL, PRIMARY KEY(day, cc, id)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS days(day TEXT PRIMARY KEY, ups INTEGER NOT NULL DEFAULT 0, act INTEGER NOT NULL DEFAULT 0, plays INTEGER NOT NULL DEFAULT 0, shows INTEGER NOT NULL DEFAULT 0, taps INTEGER NOT NULL DEFAULT 0, money INTEGER NOT NULL DEFAULT 0, paid INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS talks(id TEXT PRIMARY KEY, user TEXT NOT NULL DEFAULT '', mail TEXT NOT NULL DEFAULT '', topic TEXT NOT NULL DEFAULT '', next TEXT NOT NULL DEFAULT '', lang TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT 'auto', miss INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL, at INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS talks_state ON talks(state, at);
      CREATE TABLE IF NOT EXISTS msgs(id INTEGER PRIMARY KEY AUTOINCREMENT, talk TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL, text TEXT NOT NULL, acts TEXT NOT NULL DEFAULT '[]'); CREATE INDEX IF NOT EXISTS msgs_talk ON msgs(talk, id);
      CREATE TABLE IF NOT EXISTS oops(sig TEXT PRIMARY KEY, what TEXT NOT NULL, place TEXT NOT NULL, v TEXT NOT NULL, n INTEGER NOT NULL, last INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS log(id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, what TEXT NOT NULL, user TEXT NOT NULL DEFAULT '', who TEXT NOT NULL DEFAULT '')`);
    /* added later: when a Fawry code runs out */
    if (!this.one("SELECT 1 x FROM pragma_table_info('payments') WHERE name = 'ends'")) this.run('ALTER TABLE payments ADD COLUMN ends INTEGER NOT NULL DEFAULT 0');
    this.reload(); if (!this.set.pepper) this.save('pepper', rnd(32)); if (this.ready) this.ctx.waitUntil(this.mend().catch(() => { }));
  }
  reload() { this.set = { ...BASE }; for (const { k, v } of this.all('SELECT k, v FROM settings')) try { this.set[k] = JSON.parse(v) } catch { } this.tops.clear(); this.ready = !!this.one("SELECT 1 x FROM users WHERE role = 'owner'") }
  vault() { return this.env.VAULT.get(this.env.VAULT.idFromName('laffa'), { locationHint: 'me' }) }
  /* after going back in time: people who were erased since then are erased again */
  async mend() { for (const { id } of await this.vault().gone()) this.wipe(id) }
  save(k, v) { this.set[k] = v; this.run('INSERT INTO settings(k, v) VALUES(?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, JSON.stringify(v)) }
  count(col, n = 1) { this.run(`INSERT INTO days(day, ${col}) VALUES(?, ?) ON CONFLICT(day) DO UPDATE SET ${col} = ${col} + excluded.${col}`, day(), n) }
  log(what, u) { this.run('INSERT INTO log(at, what, user, who) VALUES(?, ?, ?, ?)', Date.now(), what, u?.id || '', u ? `${u.name}, ${u.email}` : '') }
  /* slows down anyone who tries too often. Addresses are only held in memory */
  limit(key, max, ms) { const n = Date.now(), h = this.hits.get(key); if (this.hits.size > 20000) for (const [k, v] of this.hits) if (v.t < n) this.hits.delete(k); if (!h || h.t < n) return void this.hits.set(key, { n: 1, t: n + ms }); if (++h.n > max) no(429, 'slow', { wait: Math.ceil((h.t - n) / 1000) }) }

  async fetch(req) {
    const url = new URL(req.url), path = url.pathname.slice(5).replace(/\/+$/, ''), ip = req.headers.get('x-ip') || 'x'; if (req.method !== 'GET') this.wake();
    try {
      if (path.startsWith('admin/')) return await this.admin(req, url, path.slice(6), ip);
      if (req.method === 'GET') { const [a, b] = path.split('/'); if (a === 'ad' && b) return this.picture('ads', b); if (a === 'cover' && b) return this.picture('songs', b); if (a === 'song' && b) return await this.sound(req, url, b); const f = /^pay\/fawry\/(p[a-z0-9]{5,30})$/.exec(path); if (f) return await this.fawryback(f[1], url) }
      const f = { 'GET config': () => json(this.config()), 'POST signup': b => this.signup(b, req, ip), 'POST signin': b => this.signin(b, req, ip), 'POST reset': b => this.reset(b, req, ip), 'POST arrive': b => this.arrive(b, req, ip), 'GET top': () => this.chart(url.searchParams.get('cc') || ''), 'POST pay/hook': b => this.hook(b, url), 'POST pay/fawry': b => this.fawryhook(b), 'POST guest': b => this.guest(b, ip), 'POST oops': b => this.oops(b, ip), 'GET pay/back': () => this.back(url) }[`${req.method} ${path}`];
      if (f) return await f(req.method === 'POST' ? await this.body(req) : null);
      const u = await this.who(req), g = { 'GET help': () => this.helped(u, { lang: url.searchParams.get('lang'), shop: url.searchParams.get('shop') }), 'POST help': b => this.help(u, b), 'POST email': b => this.newmail(u, b, ip), 'POST rescue': b => this.rescue(u, b, ip), 'GET me': async () => { this.peek(u); return json(await this.hello(u)) }, 'POST signout': () => this.signout(u), 'POST name': b => this.rename(u, b), 'POST password': b => this.password(u, b, ip), 'DELETE me': b => this.leave(u, b), 'GET library': () => this.library(u), 'PUT library': b => this.keep(u, b), 'POST beat': b => this.beat(u, b, req), 'POST pay/send': b => this.send(u, b), 'POST pay/card': b => this.card(u, b, url), 'POST pay/code': b => this.fawrycode(u, b, url), 'POST pay/page': b => this.fawrypage(u, b, url), 'POST pay/check': () => this.fawrycheck(u), 'DELETE pay': () => this.unsend(u), 'POST depart': () => this.depart(u), 'GET devices': () => json({ devices: this.devices(u) }), 'POST signoutall': () => this.signoutall(u), 'GET songs': () => json({ v: this.set.songsV, songs: this.licensed() }), 'POST student': b => this.student(u, b), 'POST join': b => this.join(u, b, ip), 'POST invite': () => this.newinvite(u), 'POST seat': b => this.unseat(u, b), 'POST quit': () => this.quit(u) }[`${req.method} ${path}`];
      if (!g) no(404, 'nothing'); return await g(req.method === 'GET' ? null : await this.body(req));
    } catch (e) { if (e instanceof Stop) return json({ error: e.message, ...e.more }, e.status); console.error(e.stack || e); return json({ error: 'broken' }, 500) }
  }
  async body(req, max = 2e6) { const s = await req.text(); if (s.length > max) no(413, 'big'); if (!s) return {}; try { const d = JSON.parse(s); if (d && typeof d === 'object' && !Array.isArray(d)) return d } catch { } no(400, 'bad') }

  /* ---------- what every visitor may know ---------- */
  /* the four plans, as they are on sale now */
  plans() { const s = this.set; return [['student', s.stud, s.studOn, 1], ['solo', s.price, 1, 1], ['duo', s.duo, s.duoOn, 2], ['family', s.fam, s.famOn, s.seats]].filter(p => p[2]).map(([id, price, , seats]) => ({ id, price, seats })) }
  size(plan) { return plan === 'duo' ? 2 : plan === 'family' ? this.set.seats : 1 }
  get selling() { const s = this.set; return +(!!s.plusOn && !!(s.vfOn || s.ipOn || s.pmOn || s.fwOn)) }
  config() { const s = this.set; return { ready: +this.ready, must: s.must, open: s.open, contact: s.contact, notice: s.notice ? { id: s.noticeAt, text: s.notice } : null, plus: { on: this.selling, days: s.days, plans: this.plans() }, ads: { on: s.adsOn, every: s.every }, songs: s.songsV } }
  /* the signed-in answer: who you are, how to pay, and the ads to show */
  async hello(u) {
    const s = this.set, me = this.me(u), pay = me.owner || me.host ? {} : { ...(s.vfOn && { vodafone: { no: s.vfNo, name: s.vfName } }), ...(s.ipOn && { instapay: { no: s.ipNo, link: s.ipLink } }), ...(s.pmOn && { paymob: { card: +!!s.pmCard, wallet: +!!s.pmWallet } }), ...(s.fwOn && { fawry: { page: +!!s.fwPage } }) };
    return { ...this.config(), me, pay, list: me.plus || !s.adsOn ? [] : this.adlist(), lib: this.one('SELECT v FROM library WHERE user = ?', u.id)?.v || 0, help: this.unread(u), k: await this.pass(day()) };
  }
  /* a pass for playing licensed songs, new every day, so their addresses are no use to anyone else */
  async pass(d) { return (await sha(this.set.pepper + d)).slice(0, 20) }
  /* does this person have Plus: their own, or a place in someone's Duo or Family */
  cover(u) {
    const now = Date.now(); if (u.role === 'owner') return { plus: 1, until: 0, plan: 'solo' }; if (u.until > now) return { plus: 1, until: u.until, plan: u.plan };
    const s = this.one('SELECT head FROM seats WHERE user = ?', u.id), h = s && this.one('SELECT id, name, until, plan, blocked FROM users WHERE id = ?', s.head); if (h && !h.blocked && h.until > now && this.people(h).some(p => p.id === u.id)) return { plus: 1, until: h.until, plan: h.plan, host: h.name }; return { plus: 0, until: u.until, plan: u.plan };
  }
  people(h) { const n = this.size(h.plan) - 1; return n < 1 ? [] : this.all('SELECT u.id, u.name FROM seats s JOIN users u ON u.id = s.user WHERE s.head = ? ORDER BY s.at LIMIT ?', h.id, n) }
  me(u) {
    const now = Date.now(), c = this.cover(u), p = this.one("SELECT id, kind, plan, amount, status, ref, made, done, ends, note FROM payments WHERE user = ? AND kind <> 'gift' AND status IN ('pending', 'rejected', 'paid', 'code', 'expired', 'canceled') ORDER BY made DESC LIMIT 1", u.id); let ask = {}; try { ask = JSON.parse(u.ask || '{}') } catch { }
    const own = u.until > now && this.size(u.plan) > 1; if (own && !u.invite) { u.invite = rnd(8); this.run('UPDATE users SET invite = ? WHERE id = ?', u.invite, u.id) }
    return { id: u.id, name: u.name, email: u.email, joined: u.joined, owner: +(u.role === 'owner'), ...c, ...(own && { group: { seats: this.size(u.plan), code: u.invite, people: this.people(u) } }), rescue: +!!this.one("SELECT 1 x FROM codes WHERE user = ? AND kind = 'rescue'", u.id), student: { ok: +(u.stud > now), until: u.stud, state: ask.state || '', why: ask.why || '' }, last: p && p.status !== 'canceled' && (p.status === 'pending' || p.status === 'code' || now - (p.done || p.made) < (p.status === 'expired' ? 2 : 14) * DAY) ? p : null };
  }
  adlist() { const now = Date.now(); return this.all('SELECT id, v, title, words, link, spot, weight, w, h FROM ads WHERE live = 1 AND (ends = 0 OR ends > ?) ORDER BY made DESC LIMIT 60', now).map(a => ({ ...a, pic: a.w ? `api/ad/${a.id}?v=${a.v}` : '' })) }
  picture(from, id) { const a = this.one(from === 'ads' ? 'SELECT mime, pic FROM ads WHERE id = ?' : 'SELECT pmime mime, pic FROM songs WHERE id = ?', id); if (!a?.pic) no(404, 'nothing'); return new Response(a.pic, { headers: { 'content-type': a.mime, 'cache-control': 'public, max-age=31536000, immutable', 'content-security-policy': "default-src 'none'" } }) }

  /* ---------- songs the owner has written permission for ---------- */
  licensed() { return this.all('SELECT id, title, artist, album, aid, dl, mp3, ex, sec, lufs, v, pmime, made FROM songs WHERE live = 1 AND done = 1 AND (ends = 0 OR ends > ?) ORDER BY made DESC LIMIT 2000', Date.now()).map(({ pmime, ...s }) => ({ ...s, pic: pmime ? `api/cover/${s.id}?v=${s.v}` : '' })) }
  /* the sound itself, any part of it, for people who are signed in today */
  async sound(req, url, id) {
    const s = this.one('SELECT mime, size, live, done, ends FROM songs WHERE id = ?', id); if (!s || !s.live || !s.done || s.ends && s.ends < Date.now()) no(404, 'nothing'); const k = url.searchParams.get('k') || '', t = Date.now(); if (!(await Promise.all([0, 1, 2].map(n => this.pass(day(t - n * DAY))))).some(x => same(x, k))) no(403, 'signin');
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || ''); let a = 0, b = s.size - 1; if (m && (m[1] || m[2])) { if (m[1]) { a = +m[1]; if (m[2]) b = Math.min(b, +m[2]) } else a = Math.max(0, s.size - +m[2]); if (a > b || a >= s.size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${s.size}` } }) }
    const { readable, writable } = new FixedLengthStream(b - a + 1), w = writable.getWriter(); this.ctx.waitUntil((async () => { try { for (let at = a; at <= b;) { const n = Math.floor(at / PART), d = this.one('SELECT data FROM parts WHERE song = ? AND n = ?', id, n)?.data; if (!d) throw new Error('part'); const from = at - n * PART, to = Math.min(d.byteLength, b - n * PART + 1); await w.write(new Uint8Array(d, from, to - from)); at = n * PART + to } await w.close() } catch (e) { w.abort(e).catch(() => { }) } })());
    return new Response(readable, { status: m ? 206 : 200, headers: { 'content-type': s.mime, 'accept-ranges': 'bytes', ...(m && { 'content-range': `bytes ${a}-${b}/${s.size}` }), 'cache-control': 'private, max-age=86400', 'access-control-expose-headers': 'content-length, content-range' } });
  }

  /* ---------- accounts ---------- */
  device(req, b) { const a = req.headers.get('user-agent') || '', on = /LaffaApp/.test(a) || b?.app ? 'Laffa app' : /Edg\//.test(a) ? 'Edge' : /OPR\//.test(a) ? 'Opera' : /SamsungBrowser/.test(a) ? 'Samsung Internet' : /Firefox\/|FxiOS/.test(a) ? 'Firefox' : /Chrome\/|CriOS/.test(a) ? 'Chrome' : /Safari\//.test(a) ? 'Safari' : 'A browser', os = /iPhone/.test(a) ? 'iPhone' : /iPad/.test(a) ? 'iPad' : /Android/.test(a) ? 'Android' : /Windows/.test(a) ? 'Windows' : /Mac OS/.test(a) ? 'Mac' : /Linux|CrOS/.test(a) ? 'Linux' : 'a device'; return `${on} on ${os}` }
  async open(u, req, b, admin = 0) {
    const t = rnd(44), h = await sha(t), now = Date.now(), dev = this.device(req, b), had = admin ? [] : this.all('SELECT DISTINCT device FROM sessions WHERE user = ? AND admin = 0', u.id).map(d => d.device); this.run('INSERT INTO sessions(h, user, made, seen, device, admin) VALUES(?, ?, ?, ?, ?, ?)', h, u.id, now, now, dev, admin); if (!admin) this.touch(u, now);
    if (['ar', 'en'].includes(b?.lang) && !u.lang) { this.run('UPDATE users SET lang = ? WHERE id = ?', b.lang, u.id); u.lang = b.lang } if (had.length && !had.includes(dev)) this.tell(u.id, 'device', { device: dev, cc: line(req.headers.get('x-cc'), 2), at: now }); return t;
  }
  touch(u, now) { if (day(u.seen) !== day(now)) this.count('act'); this.run('UPDATE users SET seen = ? WHERE id = ?', now, u.id); u.seen = now }
  async who(req) {
    const t = /^Bearer ([a-z0-9]{44})$/.exec(req.headers.get('authorization') || '')?.[1]; if (!t) no(401, 'signin'); const h = await sha(t), now = Date.now(), s = this.one('SELECT user, seen FROM sessions WHERE h = ? AND admin = 0', h), u = s && now - s.seen < 200 * DAY && this.one('SELECT * FROM users WHERE id = ?', s.user); if (!u) no(401, 'signin'); if (u.blocked) no(403, 'blocked', { why: u.why, contact: this.set.contact });
    if (now - s.seen > HOUR) this.run('UPDATE sessions SET seen = ? WHERE h = ?', now, h); if (now - u.seen > HOUR || day(u.seen) !== day(now)) this.touch(u, now); u.h = h; return u;
  }
  key(b, k = 'key') { return /^[0-9a-f]{64}$/.test(b[k] || '') ? b[k] : no(400, 'bad') }
  async lock(u, key) { const salt = rnd(26); return [salt, await sha(salt + key)] }
  async signup(b, req, ip) {
    if (!this.ready) no(503, 'setup'); if (!this.set.open) no(403, 'closed'); this.limit('up' + ip, 40, HOUR); const name = line(b.name, 40), email = mail(b.email), key = this.key(b); if (!name) no(400, 'name'); if (!email) no(400, 'email');
    const [salt, hash] = await this.lock(null, key), now = Date.now(); if (this.one('SELECT 1 x FROM users WHERE email = ?', email)) no(409, 'taken');
    const u = { id: rnd(10), email, name, role: 'user', until: 0, joined: now, seen: 0 }; this.run('INSERT INTO users(id, email, name, salt, hash, joined, cc) VALUES(?, ?, ?, ?, ?, ?, ?)', u.id, email, name, salt, hash, now, line(req.headers.get('x-cc'), 2)); this.count('ups'); const token = await this.open(u, req, b); return json({ token, ...await this.hello(this.fresh(u)) });
  }
  /* checks an email and its key. After eight wrong tries in a row an account rests for a while */
  async check(b, ip) {
    this.limit('in' + ip, 80, 15 * MIN); const email = mail(b.email), key = this.key(b), u = email && this.one('SELECT * FROM users WHERE email = ?', email), now = Date.now(), hash = await sha((u?.salt || 'none') + key); if (!u) no(401, 'wrong');
    if (u.lock > now) no(429, 'slow', { wait: Math.ceil((u.lock - now) / 1000) }); if (!same(hash, u.hash)) { const n = u.fails + 1; this.run('UPDATE users SET fails = ?, lock = ? WHERE id = ?', n, n >= 8 ? now + Math.min(60, 2 ** (n - 8)) * MIN : 0, u.id); no(401, 'wrong') }
    if (u.fails) this.run('UPDATE users SET fails = 0, lock = 0 WHERE id = ?', u.id); return u;
  }
  async signin(b, req, ip) { if (!this.ready) no(503, 'setup'); const u = await this.check(b, ip); if (u.blocked) no(403, 'blocked', { why: u.why, contact: this.set.contact }); const token = await this.open(u, req, b); return json({ token, ...await this.hello(u) }) }
  signout(u) { this.run('DELETE FROM sessions WHERE h = ?', u.h); return json({ ok: 1 }) }
  signoutall(u) { this.run('DELETE FROM sessions WHERE user = ? AND h <> ?', u.id, u.h); return json({ devices: this.devices(u) }) }
  devices(u) { return this.all('SELECT h, device, made, seen FROM sessions WHERE user = ? AND admin = 0 ORDER BY seen DESC LIMIT 30', u.id).map(({ h, ...s }) => ({ ...s, here: +(h === u.h) })) }
  rename(u, b) { const name = line(b.name, 40); if (!name) no(400, 'name'); this.run('UPDATE users SET name = ? WHERE id = ?', name, u.id); return json({ me: this.me({ ...u, name }) }) }
  async password(u, b, ip) { this.limit('pw' + u.id, 10, HOUR); await this.check({ email: u.email, key: b.old }, ip); await this.newkey(u, this.key(b)); this.run('DELETE FROM sessions WHERE user = ? AND h <> ?', u.id, u.h); return json({ ok: 1 }) }
  async newkey(u, key) { const [salt, hash] = await this.lock(u, key); this.run('UPDATE users SET salt = ?, hash = ?, fails = 0, lock = 0 WHERE id = ?', salt, hash, u.id) }
  async leave(u, b) { if (u.role === 'owner') no(403, 'owner'); await this.check({ email: u.email, key: b.key }, u.id); await this.forget(u, 1); return json({ ok: 1 }) }
  /* the password's key is mixed with the email, so a new email comes with a new key */
  async newmail(u, b, ip) { this.limit('pw' + u.id, 10, HOUR); await this.check({ email: u.email, key: b.old }, ip); const email = mail(b.email), key = this.key(b); if (!email) no(400, 'email'); const [salt, hash] = await this.lock(u, key), o = this.one('SELECT id FROM users WHERE email = ?', email); if (o && o.id !== u.id) no(409, 'taken'); this.run('UPDATE users SET email = ?, salt = ?, hash = ? WHERE id = ?', email, salt, hash, u.id); this.run('DELETE FROM sessions WHERE user = ? AND h <> ?', u.id, u.h); return json(await this.hello(this.fresh(u))) }
  /* a code to keep somewhere safe. It opens the account when the password is lost, without asking anyone */
  async rescue(u, b, ip) { this.limit('pw' + u.id, 10, HOUR); await this.check({ email: u.email, key: b.old }, ip); const c = await this.code(u, 'rescue', 16, 3650 * DAY); return json({ code: c.match(/.{4}/g).join('-'), ...await this.hello(u) }) }
  /* an account is erased with everything in it. The amounts stay, without a name, so the owner's sums stay right */
  forget(u, own = 0) { for (const p of this.all("SELECT * FROM payments WHERE user = ? AND kind = 'fawry' AND status = 'code'", u.id)) this.shut(p); this.wipe(u.id); return this.vault().erased(u.id, own) }
  wipe(id) {
    if (this.one("SELECT 1 x FROM users WHERE id = ? AND role = 'owner'", id)) return; this.run('DELETE FROM seats WHERE user = ? OR head = ?', id, id); for (const t of ['sessions', 'codes', 'library']) this.run(`DELETE FROM ${t} WHERE user = ?`, id); this.run('DELETE FROM msgs WHERE talk IN (SELECT id FROM talks WHERE user = ?)', id); this.run('DELETE FROM talks WHERE user = ?', id);
    this.run("UPDATE payments SET who = 'Deleted account', src = '', ref = '', note = '' WHERE user = ?", id); this.run("UPDATE payments SET status = 'canceled', done = ? WHERE user = ? AND status IN ('pending', 'started', 'code')", Date.now(), id); this.run("UPDATE log SET who = 'Deleted account' WHERE user = ?", id); this.run('DELETE FROM users WHERE id = ?', id);
  }
  /* a new password, with a code the owner gives */
  async code(u, kind, n, ms) { const c = rnd(n); this.run('DELETE FROM codes WHERE exp < ? OR (user = ? AND kind = ?)', Date.now(), u.id, kind); this.run('INSERT INTO codes(h, user, kind, exp) VALUES(?, ?, ?, ?)', await sha(`${kind}:${kind === 'hop' ? '' : u.id}:${c}`), u.id, kind, Date.now() + ms); return c }
  async reset(b, req, ip) {
    this.limit('rs' + ip, 20, HOUR); const u = this.one('SELECT * FROM users WHERE email = ?', mail(b.email)), key = this.key(b), typed = line(b.code, 40).toLowerCase().replace(/[^a-z0-9]/g, ''), kind = typed.length > 12 ? 'rescue' : 'reset', h = await sha(`${kind}:${u?.id || ''}:${typed}`); if (u) this.limit('rs' + u.id, 10, HOUR); const c = this.one('SELECT * FROM codes WHERE h = ? AND kind = ? AND exp > ?', h, kind, Date.now()); if (!u || !c || c.user !== u.id) no(401, 'code'); if (u.blocked) no(403, 'blocked', { why: u.why, contact: this.set.contact });
    await this.newkey(u, key); this.run('DELETE FROM codes WHERE h = ?', h); this.run('DELETE FROM sessions WHERE user = ?', u.id); this.tell(u.id, 'newpass'); const token = await this.open(u, req, b); return json({ token, ...await this.hello(u) });
  }
  /* the phone app opens the website already signed in, to pay there: a code that works once, for two minutes */
  async depart(u) { return json({ code: await this.code(u, 'hop', 32, 2 * MIN) }) }
  async arrive(b, req, ip) { this.limit('hop' + ip, 30, HOUR); const h = await sha(`hop::${line(b.code, 40)}`), c = this.one("SELECT * FROM codes WHERE h = ? AND kind = 'hop' AND exp > ?", h, Date.now()), u = c && this.one('SELECT * FROM users WHERE id = ?', c.user); if (!u || u.blocked) no(401, 'code'); this.run('DELETE FROM codes WHERE h = ?', h); const token = await this.open(u, req, b); return json({ token, ...await this.hello(u) }) }

  /* ---------- the saved library: liked songs, playlists and stations, the same on every device ---------- */
  library(u) { const l = this.one('SELECT v, data FROM library WHERE user = ?', u.id); return json(l ? { v: l.v, data: JSON.parse(l.data) } : { v: 0, data: null }) }
  keep(u, b) { this.limit('lib' + u.id, 120, HOUR); const l = this.one('SELECT v, data FROM library WHERE user = ?', u.id), v = l?.v || 0; if (num(b.v, 0, 1e12, -1) !== v) return json({ error: 'older', v, data: l ? JSON.parse(l.data) : null }, 409); const s = JSON.stringify(b.data && typeof b.data === 'object' ? b.data : {}); if (s.length > 15e5) no(413, 'big'); this.run('INSERT INTO library(user, v, at, data) VALUES(?, ?, ?, ?) ON CONFLICT(user) DO UPDATE SET v = excluded.v, at = excluded.at, data = excluded.data', u.id, v + 1, Date.now(), s); return json({ v: v + 1 }) }

  /* ---------- counts: what was played (never by whom) and how often an ad was seen ---------- */
  async beat(u, b, req) {
    this.limit('beat' + u.id, 40, HOUR); const cc = line(req.headers.get('x-cc'), 2) || 'XX', d = this.today(), land = /^[A-Z]{2}$/.test(cc) && cc !== 'XX', ears = []; let n = 0;
    for (const p of Array.isArray(b.plays) ? b.plays.slice(0, 60) : []) { if (!Array.isArray(p)) continue; const id = line(p[0], 40), title = line(p[1], 120), artist = line(p[2], 120); if (!/^[ayl]:[\w-]{4,24}$/.test(id) || !title || id[0] === 'l' && !this.one('SELECT 1 x FROM songs WHERE id = ?', id.slice(2))) continue; n++; const k = `${u.id}|${id}`, s = this.hits.get(k); if (s && s.t > Date.now() && s.n >= 3) continue; this.limit(k, 9, DAY); if (land && !(s && s.t > Date.now()) && (id[0] !== 'y' || /^[\w-]{7}$/.test(p[3] || ''))) ears.push([id, id[0] === 'y' ? p[3] : '']); const w = `${d}|${cc}|${id}`, o = this.heap.get(w); o ? o.n++ : this.heap.set(w, { d, cc, id, n: 1, title, artist }) }
    for (const [id, aid] of ears) Charts.hear(this, { cc, id, aid, day: d, h: (await sha(`${this.set.pepper}|${u.id}|${id}`)).slice(0, 20) });
    if (n) this.run('UPDATE users SET plays = plays + ? WHERE id = ?', n, u.id); this.tally.plays += n;
    if (b.ads && typeof b.ads === 'object') for (const [id, v] of Object.entries(b.ads).slice(0, 60)) { if (!Array.isArray(v) || !/^[a-z0-9]{8}$/.test(id) || !this.one('SELECT 1 x FROM ads WHERE id = ?', id)) continue; const a = this.ads.get(id) || [0, 0], s = num(v[0], 0, 200, 0), t = num(v[1], 0, 50, 0); this.ads.set(id, [a[0] + s, a[1] + t]); this.tally.shows += s; this.tally.taps += t }
    if (this.heap.size > 400) this.flush(); else this.wake(); return json(await this.hello(u));
  }
  wake() { if (!this.armed) { this.armed = true; this.ctx.storage.setAlarm(Date.now() + 45e3) } }
  flush() {
    for (const p of this.heap.values()) this.run('INSERT INTO plays(day, cc, id, n, title, artist) VALUES(?, ?, ?, ?, ?, ?) ON CONFLICT(day, cc, id) DO UPDATE SET n = n + excluded.n', p.d, p.cc, p.id, p.n, p.title, p.artist);
    for (const p of this.heap.values()) if (p.id[0] === 'l') this.run('INSERT INTO heard(song, month, n) SELECT id, ?, ? FROM songs WHERE id = ? ON CONFLICT(song, month) DO UPDATE SET n = n + excluded.n', p.d.slice(0, 7), p.n, p.id.slice(2)); this.heap.clear();
    for (const [id, [s, t]] of this.ads) this.run('UPDATE ads SET shows = shows + ?, taps = taps + ? WHERE id = ?', s, t, id); this.ads.clear(); for (const k in this.tally) if (this.tally[k]) { this.count(k, this.tally[k]); this.tally[k] = 0 }
  }
  async alarm() { this.armed = false; this.flush(); if (this.set.swept !== day()) this.sweep(); await this.codes(); if (this.ready && day(this.set.backAt) !== day() && Date.now() - this.set.backTry > HOUR) { this.save('backTry', Date.now()); await Backup.save(this, 'day') } }
  /* once a day: clear out what has run out */
  sweep() { const now = Date.now(); this.save('swept', day()); this.run('DELETE FROM codes WHERE exp < ?', now); this.run('DELETE FROM sessions WHERE seen < ? OR (admin = 1 AND made < ?)', now - 200 * DAY, now - 7 * DAY); this.run("DELETE FROM payments WHERE status = 'started' AND made < ? OR status = 'expired' AND done < ?", now - 7 * DAY, now - 90 * DAY); this.run('DELETE FROM plays WHERE day < ?', day(now - 60 * DAY)); this.run('DELETE FROM log WHERE at < ?', now - 400 * DAY); this.run('DELETE FROM oops WHERE last < ?', now - 30 * DAY);
    this.run("DELETE FROM msgs WHERE at < ? OR talk IN (SELECT id FROM talks WHERE user = '' AND at < ?)", now - 400 * DAY, now - 60 * DAY); this.run("DELETE FROM talks WHERE user = '' AND at < ?", now - 60 * DAY); for (const u of this.all("SELECT id, plan, until FROM users WHERE until > ? AND until < ? AND told <> until AND role <> 'owner'", now, now + 3 * DAY)) { this.run('UPDATE users SET told = until WHERE id = ?', u.id); this.tell(u.id, 'soon', u) }
    for (const u of this.all('SELECT id, plan, until FROM users WHERE until <= ? AND until > ? AND told = until', now, now - 5 * DAY)) { this.run('UPDATE users SET told = 0 WHERE id = ?', u.id); this.tell(u.id, 'ended', u) } }
  /* a country's top 10 of the day, or which countries have one. Public: it holds songs, and nothing about people */
  today() { const d = day(); if (this.charted !== d) { Charts.make(this, d); this.charted = d } return d }
  chart(cc) { this.today(); return json(/^[A-Z]{2}$/.test(cc) ? Charts.read(this, cc) : { day: this.charted, lands: Charts.lands(this) }) }
  top(cc, days = 14, max = 100, wait = 15) { const k = `${cc}|${days}|${max}`, c = this.tops.get(k); if (c && Date.now() - c.at < wait * MIN) return c.l; const l = this.all(`SELECT id, title, artist, SUM(n) n FROM plays WHERE day >= ? ${/^[A-Z]{2}$/.test(cc) ? 'AND cc = ?' : ''} GROUP BY id ORDER BY n DESC LIMIT ${max}`, ...[day(Date.now() - days * DAY), ...(/^[A-Z]{2}$/.test(cc) ? [cc] : [])]); this.tops.set(k, { at: Date.now(), l }); return l }

  /* ---------- paying ---------- */
  price(plan) { return { solo: this.set.price, student: this.set.stud, duo: this.set.duo, family: this.set.fam }[plan] }
  /* adds days. Moving to another plan changes the days that are left at their price: ten days at 69 are eighteen at 37 */
  grant(id, days, plan = '', rate = 0) {
    const u = this.one('SELECT * FROM users WHERE id = ?', id); if (!u) return null; const now = Date.now(), left = Math.max(0, u.until - now); plan ||= left ? u.plan : 'solo'; rate ||= this.price(plan); const was = u.rate || this.price(u.plan), until = now + (left && plan !== u.plan ? Math.floor(left * was / rate) : left) + days * DAY;
    this.run('UPDATE users SET until = ?, plan = ?, rate = ? WHERE id = ?', until, plan, rate, id); if (this.size(plan) > 1) this.run('DELETE FROM seats WHERE user = ?', id); return { ...u, until, plan };
  }
  paid(p, txn) { if (p.status === 'paid') return false; this.run("UPDATE payments SET status = 'paid', done = ?, txn = COALESCE(?, txn) WHERE id = ?", Date.now(), txn || null, p.id); const u = this.grant(p.user, p.days, p.plan, p.amount); if (u) this.tell(u.id, 'paid', { plan: u.plan, until: u.until }); if (p.kind !== 'gift') { this.count('money', p.amount); this.count('paid') } return u }
  /* the plan someone picked, if it is on sale and they may have it */
  wants(u, b) { const p = this.plans().find(p => p.id === (b.plan || 'solo')); if (!p) no(400, 'plan'); if (p.id === 'student' && u.stud < Date.now()) no(403, 'student'); if (this.cover(u).host) no(409, 'seated'); return p }
  /* a transfer someone says they made. The owner looks for it in their wallet and approves it */
  async send(u, b) {
    const s = this.set, kind = b.kind === 'instapay' ? 'instapay' : 'vodafone'; if (!s.plusOn || !(kind === 'instapay' ? s.ipOn : s.vfOn)) no(403, 'closed'); const w = this.wants(u, b); this.limit('send' + u.id, 12, DAY); const src = line(b.from, 60), ref = line(b.ref, 60); if (src.length < 4) no(400, 'from');
    const p = this.one("SELECT id FROM payments WHERE user = ? AND status = 'pending'", u.id); if (p) this.run('UPDATE payments SET kind = ?, src = ?, ref = ?, amount = ?, days = ?, plan = ?, made = ? WHERE id = ?', kind, src, ref, w.price, s.days, w.id, Date.now(), p.id); else this.run("INSERT INTO payments(id, user, who, kind, amount, days, plan, status, src, ref, made) VALUES(?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)", 'p' + rnd(9), u.id, `${u.name}, ${u.email}`, kind, w.price, s.days, w.id, src, ref, Date.now()); return json(await this.hello(u));
  }
  async unsend(u) { this.run("UPDATE payments SET status = 'canceled', done = ? WHERE user = ? AND status = 'pending'", Date.now(), u.id); for (const p of this.all("SELECT * FROM payments WHERE user = ? AND kind = 'fawry' AND status = 'code'", u.id)) this.shut(p); return json(await this.hello(u)) }

  /* ---------- students, and people who share a Duo or Family ---------- */
  fresh(u) { return this.one('SELECT * FROM users WHERE id = ?', u.id) }
  /* someone asks for the student price. The owner looks at it and says yes for a year, or no */
  async student(u, b) { if (!this.set.studOn) no(403, 'closed'); this.limit('stud' + u.id, 6, DAY); const school = line(b.school, 80), id = line(b.id, 80); if (school.length < 3) no(400, 'school'); if (id.length < 3) no(400, 'sid'); this.run('UPDATE users SET ask = ? WHERE id = ?', JSON.stringify({ school, id, at: Date.now(), state: 'wait' }), u.id); return json(await this.hello(this.fresh(u))) }
  async join(u, b, ip) {
    this.limit('join' + ip, 40, HOUR); this.limit('join' + u.id, 15, HOUR); const code = line(b.code, 40).toLowerCase().replace(/[^a-z0-9]/g, ''), now = Date.now(), h = code.length === 8 && this.one('SELECT * FROM users WHERE invite = ?', code); if (!h || h.until < now || h.blocked || this.size(h.plan) < 2) no(404, 'invite'); if (h.id === u.id) no(400, 'self'); if (u.until > now && this.size(u.plan) > 1) no(409, 'head');
    const P = this.people(h), here = P.some(p => p.id === u.id), free = this.size(h.plan) - 1 - P.length; if (!here && free < 1) no(409, 'full'); if (b.look) return json({ host: h.name, plan: h.plan, here: +here }); if (!here) this.run('INSERT INTO seats(user, head, at) VALUES(?, ?, ?) ON CONFLICT(user) DO UPDATE SET head = excluded.head, at = excluded.at', u.id, h.id, now); return json(await this.hello(u));
  }
  async newinvite(u) { this.limit('inv' + u.id, 20, DAY); if (!this.me(u).group) no(403, 'invite'); this.run('UPDATE users SET invite = ? WHERE id = ?', rnd(8), u.id); return json(await this.hello(this.fresh(u))) }
  async unseat(u, b) { this.run('DELETE FROM seats WHERE user = ? AND head = ?', line(b.id, 20), u.id); return json(await this.hello(u)) }
  async quit(u) { this.run('DELETE FROM seats WHERE user = ?', u.id); return json(await this.hello(u)) }

  /* cards and wallets: Paymob's own page takes the money, then tells us */
  async card(u, b, url) {
    const s = this.set; if (!s.plusOn || !s.pmOn) no(403, 'closed'); this.limit('card' + u.id, 15, HOUR); const phone = String(b.phone || '').replace(/[٠-٩]/g, x => x.charCodeAt(0) - 1632).replace(/[^\d+]/g, '').replace(/^00/, '+').replace(/^0(?=1\d{9}$)/, '+20').slice(0, 18); if (!/^\+?\d{10,17}$/.test(phone)) no(400, 'phone'); const w = this.wants(u, b), id = 'p' + rnd(15);
    this.run("INSERT INTO payments(id, user, who, kind, amount, days, plan, status, made) VALUES(?, ?, ?, 'paymob', ?, ?, ?, 'started', ?)", id, u.id, `${u.name}, ${u.email}`, w.price, s.days, w.id, Date.now()); let r;
    try { r = await Paymob.start(this.keys(), { id, amount: w.price * 100, what: `Laffa Plus ${NAMES[w.id]}, ${s.days} days`, name: u.name, email: u.email, phone, hook: `${url.origin}/api/pay/hook`, back: `${url.origin}/api/pay/back` }) } catch (e) { this.run('DELETE FROM payments WHERE id = ?', id); console.error('Paymob', e.message); no(502, 'paymob') }
    this.run('UPDATE payments SET ord = ? WHERE id = ?', r.order || null, id); return json({ go: r.go });
  }
  keys() { const s = this.set; return { base: this.env.PAYMOB_BASE || 'https://accept.paymob.com', public: s.pmPublic, secret: s.pmSecret, hmac: s.pmHmac, ways: [s.pmCard, s.pmWallet].map(Number).filter(Boolean) } }
  /* the money went back: the days it paid for go too */
  returned(p, by) { if (p.status !== 'paid') return 'ignored'; this.run("UPDATE payments SET status = 'refunded', done = ? WHERE id = ?", Date.now(), p.id); this.run('UPDATE users SET until = MAX(0, until - ?) WHERE id = ?', p.days * DAY, p.user); this.count('money', -p.amount); this.log(`${by} returned a payment`, this.one('SELECT * FROM users WHERE id = ?', p.user)); this.tell(p.user, 'refunded', p); return 'returned' }
  /* one transaction, already checked to be from Paymob */
  settle(t) {
    const p = (t.order && this.one("SELECT * FROM payments WHERE ord = ? AND kind = 'paymob'", t.order)) || (t.mine && this.one("SELECT * FROM payments WHERE id = ? AND ord IS NULL AND kind = 'paymob'", t.mine)); if (!p) return 'unknown';
    if (t.back) return this.returned(p, 'Paymob');
    if (!t.ok) return 'failed'; if (t.currency !== 'EGP' || t.amount !== p.amount * 100) { console.error('Paymob amount', t.amount, p.amount); return 'amount' } if (p.status === 'paid') return 'paid'; if (this.one('SELECT 1 x FROM payments WHERE txn = ?', t.id)) return 'used'; this.paid(p, t.id); return 'paid';
  }
  async hook(b, url) { const t = await Paymob.read(b, url.searchParams.get('hmac') || '', this.set.pmHmac); if (!t) no(401, 'sign'); return json({ ok: this.settle(t) }) }
  /* the listener comes back from Paymob's page */
  async back(url) { const t = await Paymob.returned(url.searchParams, this.set.pmHmac), r = t ? this.settle(t) : url.searchParams.get('success') === 'true' ? 'wait' : 'failed'; return new Response(null, { status: 302, headers: { location: `${url.origin}/#/plus/${r === 'paid' ? 'done' : r === 'failed' ? 'failed' : 'wait'}`, 'cache-control': 'no-store' } }) }

  /* ---------- Fawry: a code people pay in cash, and a page of Fawry's own for cards and wallets ---------- */
  fawry() { const s = this.set; return { base: this.env.FAWRY_BASE || Fawry.home(s.fwLive), code: s.fwCode, key: s.fwKey } }
  /* an Egyptian mobile number, however it is typed. Fawry needs it for the code, and Laffa doesn't keep it */
  mobile(v) { const d = String(v || '').replace(/[٠-٩]/g, x => x.charCodeAt(0) - 1632).replace(/[^\d]/g, '').replace(/^(00)?20(?=1)/, '0').replace(/^1(?=\d{9}$)/, '01'); return /^01[0125]\d{8}$/.test(d) ? d : no(400, 'phone') }
  order(u, w, url) {
    const s = this.set, id = 'p' + rnd(15), now = Date.now(), ends = now + s.fwHours * HOUR; this.run("INSERT INTO payments(id, user, who, kind, amount, days, plan, status, made, ends) VALUES(?, ?, ?, 'fawry', ?, ?, ?, 'started', ?, ?)", id, u.id, `${u.name}, ${u.email}`, w.price, s.days, w.id, now, ends);
    return { id, amount: w.price, item: 'laffa-' + w.id, what: `Laffa Plus ${NAMES[w.id]}, ${s.days} days`, email: u.email, ends, ar: u.lang === 'ar', hook: `${url.origin}/api/pay/fawry`, back: `${url.origin}/api/pay/fawry/${id}` };
  }
  drop(id, e) { this.run("DELETE FROM payments WHERE id = ? AND status = 'started'", id); console.error('Fawry', e.message); no(502, 'fawry') }
  async fawrycode(u, b, url) {
    const s = this.set; if (!s.plusOn || !s.fwOn) no(403, 'closed'); const w = this.wants(u, b), phone = this.mobile(b.phone), old = this.one("SELECT * FROM payments WHERE user = ? AND kind = 'fawry' AND status = 'code' ORDER BY made DESC LIMIT 1", u.id);
    /* the code they have already is still good */
    if (old && old.plan === w.id && old.amount === w.price && old.days === s.days && old.ends > Date.now() + HOUR) return json(await this.hello(u));
    this.limit('fw' + u.id, 12, DAY); const o = this.order(u, w, url); let ref; try { ref = await Fawry.code(this.fawry(), { ...o, phone }) } catch (e) { this.drop(o.id, e) }
    this.run("UPDATE payments SET status = 'code', ref = ? WHERE id = ? AND status = 'started'", ref, o.id); if (old) this.shut(old); return json(await this.hello(this.fresh(u)));
  }
  async fawrypage(u, b, url) {
    const s = this.set; if (!s.plusOn || !s.fwOn || !s.fwPage) no(403, 'closed'); const w = this.wants(u, b), phone = this.mobile(b.phone); this.limit('fw' + u.id, 12, DAY); const o = this.order(u, w, url); try { return json({ go: await Fawry.page(this.fawry(), { ...o, phone }) }) } catch (e) { this.drop(o.id, e) }
  }
  /* closes a code nobody will use. If someone pays it after all, the payment still counts */
  shut(p) { this.run("UPDATE payments SET status = 'canceled', done = ? WHERE id = ? AND status IN ('code', 'started')", Date.now(), p.id); if (p.ref) this.ctx.waitUntil(Fawry.cancel(this.fawry(), p.ref).catch(e => console.error('Fawry', e.message))) }
  /* asks Fawry how an order stands, and does what follows. Never more often than the gap */
  async ask(p, gap = 0) {
    const now = Date.now(); if (now - (this.asked.get(p.id) || 0) < gap) return 'soon'; if (this.asked.size > 5000) this.asked.clear(); this.asked.set(p.id, now);
    let f; try { f = await Fawry.look(this.fawry(), p.id) } catch (e) { console.error('Fawry', e.message); return 'net' } return this.landed(p.id, f);
  }
  landed(id, f) {
    const p = this.one("SELECT * FROM payments WHERE id = ? AND kind = 'fawry'", id); if (!p || f.id && f.id !== id) return 'none'; const end = s => { this.run('UPDATE payments SET status = ?, done = ? WHERE id = ?', s, Date.now(), id); return s };
    if (f.state === 'paid') { if (p.status === 'paid' || p.status === 'refunded') return p.status; if (f.amount !== p.amount) { console.error('Fawry amount', f.amount, p.amount); return 'amount' } if (f.ref && !p.ref) this.run('UPDATE payments SET ref = ? WHERE id = ?', f.ref, id); this.paid(p, 'f' + id); return 'paid' }
    if (f.state === 'back') return this.returned(p, 'Fawry'); if (!['code', 'started'].includes(p.status)) return p.status; if (f.state === 'late') return end('expired'); if (f.state === 'off') return end('canceled');
    /* someone went to Fawry's page and picked a code there */
    if (f.state === 'wait' && p.status === 'started' && f.ref && /fawry/i.test(f.how)) { this.run("UPDATE payments SET status = 'code', ref = ? WHERE id = ?", f.ref, id); return 'code' } return f.state === 'wait' ? p.status === 'code' ? 'code' : 'wait' : f.state;
  }
  /* Fawry says something happened. Laffa asks Fawry itself. The message alone is only enough when Fawry can't be reached and the signature is right */
  async fawryhook(b) { const m = await Fawry.read(b, this.set.fwKey); if (!m) no(400, 'bad'); const p = this.one("SELECT * FROM payments WHERE id = ? AND kind = 'fawry'", m.id); if (p && await this.ask(p, m.ok ? 0 : 10e3) === 'net' && m.ok) this.landed(m.id, m); return new Response(null, { status: 200 }) }
  /* the listener comes back from Fawry's page */
  async fawryback(id, url) { const p = this.one("SELECT * FROM payments WHERE id = ? AND kind = 'fawry'", id), r = p ? await this.ask(p) : 'none'; return new Response(null, { status: 302, headers: { location: `${url.origin}/#/plus${{ paid: '/done', code: '', wait: '/wait', net: '/wait' }[r] ?? '/failed'}`, 'cache-control': 'no-store' } }) }
  /* "I paid it": looks at once */
  async fawrycheck(u) { this.limit('chk' + u.id, 60, HOUR); const p = this.one("SELECT * FROM payments WHERE user = ? AND kind = 'fawry' AND status IN ('code', 'started', 'expired', 'canceled') AND made > ? ORDER BY made DESC LIMIT 1", u.id, Date.now() - 14 * DAY), r = p ? await this.ask(p, 3e3) : 'none'; return json({ ...await this.hello(this.fresh(u)), now: r === 'soon' ? p.status : r }) }
  /* in case Fawry's message got lost: opening Laffa looks too, once a minute at most */
  peek(u) { const p = this.one("SELECT * FROM payments WHERE user = ? AND kind = 'fawry' AND (status = 'code' OR status = 'started' AND made > ?) ORDER BY made DESC LIMIT 1", u.id, Date.now() - DAY); if (p) this.ctx.waitUntil(this.ask(p, 55e3)) }
  /* codes whose time is over */
  async codes() { const now = Date.now(); for (const p of this.all("SELECT * FROM payments WHERE kind = 'fawry' AND status IN ('code', 'started') AND ends < ? ORDER BY ends LIMIT 25", now - 10 * MIN)) if (['code', 'wait', 'none', 'failed'].includes(await this.ask(p, HOUR)) || now > p.ends + 3 * DAY) this.run("UPDATE payments SET status = 'expired', done = ? WHERE id = ? AND status IN ('code', 'started')", now, p.id) }
  /* asks about an order that doesn't exist, to see whether Fawry knows the two values */
  async tryfawry() { const k = this.fawry(); if (!k.code || !k.key) no(400, 'fwkeys'); this.limit('try', 20, HOUR); try { const f = await Fawry.look(k, 'ptry' + rnd(12)); return json(f.code === 9901 ? { ok: 0, said: 'code' } : f.code === 9946 ? { ok: 0, said: 'key' } : { ok: 1 }) } catch (e) { return json({ ok: 0, said: e.message.slice(0, 200) }) } }

  /* ---------- the admin page ---------- */
  async admin(req, url, path, ip) {
    const site = req.headers.get('sec-fetch-site'); if (req.headers.get('x-laffa') !== 'admin' && !(req.method === 'GET' && path.endsWith('.csv')) || site && !['same-origin', 'none'].includes(site)) no(403, 'site'); const bit = req.method === 'POST' && /^backups\/(b[a-z0-9]{9})\/bit$/.exec(path); if (bit) { if (!(await this.owner(req)).shown) no(403, 'hidden'); const d = await req.arrayBuffer(); if (d.byteLength > 4e6) no(413, 'big'); return await this.vault().put(bit[1], num(url.searchParams.get('n'), 0, 5000, 0), new Uint8Array(d)) ? json({ ok: 1 }) : no(404, 'nothing') } const part = req.method === 'POST' && /^songs\/([a-z0-9]{8})\/part$/.exec(path); if (part) { await this.owner(req); return this.part(part[1], num(url.searchParams.get('n'), 0, 99, 0), await req.arrayBuffer()) }
    const b = req.method === 'GET' ? {} : await this.body(req), at = `${req.method} ${path}`;
    const cookie = (t, age) => ({ 'set-cookie': `__Host-laffa=${t}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${age}` });
    if (at === 'GET start') { const u = await this.owner(req).catch(() => null); return json({ ready: +this.ready, in: +!!u, name: u?.name || '' }) }
    /* the first person to open the admin page of a new Laffa makes the owner's account. After that nobody can */
    if (at === 'POST claim') { this.limit('ad' + ip, 20, HOUR); if (this.ready) no(403, 'claimed'); const name = line(b.name, 40), email = mail(b.email), key = this.key(b); if (!name) no(400, 'name'); if (!email) no(400, 'email'); const [salt, hash] = await this.lock(null, key), now = Date.now(); if (this.ready) no(403, 'claimed'); this.ready = true; const u = { id: rnd(10), name, email, role: 'owner', until: 0, joined: now, seen: 0 }; this.run("INSERT INTO users(id, email, name, salt, hash, role, joined, cc) VALUES(?, ?, ?, ?, ?, 'owner', ?, ?)", u.id, email, name, salt, hash, now, line(req.headers.get('x-cc'), 2)); this.log('Laffa was opened', u); return json({ ok: 1 }, 200, cookie(await this.open(u, req, b, 1), 7 * 86400)) }
    if (at === 'POST in') { const u = await this.check(b, ip); if (u.role !== 'owner') no(401, 'wrong'); this.log('The owner signed in', u); return json({ ok: 1 }, 200, cookie(await this.open(u, req, b, 1), 7 * 86400)) }
    /* a lost password: the owner puts a code of their own in Cloudflare, under Settings, Variables, as OWNER_RESET */
    if (at === 'POST recover') { this.limit('ad' + ip, 10, HOUR); const c = String(this.env.OWNER_RESET || ''), u = this.one("SELECT * FROM users WHERE role = 'owner'"); if (c.length < 12 || !u || !same(await sha(c), await sha(String(b.code || '')))) no(401, 'code'); await this.newkey(u, this.key(b)); this.run('DELETE FROM sessions WHERE user = ?', u.id); this.log('The owner set a new password with the code from Cloudflare', u); return json({ ok: 1, email: u.email }, 200, cookie(await this.open(u, req, b, 1), 7 * 86400)) }
    const me = await this.owner(req), id = path.split('/')[1] || '', q = url.searchParams, V = me.shown ? OPEN : VEIL, see = d => json({ ...d, shown: me.shown }), key = () => me.shown || no(403, 'hidden');
    if (at === 'POST show') { await this.check({ email: me.email, key: b.key }, ip); const till = Date.now() + 10 * MIN; this.run('UPDATE sessions SET peek = ? WHERE h = ?', till, me.h); this.log('Looked at customer data', me); return json({ ok: 1, shown: till }) } if (at === 'GET me') return json({ email: me.email, name: me.name }); if (at === 'POST hide') { this.run('UPDATE sessions SET peek = 0 WHERE h = ?', me.h); return json({ ok: 1, shown: 0 }) }
    if (path === 'talks' && req.method === 'GET') return see(this.talks(q, V)); if (path.startsWith('talks/')) return see(await this.talked(id, req.method === 'GET' ? null : b, V, me)); if (path === 'rewind' || path === 'backups' || path.startsWith('backups/')) return await this.backups(req, path.split('/').slice(1), at, b, q, me, ip, key);
    if (at === 'POST out') { this.run('DELETE FROM sessions WHERE h = ?', me.h); return json({ ok: 1 }, 200, cookie('', 0)) }
    if (at === 'GET home') return json(this.home()); if (at === 'GET users') return see(this.users(q, V)); if (at === 'GET payments') return see(this.payments(q, V)); if (at === 'GET ads') { this.flush(); return json({ ads: this.all('SELECT id, title, words, link, spot, live, ends, weight, v, w, h, shows, taps, made FROM ads ORDER BY made DESC').map(a => ({ ...a, pic: a.w ? `api/ad/${a.id}?v=${a.v}` : '' })) }) }
    if (at === 'GET students') return see({ students: this.asks().map(a => ({ ...a, name: V.name(a.name), email: V.mail(a.email), card: V.no(a.card) })) }); if (at === 'GET songs') return json({ k: await this.pass(day()), songs: this.catalogue() }); if (at === 'GET songs.csv') return this.csv('licensed-songs', ['Month', 'Song', 'Singer', 'Permission from', 'Share %', 'Plays', 'All plays in Laffa that month', 'Income that month in EGP'], this.report());
    if (at === 'GET settings') return json(this.settings()); if (at === 'GET log') return see({ log: this.all('SELECT at, what, who FROM log ORDER BY id DESC LIMIT 200').map(l => ({ ...l, who: V.who(l.who) })) }); if (at === 'GET users.csv' || at === 'GET payments.csv') key();
    if (at === 'POST settings') return this.change(b, me); if (at === 'POST paymob') return this.trykeys(url, me); if (at === 'POST fawry') return this.tryfawry();
    if (at === 'GET users.csv') return this.csv('listeners', ['Name', 'Email', 'Joined', 'Last seen', 'Plan', 'Plus until', 'Blocked', 'Songs played', 'Country'], this.all('SELECT * FROM users ORDER BY joined').map(u => [u.name, u.email, day(u.joined), u.seen ? day(u.seen) : '', u.until > Date.now() ? NAMES[u.plan] : '', u.until ? day(u.until) : '', u.blocked ? 'yes' : '', u.plays, u.cc]));
    if (at === 'GET payments.csv') return this.csv('payments', ['Date', 'Who', 'Plan', 'How', 'EGP', 'Days', 'Status', 'From', 'Reference'], this.all("SELECT * FROM payments WHERE status NOT IN ('started', 'code', 'expired') ORDER BY made").map(p => [day(p.made), p.who, NAMES[p.plan], p.kind, p.amount, p.days, p.status, p.src, p.ref]));
    if (path.startsWith('users/')) { const u = this.one('SELECT * FROM users WHERE id = ?', id); if (!u) no(404, 'nothing'); return req.method === 'GET' ? see(this.person(u, V)) : await this.act(u, b, me, V) }
    if (path.startsWith('payments/') && req.method === 'POST') return this.decide(id, b); if (path.startsWith('songs') && req.method === 'POST') return this.song(id, b); if (path.startsWith('songs/') && req.method === 'DELETE') { const a = this.one('SELECT title, artist FROM songs WHERE id = ?', id); if (!a) no(404, 'nothing'); this.run('DELETE FROM parts WHERE song = ?', id); this.run('DELETE FROM songs WHERE id = ?', id); this.save('songsV', this.set.songsV + 1); this.log(`Deleted the song “${a.title}” by ${a.artist}`); return json({ ok: 1 }) }
    if (path.startsWith('ads') && req.method === 'POST') return this.advert(id, b); if (path.startsWith('ads/') && req.method === 'DELETE') { const a = this.one('SELECT title FROM ads WHERE id = ?', id); if (!a) no(404, 'nothing'); this.run('DELETE FROM ads WHERE id = ?', id); this.log(`Deleted the ad “${a.title}”`); return json({ ok: 1 }) }
    no(404, 'nothing');
  }
  async owner(req) { const t = /(?:^|; *)__Host-laffa=([a-z0-9]{44})(?:;|$)/.exec(req.headers.get('cookie') || '')?.[1]; if (!t) no(401, 'signin'); const h = await sha(t), s = this.one('SELECT user, made, peek FROM sessions WHERE h = ? AND admin = 1', h), u = s && Date.now() - s.made < 7 * DAY && this.one("SELECT * FROM users WHERE id = ? AND role = 'owner'", s.user); if (!u) no(401, 'signin'); return { ...u, h, shown: s.peek > Date.now() ? s.peek : 0 } }
  csv(name, head, rows) { const c = v => { v = String(v ?? ''); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v }; return new Response('\ufeff' + [head, ...rows].map(r => r.map(c).join(',')).join('\r\n'), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="laffa-${name}-${day()}.csv"`, 'cache-control': 'no-store' } }) }

  home() {
    this.flush(); const now = Date.now(), t = day(), n = (q, ...b) => this.one(q, ...b).n, month = t.slice(0, 7), D = this.all('SELECT * FROM days WHERE day > ? ORDER BY day', day(now - 30 * DAY)), at = Object.fromEntries(D.map(d => [d.day, d])), blank = { ups: 0, act: 0, plays: 0, shows: 0, taps: 0, money: 0, paid: 0 };
    return {
      users: n("SELECT COUNT(*) n FROM users WHERE role <> 'owner'"), plus: n("SELECT COUNT(*) n FROM users WHERE until > ? AND role <> 'owner'", now), guests: n("SELECT COUNT(*) n FROM seats s JOIN users u ON u.id = s.user JOIN users h ON h.id = s.head WHERE h.until > ? AND h.plan IN ('duo', 'family') AND u.until <= ?", now, now), plans: Object.fromEntries(this.all("SELECT plan, COUNT(*) n FROM users WHERE until > ? AND role <> 'owner' GROUP BY plan", now).map(p => [p.plan, p.n])), asks: this.asks().filter(a => a.state === 'wait').length, licensed: n('SELECT COUNT(*) n FROM songs WHERE live = 1 AND done = 1 AND (ends = 0 OR ends > ?)', now), ending: n('SELECT COUNT(*) n FROM songs WHERE live = 1 AND ends > ? AND ends < ?', now, now + 30 * DAY), blocked: n('SELECT COUNT(*) n FROM users WHERE blocked > 0'), week: n("SELECT COUNT(*) n FROM users WHERE seen > ? AND role <> 'owner'", now - 7 * DAY), today: at[t] || blank, month: this.one("SELECT COALESCE(SUM(money), 0) money, COALESCE(SUM(paid), 0) paid FROM days WHERE day LIKE ?", month + '%'), ever: this.one('SELECT COALESCE(SUM(money), 0) money FROM days').money,
      waiting: n("SELECT COUNT(*) n FROM payments WHERE status = 'pending'"), days: Array.from({ length: 30 }, (_, i) => { const d = day(now - (29 - i) * DAY); return { ...blank, ...at[d], day: d } }), songs: this.top('', 7, 10, 0), talks: n("SELECT COUNT(*) n FROM talks WHERE state = 'wait'"), oops: this.all('SELECT what, place, v, n, last FROM oops ORDER BY last DESC LIMIT 12'), back: { at: this.set.backAt, bad: this.set.backBad }, ads: n('SELECT COUNT(*) n FROM ads WHERE live = 1 AND (ends = 0 OR ends > ?)', now), size: this.sql.databaseSize, set: this.settings()
    };
  }
  users(q, V) {
    const s = line(q.get('q'), 60).toLowerCase().replace(/[%_\\]/g, ''), f = q.get('f') || '', now = Date.now(), W = [], B = []; if (s) { W.push('(LOWER(name) LIKE ? OR email LIKE ?)'); B.push(`%${s}%`, `%${s}%`) } if (f === 'plus') { W.push('until > ?'); B.push(now) } if (f === 'free') { W.push("until <= ? AND role <> 'owner'"); B.push(now) } if (f === 'blocked') W.push('blocked > 0'); if (f === 'new') { W.push('joined > ?'); B.push(now - 7 * DAY) }
    const w = W.length ? 'WHERE ' + W.join(' AND ') : '', by = { seen: 'seen DESC', name: 'LOWER(name)', plays: 'plays DESC' }[q.get('by')] || 'joined DESC', page = num(q.get('p'), 0, 1e5, 0); return { total: this.one(`SELECT COUNT(*) n FROM users ${w}`, ...B).n, page, size: 40, users: this.all(`SELECT id, name, email, role, until, plan, stud, joined, seen, blocked, plays, cc FROM users ${w} ORDER BY ${by} LIMIT 40 OFFSET ?`, ...B, page * 40).map(u => ({ ...u, name: V.name(u.name), email: V.mail(u.email) })) };
  }
  /* people who asked for the student price */
  asks() { return this.all("SELECT id, name, email, ask, stud FROM users WHERE ask <> ''").map(({ ask, ...u }) => { try { return { ...u, ...JSON.parse(ask), id: u.id, card: JSON.parse(ask).id } } catch { return null } }).filter(Boolean).sort((a, b) => b.at - a.at) }
  person(u, V = VEIL) { const { salt, hash, fails, lock, ask, ...p } = u, c = this.cover(u), l = this.one('SELECT at, LENGTH(data) n FROM library WHERE user = ?', u.id); return { user: { ...p, name: V.name(p.name), email: V.mail(p.email), locked: +(lock > Date.now()) }, host: V.name(c.host || ''), people: u.until > Date.now() ? this.people(u).map(x => ({ ...x, name: V.name(x.name) })) : [], payments: this.all("SELECT id, kind, plan, amount, days, status, src, ref, made, done, note FROM payments WHERE user = ? AND status <> 'started' ORDER BY made DESC LIMIT 60", u.id).map(x => ({ ...x, src: V.no(x.src) })), talk: this.one('SELECT id FROM talks WHERE user = ?', u.id)?.id || '', devices: this.all('SELECT device, made, seen, admin FROM sessions WHERE user = ? ORDER BY seen DESC LIMIT 20', u.id), library: l } }
  async act(u, b, me, V) {
    const now = Date.now(), done = (what, more) => { if (what) this.log(what, u); const x = this.one('SELECT * FROM users WHERE id = ?', u.id); return json({ ...(x ? this.person(x, V) : { gone: 1 }), shown: me.shown, ...more }) }; if (u.role === 'owner' && ['block', 'delete', 'signout'].includes(b.do)) no(403, 'owner');
    switch (b.do) {
      case 'block': { const why = line(b.why, 200); this.run('UPDATE users SET blocked = ?, why = ? WHERE id = ?', now, why, u.id); this.run('DELETE FROM sessions WHERE user = ?', u.id); return done(`Blocked${why ? ': ' + why : ''}`) }
      case 'unblock': this.run("UPDATE users SET blocked = 0, why = '' WHERE id = ?", u.id); return done('Unblocked');
      case 'plus': { const days = num(b.days, 1, 3660, 30), plan = NAMES[b.plan] ? b.plan : '', g = this.grant(u.id, days, plan); this.run("INSERT INTO payments(id, user, who, kind, amount, days, plan, status, made, done) VALUES(?, ?, ?, 'gift', 0, ?, ?, 'paid', ?, ?)", 'g' + rnd(9), u.id, `${u.name}, ${u.email}`, days, g.plan, now, now); this.tell(u.id, 'gift', { days, plan: g.plan, until: g.until }); return done(`Gave ${days} days of ${NAMES[g.plan]}`) }
      case 'student': { if (b.ok) { this.run("UPDATE users SET stud = ?, ask = '' WHERE id = ?", now + 365 * DAY, u.id); this.tell(u.id, 'studok', { until: now + 365 * DAY, price: this.set.stud }); return done('Approved the student price for a year') } let a = {}; try { a = JSON.parse(u.ask || '{}') } catch { } this.run('UPDATE users SET stud = 0, ask = ? WHERE id = ?', JSON.stringify({ ...a, state: 'no', why: line(b.why, 160) }), u.id); this.tell(u.id, 'studno', { why: line(b.why, 160) }); return done('Turned down the student price') }
      case 'unplus': this.run('UPDATE users SET until = 0 WHERE id = ?', u.id); return done('Ended Plus');
      case 'code': return done('Made a code for a new password', { code: await this.code(u, 'reset', 8, DAY) });
      case 'signout': this.run('DELETE FROM sessions WHERE user = ?', u.id); return done('Signed out everywhere');
      case 'note': this.run('UPDATE users SET note = ? WHERE id = ?', line(b.note, 500), u.id); return done('');
      case 'delete': this.log('Deleted an account'); await this.forget(u); return json({ gone: 1 });
    } no(400, 'bad');
  }
  payments(q, V) { const s = ['pending', 'code', 'paid', 'rejected', 'refunded', 'canceled', 'expired'].includes(q.get('s')) ? q.get('s') : '', page = num(q.get('p'), 0, 1e5, 0), w = s ? 'status = ?' : "status <> 'started' AND kind <> 'gift'", b = s ? [s] : []; return { total: this.one(`SELECT COUNT(*) n FROM payments WHERE ${w}`, ...b).n, page, size: 40, waiting: this.one("SELECT COUNT(*) n FROM payments WHERE status = 'pending'").n, codes: this.one("SELECT COUNT(*) n FROM payments WHERE status = 'code'").n, payments: this.all(`SELECT id, user, who, kind, plan, amount, days, status, src, ref, txn, made, done, ends, note FROM payments WHERE ${w} ORDER BY made DESC LIMIT 40 OFFSET ?`, ...b, page * 40).map(p => ({ ...p, who: V.who(p.who), src: V.no(p.src) })) } }
  decide(id, b) {
    const p = this.one('SELECT * FROM payments WHERE id = ?', id); if (!p) no(404, 'nothing'); const u = this.one('SELECT * FROM users WHERE id = ?', p.user), note = line(b.note, 200), sum = `${p.amount} EGP for ${NAMES[p.plan]}`; if (b.do === 'ask' && p.kind === 'fawry') return this.ask(p, 2e3).then(now => json({ ok: 1, now }));
    if (b.do === 'approve') { if (!['pending', 'rejected'].includes(p.status) || !u) no(409, 'done'); this.paid(p); this.log(`Approved ${sum}`, u) }
    else if (b.do === 'reject') { if (p.status !== 'pending') no(409, 'done'); this.run("UPDATE payments SET status = 'rejected', done = ?, note = ? WHERE id = ?", Date.now(), note, id); this.log(`Turned down ${sum}`, u); this.tell(p.user, 'rejected', { ...p, note }) }
    else if (b.do === 'refund') { if (p.status !== 'paid' || p.kind === 'gift') no(409, 'done'); this.run("UPDATE payments SET status = 'refunded', done = ?, note = ? WHERE id = ?", Date.now(), note, id); this.run('UPDATE users SET until = MAX(0, until - ?) WHERE id = ?', p.days * DAY, p.user); this.count('money', -p.amount); this.log(`Marked ${sum} as given back`, u); this.tell(p.user, 'refunded', p) } else no(400, 'bad'); return json({ ok: 1 });
  }
  settings() { const s = { ...this.set }; for (const k of ['swept', 'pepper', 'backTry', 'backAt', 'backBad']) delete s[k]; for (const k of SECRET) s[k] = s[k] ? '••••' + s[k].slice(-4) : ''; return { ...s, mode: /_live_/.test(this.set.pmSecret) ? 'live' : /_test_/.test(this.set.pmSecret) ? 'test' : '' } }
  /* the mistakes people make with keys: copying the short form with dots in it, mixing the two up, or taking one from testing and one from live */
  change(b, me) {
    const s = {}, flag = k => { if (k in b) s[k] = b[k] ? 1 : 0 }, text = (k, max) => { if (k in b) s[k] = line(b[k], max) }; ['must', 'open', 'plusOn', 'adsOn', 'vfOn', 'ipOn', 'pmOn', 'fwOn', 'fwPage', 'fwLive', 'studOn', 'duoOn', 'famOn', 'helpOn', 'aiOn'].forEach(flag); if (['an hour', 'a few hours', 'a day', '2 days'].includes(b.usual)) s.usual = b.usual; [['contact', 120], ['notice', 240], ['vfNo', 30], ['vfName', 60], ['ipNo', 80], ['pmPublic', 300], ['fwCode', 80]].forEach(x => text(...x));
    for (const k of ['price', 'stud', 'duo', 'fam']) if (k in b) s[k] = num(b[k], 1, 100000, BASE[k]); if ('seats' in b) s.seats = num(b.seats, 3, 10, 6); if ('days' in b) s.days = num(b.days, 1, 3660, 30); if ('every' in b) s.every = num(b.every, 1, 50, 4); if ('fwHours' in b) s.fwHours = num(b.fwHours, 1, 336, 48); if ('ipLink' in b) { s.ipLink = b.ipLink ? weburl(b.ipLink) : ''; if (b.ipLink && !/^https:\/\/([\w-]+\.)*(ipn\.eg|instapay\.eg)\//.test(s.ipLink)) no(400, 'iplink') }
    for (const k of ['pmPublic', 'pmSecret', 'pmHmac', 'fwCode', 'fwKey']) { const v = String(b[k] || '').trim(); if (!v || v.startsWith('••••')) continue; if (/…|\.\.|•|\*\*|\s/.test(v)) no(400, 'cut', { at: k }); if (k === 'pmPublic' && /_sk_/.test(v) || k === 'pmSecret' && /_pk_/.test(v)) no(400, 'swap', { at: k }) }
    for (const k of ['pmCard', 'pmWallet']) if (k in b) { s[k] = String(b[k] || '').replace(/\D/g, '').slice(0, 12) } for (const k of SECRET) if (b[k] && !String(b[k]).startsWith('••••')) s[k] = String(b[k]).trim().slice(0, 400); if (b.forgetFawry) Object.assign(s, { fwOn: 0, fwPage: 0, fwLive: 0, fwCode: '', fwKey: '' }); if (b.forgetPaymob) Object.assign(s, { pmOn: 0, pmPublic: '', pmSecret: '', pmHmac: '', pmCard: '', pmWallet: '' });
    const n = { ...this.set, ...s }; if (n.vfOn && !/\d{8,}/.test(n.vfNo.replace(/\D/g, ''))) no(400, 'vfno'); if (n.ipOn && !n.ipNo && !n.ipLink) no(400, 'ipno'); if (n.pmOn && !(n.pmPublic && n.pmSecret && n.pmHmac && (n.pmCard || n.pmWallet))) no(400, 'pmkeys'); if (n.fwOn && !(n.fwCode && n.fwKey)) no(400, 'fwkeys'); const mode = v => /_(test|live)_/.exec(v)?.[1]; if (('pmPublic' in s || 'pmSecret' in s) && mode(n.pmPublic) && mode(n.pmSecret) && mode(n.pmPublic) !== mode(n.pmSecret)) no(400, 'modes', { at: 'pmSecret' });
    const said = []; for (const k in s) if (JSON.stringify(s[k]) !== JSON.stringify(this.set[k])) { this.save(k, s[k]); said.push(k) } if (said.includes('notice')) this.save('noticeAt', Date.now()); if (said.length) this.log(`Changed settings: ${said.map(k => SECRET.includes(k) ? k + ' (hidden)' : `${k} ${String(this.set[k]).slice(0, 40)}`).join(', ')}`, me); return json(this.settings());
  }
  /* asks Paymob for a payment page that nobody opens, to see if the keys work */
  async trykeys(url, me) { const k = this.keys(); if (!k.public || !k.secret || !k.ways.length) no(400, 'pmkeys'); this.limit('try', 20, HOUR); try { await Paymob.start(k, { id: 'try' + rnd(12), amount: this.set.price * 100, what: 'Laffa test', name: me.name, email: me.email, phone: '+201000000000', hook: `${url.origin}/api/pay/hook`, back: `${url.origin}/api/pay/back` }); return json({ ok: 1 }) } catch (e) { return json({ ok: 0, said: e.message.slice(0, 300) }) } }
  advert(id, b) {
    const old = id && this.one('SELECT * FROM ads WHERE id = ?', id); if (id && !old) no(404, 'nothing'); const a = { title: 'title' in b ? line(b.title, 80) : old?.title || '', words: 'words' in b ? line(b.words, 160) : old?.words || '', link: 'link' in b ? (b.link ? weburl(b.link) || no(400, 'link') : '') : old?.link || '', spot: ['card', 'break', 'both'].includes(b.spot) ? b.spot : old?.spot || 'both', live: 'live' in b ? +!!b.live : old?.live ?? 1, ends: 'ends' in b ? num(b.ends, 0, 1e14, 0) : old?.ends || 0, weight: 'weight' in b ? num(b.weight, 1, 10, 1) : old?.weight || 1 }; if (!a.title) no(400, 'title'); let pic = null;
    if (b.pic) pic = this.image(b, 9e5);
    if (!old) { if (this.one('SELECT COUNT(*) n FROM ads').n >= 60) no(409, 'many'); id = rnd(8); this.run('INSERT INTO ads(id, title, words, link, spot, live, ends, weight, made) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)', id, a.title, a.words, a.link, a.spot, a.live, a.ends, a.weight, Date.now()); this.log(`Added the ad “${a.title}”`) } else { this.run('UPDATE ads SET title = ?, words = ?, link = ?, spot = ?, live = ?, ends = ?, weight = ? WHERE id = ?', a.title, a.words, a.link, a.spot, a.live, a.ends, a.weight, id); if (a.live !== old.live) this.log(`${a.live ? 'Turned on' : 'Turned off'} the ad “${a.title}”`) }
    if (pic) this.run('UPDATE ads SET pic = ?, mime = ?, w = ?, h = ?, v = v + 1 WHERE id = ?', pic.bin, pic.mime, pic.w, pic.h, id); else if (b.nopic) this.run("UPDATE ads SET pic = NULL, mime = '', w = 0, h = 0, v = v + 1 WHERE id = ?", id); return json({ id });
  }

  /* ---------- help: it answers by itself, and passes on what it can't solve ---------- */
  talk(id, user, state = 'auto') { let T = this.one('SELECT * FROM talks WHERE id = ?', id); if (!T) { const now = Date.now(); this.run('INSERT INTO talks(id, user, state, made, at) VALUES(?, ?, ?, ?, ?)', id, user, state, now, now); T = this.one('SELECT * FROM talks WHERE id = ?', id) } return T }
  putTalk(T) { this.run('UPDATE talks SET mail = ?, topic = ?, next = ?, lang = ?, state = ?, miss = ?, at = ?, seen = ? WHERE id = ?', T.mail, T.topic, T.next, T.lang, T.state, T.miss, T.at, T.seen, T.id) }
  line(T, who, text, acts = []) { T.at = Date.now(); this.run('INSERT INTO msgs(talk, who, at, text, acts) VALUES(?, ?, ?, ?, ?)', T.id, who, T.at, text, JSON.stringify(acts)) }
  /* the dot: for a listener, messages not read yet. For the owner, people who wait for an answer */
  unread(u) { return u.role === 'owner' ? this.one("SELECT COUNT(*) n FROM talks WHERE state = 'wait'").n : this.one("SELECT COUNT(*) n FROM msgs m JOIN talks t ON t.id = m.talk WHERE t.id = ? AND m.id > t.seen AND m.who <> 'me'", 'u' + u.id).n }
  /* something happened to someone's account or payment, so they are told */
  tell(id, k, d = {}) { const u = this.one('SELECT id, lang FROM users WHERE id = ?', id); if (!u) return; const T = this.talk('u' + id, id, 'done'), n = Help.note(k, d, T.lang || u.lang || 'en'); this.line(T, 'bot', n.text, n.acts); this.putTalk(T) }
  /* what the server knows that may explain a problem */
  known(u, b) {
    const s = this.set, now = Date.now(), base = { now, days: s.days, usual: s.usual, plans: this.plans(), contact: s.contact, shop: +!!+(b.shop || 0), sale: this.selling, ways: [s.fwOn && 'fawry', s.vfOn && 'vodafone', s.ipOn && 'instapay', s.pmOn && s.pmCard && 'card', s.pmOn && s.pmWallet && 'wallet'].filter(Boolean) }; if (!u) return { ...base, guest: 1, name: '', plus: 0, plan: 'solo', until: 0, pays: [], devices: [], lib: null, student: {} };
    const m = this.me(u), l = this.one('SELECT at, data FROM library WHERE user = ?', u.id); let lib = null; if (l) try { const d = JSON.parse(l.data); lib = { liked: d.liked?.length || 0, lists: d.lists?.length || 0, at: l.at } } catch { }
    return { ...base, guest: 0, name: u.name.split(' ')[0], plus: m.plus, plan: m.plan, until: m.until, host: m.host, owner: m.owner, group: m.group, student: m.student, lib, devices: [...new Set(this.devices(u).map(d => d.device))], pays: this.all("SELECT id, kind, plan, amount, status, ref, made, done, ends, note FROM payments WHERE user = ? AND kind <> 'gift' AND status IN ('pending', 'paid', 'rejected', 'started', 'code', 'expired') AND (status NOT IN ('started', 'expired') OR made > ?) ORDER BY made DESC LIMIT 6", u.id, now - 2 * DAY) };
  }
  brain() { const at = this.env.AI_MOCK; return !this.set.aiOn ? null : at ? { run: (m, i) => fetch(at, { method: 'POST', body: JSON.stringify({ m, i }) }).then(r => r.ok ? r.json() : null) } : this.env.AI ? { run: (m, i) => Promise.race([this.env.AI.run(m, i), new Promise((_, x) => setTimeout(x, 9000, new Error('too slow')))]) } : null }
  async chat(T, u, b) {
    let L = ['en', 'ar'].includes(b.lang) ? b.lang : T.lang || u?.lang || 'en'; const s = this.known(u, b), me = t => this.line(T, 'me', t), firm = ['care', 'human', 'thanks'];
    const give = a => { this.line(T, 'bot', a.text, a.menu ? Help.menu(s, L) : a.acts); if (a.topic && !['human', 'hi', 'thanks', 'care'].includes(a.topic) || a.topic && !T.topic) T.topic = a.topic; T.next = a.next || ''; T.miss = 0; T.state = a.pass ? 'wait' : T.state === 'wait' && !a.done ? 'wait' : a.done ? 'done' : 'auto' }, ans = k => give(Help.answer(k, s, L));
    if (b.do === 'ok') { me(Help.label('ok', L)); give(Help.closed(L)) } else if (b.do === 'human') { me(Help.label('human', L)); ans('human') } else if (b.checked && typeof b.checked === 'object') give(Help.checked(Object.fromEntries(['net', 'srv', 'yt', 'au', 'snd', 'off'].map(k => [k, +!!b.checked[k]])), L));
    else if (b.topic) { const q = Object.hasOwn(Help.TOPICS, b.topic) && Help.TOPICS[b.topic].q; if (!q) no(400, 'bad'); me(q[L === 'ar' ? 1 : 0]); ans(b.topic) }
    else {
      const { text, cut } = Help.clean(b.text); if (!text) no(400, 'empty'); const l = Help.lang(text), known = b.lang || T.lang || u?.lang; if (l && (l === 'ar' || !known || text.split(/\s+/).length > 2)) L = l; const r = Help.read(text), k = r.sure ? r.topic : ''; me(text); if (cut) this.line(T, 'bot', Help.hidden(L));
      if (k === 'care') ans('care'); else if (T.state === 'said') k === 'thanks' ? ans(k) : give(Help.taken(T.topic || 'human', s, L));
      else if (T.next && !firm.includes(k) && !(k && ['find', 'bug'].includes(T.next) && !['find', 'bug', 'hi'].includes(k))) {
        const m = T.next === 'pass' && mail(/[^\s@<>()]+@[^\s@<>()]+/.exec(text)?.[0]); if (T.next === 'pass' && !m) give({ topic: 'pass', next: 'pass', ...Help.wantmail(L) }); else { if (m) T.mail = m; give(Help.taken(T.next, s, L)) }
      } else if (T.state === 'wait' && (!k || ['human', 'bug', 'find', 'hi', T.topic].includes(k))) { const n = Help.kept(L), l = this.one("SELECT text FROM msgs WHERE talk = ? AND who = 'bot' ORDER BY id DESC LIMIT 1", T.id); if (l?.text !== n.text) this.line(T, 'bot', n.text) }
      else if (k) ans(k); else { const g = await Help.guess(this.brain(), text.replace(/[^\s@<>()]+@[^\s@<>()]+/g, '[email]').replace(/\+?\d[\d -]{6,}\d/g, '[number]')); if (g && (u || Help.TOPICS[g].guest)) ans(g); else if (T.miss) give({ ...Help.answer('human', s, L), text: Help.passed(s, L) }); else { const x = Help.unsure(Help.likely(text, r.near), s, L); this.line(T, 'bot', x.text, x.acts); T.miss = 1; if (T.state !== 'wait') T.state = 'auto' } }
    } T.lang = L; return this.out(T, s, L);
  }
  /* the conversation as the listener sees it. Seeing it takes the dot away */
  out(T, s, L) { const msgs = this.all('SELECT id, who by, at, text, acts FROM msgs WHERE talk = ? ORDER BY id DESC LIMIT 60', T.id).reverse().map(({ by, ...m }) => ({ ...m, by, acts: JSON.parse(m.acts) })); T.seen = Math.max(T.seen, msgs.at(-1)?.id || 0); this.putTalk(T); return json({ ...(!T.user && { talk: T.id }), state: T.state, lang: L, msgs, menu: Help.menu(s, L), usual: this.set.usual }) }
  helped(u, b) { const L = ['en', 'ar'].includes(b.lang) ? b.lang : '', T = this.one('SELECT * FROM talks WHERE id = ?', 'u' + u.id), s = this.known(u, b), l = L || T?.lang || u.lang || 'en'; return T ? this.out(T, s, l) : json({ state: '', lang: l, msgs: [], menu: Help.menu(s, l), usual: this.set.usual }) }
  async help(u, b) { if (!this.set.helpOn) no(403, 'closed'); this.limit('help' + u.id, 60, HOUR); return await this.chat(this.talk('u' + u.id, u.id), u, b) }
  /* for people who can't sign in. The conversation is known only by a long secret name that stays in their browser */
  async guest(b, ip) {
    if (!this.ready || !this.set.helpOn) no(403, 'closed'); this.limit('gs' + ip, 60, HOUR); const s = this.known(null, b); if (b.talk) { const T = /^g[a-z0-9]{24}$/.test(b.talk) && this.one("SELECT * FROM talks WHERE id = ? AND user = ''", b.talk); if (!T) no(404, 'nothing'); return b.look ? this.out(T, s, T.lang || 'en') : await this.chat(T, null, b) }
    if (b.look) return json({ state: '', lang: b.lang === 'ar' ? 'ar' : 'en', msgs: [], menu: Help.menu(s, b.lang), usual: this.set.usual }); this.limit('gn' + ip, 8, HOUR); return await this.chat(this.talk('g' + rnd(24), ''), null, b);
  }
  talks(q, V) {
    const f = q.get('f') || 'wait', w = f === 'all' ? '1 = 1' : f === 'said' ? "t.state = 'said'" : "t.state = 'wait'", page = num(q.get('p'), 0, 1e5, 0);
    return { waiting: this.one("SELECT COUNT(*) n FROM talks WHERE state = 'wait'").n, total: this.one(`SELECT COUNT(*) n FROM talks t WHERE ${w}`).n, page, size: 40, talks: this.all(`SELECT t.id, t.user, t.mail, t.topic, t.state, t.lang, t.at, u.name, u.email, (SELECT text FROM msgs m WHERE m.talk = t.id AND m.who = 'me' ORDER BY m.id DESC LIMIT 1) last FROM talks t LEFT JOIN users u ON u.id = t.user WHERE ${w} ORDER BY t.at ${f === 'wait' ? '' : 'DESC'} LIMIT 40 OFFSET ?`, page * 40).map(t => ({ ...t, name: V.name(t.name || ''), email: V.mail(t.email || ''), mail: V.mail(t.mail), last: V.text(t.last || '').slice(0, 160) })) };
  }
  async talked(id, b, V, me) {
    const T = this.one('SELECT * FROM talks WHERE id = ?', id); if (!T) no(404, 'nothing'); const u = T.user ? this.one('SELECT * FROM users WHERE id = ?', T.user) : T.mail ? this.one('SELECT * FROM users WHERE email = ?', T.mail) : null;
    if (b) { if (b.do === 'say') { const text = String(b.text ?? '').replace(/\r/g, '').trim().slice(0, 1500); if (!text) no(400, 'empty'); this.line(T, 'team', text); T.state = 'said'; T.next = '' } else if (b.do === 'done') T.state = 'done'; else if (b.do === 'wait') T.state = 'wait'; else if (b.do === 'delete') { this.run('DELETE FROM msgs WHERE talk = ?', id); this.run('DELETE FROM talks WHERE id = ?', id); this.log('Deleted a conversation', u); return { gone: 1 } } else no(400, 'bad'); this.putTalk(T) }
    const c = u && this.cover(u), p = u && this.person(u, V); return { state: T.state, talk: { id: T.id, topic: T.topic, lang: T.lang, made: T.made, at: T.at, mail: V.mail(T.mail), guest: +!T.user }, msgs: this.all('SELECT id, who by, at, text FROM msgs WHERE talk = ? ORDER BY id DESC LIMIT 200', id).reverse().map(m => ({ ...m, text: m.by === 'me' ? V.text(m.text) : m.text })), facts: u ? { id: u.id, name: p.user.name, email: p.user.email, joined: u.joined, blocked: u.blocked, plan: c.plus ? NAMES[c.plan] : '', until: c.until, payments: p.payments.slice(0, 5), devices: p.devices.slice(0, 5), library: p.library } : null };
  }
  /* a problem the app met by itself: counted, without a name, an address or an email in it */
  oops(b, ip) { this.limit('oops' + ip, 30, HOUR); const t = (s, n) => line(s, n).replace(/https?:\/\/\S+/g, 'an address').replace(/\S+@\S+/g, 'an email').replace(/\d{6,}/g, 'a number'), what = t(b.m, 200), place = t(b.at, 80), v = line(b.v, 12); if (!what) no(400, 'bad'); const sig = `${v}|${place}|${what}`; if (!this.one('SELECT 1 x FROM oops WHERE sig = ?', sig) && this.one('SELECT COUNT(*) n FROM oops').n >= 300) return json({ ok: 1 }); this.run('INSERT INTO oops(sig, what, place, v, n, last) VALUES(?, ?, ?, ?, 1, ?) ON CONFLICT(sig) DO UPDATE SET n = n + 1, last = excluded.last', sig, what, place, v, Date.now()); return json({ ok: 1 }) }

  /* ---------- backups: a copy every day, one at any time, and three ways back ---------- */
  async backups(req, [id, part], at, b, q, me, ip, key) {
    const V = this.vault(), list = async more => { let undo = null; try { undo = JSON.parse(await V.note('undo') || 'null') } catch { } return json({ list: await V.list(), last: this.set.backAt, bad: this.set.backBad, undo: undo && Date.now() - undo.at < 29 * DAY ? { at: undo.at, to: undo.to } : null, shown: me.shown, ...more }) }, sure = () => this.check({ email: me.email, key: b.key }, ip);
    if (at === 'GET backups') return list(); if (at === 'POST backups') { this.limit('back', 12, DAY); if (!await Backup.save(this, 'hand')) no(503, 'busy'); this.log('Made a backup', me); return list() }
    if (at === 'POST rewind') {
      await sure(); let mark, undo; const now = Date.now(), to = num(b.to, now - 30 * DAY, now, 0); try { if (b.undo) { mark = JSON.parse(await V.note('undo') || '{}').mark; if (!mark) no(404, 'nothing') } else mark = await this.ctx.storage.getBookmarkForTime(to); undo = await this.ctx.storage.onNextSessionRestoreBookmark(mark) } catch (e) { if (e instanceof Stop) throw e; console.log('Going back:', e.message); no(409, 'norewind') }
      await V.note('undo', JSON.stringify({ mark: undo, at: now, to: b.undo ? 0 : to })); setTimeout(() => this.ctx.abort('going back in time'), 400); return json({ ok: 1 });
    }
    if (id === 'up' && req.method === 'POST') { key(); this.limit('back', 12, DAY); return json({ id: await V.begin('file') }) } if (!/^b[a-z0-9]{9}$/.test(id || '')) no(404, 'nothing');
    if (req.method === 'GET') { key(); const d = await V.bit(id, num(part, 0, 1e5, 0)); if (!d) no(404, 'nothing'); if (part === '0') this.log('Downloaded a backup', me); return new Response(d, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' } }) }
    if (part === 'end') { if (!await V.end(id, b.count, num(b.bits, 1, 1e5, 1), num(b.at, 1, Date.now(), Date.now()))) no(400, 'part'); return list() }
    if (part === 'person') { const r = await Backup.person(this, id, line(b.user, 20), mail(b.email)); if (r.bad) no({ gone: 403, taken: 409, nothing: 404 }[r.bad] || 400, r.bad); const u = this.one('SELECT * FROM users WHERE id = ?', r.id); this.log(r.account ? 'Brought an account back from a backup' : 'Put a library back from a backup', u); return json(r) }
    if (part === 'restore') { await sure(); const bad = await Backup.restore(this, id, !!b.settings); if (bad) no(bad === 'busy' ? 503 : 400, bad); this.log('Put everything back from a backup', this.one("SELECT * FROM users WHERE role = 'owner'")); return list() } if (req.method === 'DELETE') { await V.drop(id); this.log('Deleted a backup', me); return list() } no(404, 'nothing');
  }

  /* ---------- licensed songs: what the owner uploads, and what each one was played ---------- */
  catalogue() {
    this.flush(); const m = day().slice(0, 7), d = new Date(m + '-01T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1); const last = d.toISOString().slice(0, 7), H = {}; for (const h of this.all('SELECT song, month, n FROM heard')) { const o = H[h.song] ??= { now: 0, last: 0, all: 0 }; o.all += h.n; if (h.month === m) o.now = h.n; if (h.month === last) o.last = h.n }
    return this.all('SELECT id, title, artist, album, aid, giver, signed, ends, share, dl, mp3, ex, live, done, sec, mime, size, v, pmime, made FROM songs ORDER BY made DESC').map(({ pmime, ...s }) => ({ ...s, pic: pmime ? `api/cover/${s.id}?v=${s.v}` : '', plays: H[s.id] || { now: 0, last: 0, all: 0 } }));
  }
  report() { this.flush(); const T = Object.fromEntries(this.all("SELECT SUBSTR(day, 1, 7) m, SUM(plays) n, SUM(money) e FROM days GROUP BY m").map(x => [x.m, x])); return this.all('SELECT h.month, h.n, s.title, s.artist, s.giver, s.share FROM heard h JOIN songs s ON s.id = h.song ORDER BY h.month DESC, h.n DESC').map(x => [x.month, x.title, x.artist, x.giver, x.share, x.n, T[x.month]?.n || 0, T[x.month]?.e || 0]) }
  image(b, max) {
    const m = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(b.pic); if (!m) no(400, 'pic'); const bin = Uint8Array.from(atob(m[2]), c => c.charCodeAt(0)), is = (...x) => x.every((v, i) => v === null || bin[i] === v);
    const mime = is(0x89, 0x50, 0x4e, 0x47) ? 'image/png' : is(0xff, 0xd8, 0xff) ? 'image/jpeg' : is(0x47, 0x49, 0x46, 0x38) ? 'image/gif' : is(0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50) ? 'image/webp' : ''; if (!mime) no(400, 'pic'); if (bin.length > max) no(413, 'big'); return { bin, mime, w: num(b.w, 1, 6000, 1), h: num(b.h, 1, 6000, 1) };
  }
  /* a new song, or a change to one. The sound comes after this, in parts of one megabyte */
  song(id, b) {
    const old = id && this.one('SELECT * FROM songs WHERE id = ?', id); if (id && !old) no(404, 'nothing'); const t = (k, n) => k in b ? line(b[k], n) : old?.[k] || '', f = (k, or) => k in b ? +!!b[k] : old?.[k] ?? or, d = k => k in b ? num(b[k], 0, 1e14, 0) : old?.[k] || 0;
    const a = { title: t('title', 120), artist: t('artist', 120), album: t('album', 120), aid: 'aid' in b ? (/^[\w-]{7}$/.test(b.aid) ? b.aid : '') : old?.aid || '', giver: t('giver', 160), signed: d('signed'), ends: d('ends'), share: 'share' in b ? num(b.share, 0, 100, 0) : old?.share || 0, dl: f('dl', 1), mp3: f('mp3', 0), ex: f('ex', 0), live: f('live', 1) };
    if (!a.title) no(400, 'title'); if (!a.artist) no(400, 'artist'); if (!a.giver) no(400, 'giver'); if (!a.dl) a.mp3 = 0; const pic = b.pic ? this.image(b, 9e5) : null; if (!old && this.one('SELECT COUNT(*) n FROM songs').n >= 2000) no(409, 'many');
    if (!old) { id = rnd(8); this.run('INSERT INTO songs(id, title, artist, made) VALUES(?, ?, ?, ?)', id, a.title, a.artist, Date.now()); this.log(`Added the song “${a.title}” by ${a.artist}, with permission from ${a.giver}`) }
    this.run(`UPDATE songs SET ${Object.keys(a).map(k => k + ' = ?').join(', ')}, v = v + 1 WHERE id = ?`, ...Object.values(a), id); if (pic) this.run('UPDATE songs SET pic = ?, pmime = ? WHERE id = ?', pic.bin, pic.mime, id);
    if ('size' in b) { const size = num(b.size, 0, 1e12, 0), mime = b.mime === 'audio/mp4' ? 'audio/mp4' : 'audio/mpeg'; if (size < 20000) no(400, 'sound'); if (size > SONG) no(413, 'big'); this.run('DELETE FROM parts WHERE song = ?', id); this.run('UPDATE songs SET size = ?, mime = ?, sec = ?, lufs = ?, done = 0 WHERE id = ?', size, mime, num(b.sec, 0, 36000, 0), Number.isFinite(b.lufs) ? Math.max(-60, Math.min(0, b.lufs)) : null, id) }
    if (old && a.live !== old.live) this.log(`${a.live ? 'Turned on' : 'Turned off'} the song “${a.title}”`); this.save('songsV', this.set.songsV + 1); return json({ id });
  }
  part(id, n, buf) {
    const s = this.one('SELECT size, done FROM songs WHERE id = ?', id); if (!s) no(404, 'nothing'); if (s.done) no(409, 'done'); const all = Math.ceil(s.size / PART), want = n === all - 1 ? s.size - n * PART : PART; if (n >= all || buf.byteLength !== want) no(400, 'part');
    if (!n) { const x = new Uint8Array(buf, 0, 12), is = (at, w) => [...w].every((c, i) => x[at + i] === c.charCodeAt(0)); if (!(is(0, 'ID3') || x[0] === 0xff && (x[1] & 0xe0) === 0xe0 || is(4, 'ftyp'))) no(400, 'sound') }
    this.run('INSERT INTO parts(song, n, data) VALUES(?, ?, ?) ON CONFLICT(song, n) DO UPDATE SET data = excluded.data', id, n, buf); const got = this.one('SELECT COUNT(*) n FROM parts WHERE song = ?', id).n; if (got === all) { this.run('UPDATE songs SET done = 1 WHERE id = ?', id); this.save('songsV', this.set.songsV + 1) } return json({ got, of: all, done: +(got === all) });
  }
}
