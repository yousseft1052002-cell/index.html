/* Copies of everything that matters, kept in the second database, and how they come back.
   Sign-ins and one-time codes are never copied. The sound of licensed songs is not copied either: it's big, and the owner has the files. */
const COPY = { users: ['id'], seats: ['user'], payments: ['id'], ads: ['id'], songs: ['id'], heard: ['song', 'month'], days: ['day'], log: ['id'], settings: ['k'], talks: ['id'], msgs: ['id'], library: ['user'] }, ALONE = ['settings'];
const NOT = ['swept', 'backAt', 'backTry', 'backBad'], PIECE = 9e5;
const through = async (s, data) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(s)).arrayBuffer()), pack = s => through(new CompressionStream('gzip'), new TextEncoder().encode(s)), open = async b => new TextDecoder().decode(await through(new DecompressionStream('gzip'), b));
const b64 = b => { let s = ''; b = new Uint8Array(b); for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s) }, out = v => v instanceof ArrayBuffer || ArrayBuffer.isView(v) ? { b: b64(v) } : v, back = v => v && typeof v === 'object' && typeof v.b === 'string' ? Uint8Array.from(atob(v.b), c => c.charCodeAt(0)) : v;

export async function save(S, why) {
  if (S.saving) return ''; S.saving = true; const V = S.vault(); let id = ''; try {
    id = await V.begin(why); const count = {}; let n = 0, wait = [];
    const put = async () => { for (const s of wait) if (!await V.put(id, n++, await pack(s))) throw new Error('vault'); wait = [] };
    for (const [t, keys] of Object.entries(COPY)) {
      let last = null, rows = [], len = 0, cols = null; count[t] = 0; const cut = () => { if (rows.length) wait.push(JSON.stringify({ t, c: cols, r: rows })); rows = []; len = 0 };
      for (; ;) {
        const L = last ? S.all(`SELECT * FROM ${t} WHERE (${keys}) > (${keys.map(() => '?')}) ORDER BY ${keys} LIMIT 200`, ...last) : S.all(`SELECT * FROM ${t} ORDER BY ${keys} LIMIT 200`);
        for (const r of L) { cols ??= Object.keys(r); const v = cols.map(k => out(r[k])), size = JSON.stringify(v).length; if (len + size > PIECE) cut(); rows.push(v); len += size; count[t]++ } if (L.length < 200) break; last = keys.map(k => L.at(-1)[k]);
        /* the small tables are read in one go, so they fit each other. The libraries are big and are stored as they come */
        if (t === 'library' || t === 'msgs') { cut(); await put() }
      } cut();
    } await put(); if (!await V.end(id, count, n)) throw new Error('vault'); S.save('backAt', Date.now()); if (S.set.backBad) S.save('backBad', ''); return id;
  } catch (e) { console.error('Backup', e?.message || e); S.save('backBad', String(e?.message || e).slice(0, 80)); if (id) await V.drop(id).catch(() => { }); return '' } finally { S.saving = false }
}

/* every piece is read and checked before anything is touched */
async function read(S, id) {
  const V = S.vault(), p = (await V.list()).find(p => p.id === id); if (!p) return null; const L = [], known = Object.fromEntries(Object.keys(COPY).map(t => [t, S.all(`SELECT name FROM pragma_table_info('${t}')`).map(c => c.name)]));
  for (let n = 0; n < p.bits; n++) { const b = await V.bit(id, n), d = b && JSON.parse(await open(b)); if (!d || !Object.hasOwn(COPY, d.t) || !Array.isArray(d.c) || !Array.isArray(d.r) || !d.c.every(c => /^[a-z]+$/.test(c)) || !COPY[d.t].every(k => d.c.includes(k)) || !d.r.every(r => Array.isArray(r) && r.length === d.c.length)) return null; const use = d.c.map((c, i) => known[d.t].includes(c) ? i : -1).filter(i => i >= 0); L.push({ t: d.t, c: use.map(i => d.c[i]), r: d.r.map(r => use.map(i => back(r[i]))) }) }
  return { p, L };
}
const put = (S, x) => { const q = `INSERT INTO ${x.t}(${x.c}) VALUES(${x.c.map(() => '?')}) ON CONFLICT DO NOTHING`; for (const r of x.r) S.run(q, ...r) };

/* everything goes back to how it was in the copy. A copy of now is made first, so this can be undone. The owner's own sign-in stays as it is */
export async function restore(S, id, withSettings) {
  let d; try { d = await read(S, id) } catch { d = null } if (!d || !d.L.some(x => x.t === 'users')) return 'strange'; if (!await save(S, 'before')) return 'busy'; const G = await S.vault().gone();
  S.ctx.storage.transactionSync(() => {
    const me = S.one("SELECT * FROM users WHERE role = 'owner'"); for (const t in COPY) if (!ALONE.includes(t)) S.run(`DELETE FROM ${t}`); if (withSettings) S.run(`DELETE FROM settings WHERE k NOT IN (${NOT.map(k => `'${k}'`)}, 'pepper')`);
    if (me) { const k = Object.keys(me); S.run(`INSERT INTO users(${k}) VALUES(${k.map(() => '?')})`, ...k.map(x => me[x])) }
    for (const x of d.L) { if (x.t === 'settings') { if (withSettings) put(S, { ...x, r: x.r.filter(r => !NOT.includes(r[x.c.indexOf('k')])) }); continue } if (x.t === 'users') { const i = x.c.indexOf('role'), at = x.c.indexOf('id'); x.r = x.r.filter(r => r[i] !== 'owner' || !me || r[at] === me.id) } put(S, x) }
    S.run('UPDATE songs SET done = 0 WHERE (SELECT COUNT(*) FROM parts p WHERE p.song = songs.id) * 1048576 < size'); S.run('DELETE FROM parts WHERE song NOT IN (SELECT id FROM songs)'); S.run('DELETE FROM sessions WHERE user NOT IN (SELECT id FROM users)'); S.run('DELETE FROM codes WHERE user NOT IN (SELECT id FROM users)');
    for (const g of G) S.wipe(g.id);
  }); S.reload(); return '';
}

/* one person: finds them in a copy, and puts back their library, or the whole account if it was deleted by mistake */
export async function person(S, id, uid, email) {
  let d; try { d = await read(S, id) } catch { d = null } if (!d) return { bad: 'strange' }; if (email) for (const x of d.L) if (x.t === 'users') uid = x.r.find(r => r[x.c.indexOf('email')] === email)?.[x.c.indexOf('id')] || uid; const pick = t => d.L.filter(x => x.t === t).flatMap(x => x.r.filter(r => r[x.c.indexOf(t === 'users' ? 'id' : 'user')] === uid).map(r => Object.fromEntries(x.c.map((c, i) => [c, r[i]])))), [u] = pick('users'), [l] = pick('library'); if (!u || u.role === 'owner') return { bad: 'nothing' };
  const V = S.vault(); if ((await V.gone()).some(g => g.id === uid && g.own)) return { bad: 'gone' }; const here = S.one('SELECT id FROM users WHERE id = ?', uid); if (!here) { if (S.one('SELECT 1 x FROM users WHERE email = ?', u.email)) return { bad: 'taken' }; await V.back(uid); delete u.invite; const k = Object.keys(u); S.run(`INSERT INTO users(${k}) VALUES(${k.map(() => '?')})`, ...k.map(x => u[x])); for (const p of d.L.filter(x => x.t === 'payments')) for (const r of p.r) if (r[p.c.indexOf('user')] === uid) S.run('UPDATE payments SET who = ?, src = ?, ref = ?, note = ? WHERE id = ?', ...['who', 'src', 'ref', 'note', 'id'].map(c => r[p.c.indexOf(c)])) }
  let data = {}; if (l) { try { data = JSON.parse(l.data) } catch { } const v = S.one('SELECT v FROM library WHERE user = ?', uid)?.v || 0; S.run('INSERT INTO library(user, v, at, data) VALUES(?, ?, ?, ?) ON CONFLICT(user) DO UPDATE SET v = excluded.v, at = excluded.at, data = excluded.data', uid, v + 1, Date.now(), l.data) }
  return { id: uid, account: +!here, liked: data.liked?.length || 0, lists: data.lists?.length || 0, at: d.p.at };
}
