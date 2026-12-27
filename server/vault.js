/* The second database: it only keeps copies. If the first one is ever damaged, or someone deletes too much, everything is here.
   A copy is a row of packed pieces. Copies of the last two weeks are all kept, older ones once a week, and nothing for longer than 30 days. */
import { DurableObject } from 'cloudflare:workers';
const DAY = 864e5, ABC = 'abcdefghijkmnpqrstuvwxyz23456789', rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => ABC[x & 31]).join('');

export class Vault extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql; this.sql.exec(`CREATE TABLE IF NOT EXISTS packs(id TEXT PRIMARY KEY, at INTEGER NOT NULL, why TEXT NOT NULL, count TEXT NOT NULL DEFAULT '{}', size INTEGER NOT NULL DEFAULT 0, bits INTEGER NOT NULL DEFAULT 0, done INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS bits(pack TEXT NOT NULL, n INTEGER NOT NULL, data BLOB NOT NULL); CREATE UNIQUE INDEX IF NOT EXISTS bits_at ON bits(pack, n);
      CREATE TABLE IF NOT EXISTS gone(id TEXT PRIMARY KEY, at INTEGER NOT NULL, own INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS notes(k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID`);
  }
  all(q, ...b) { return this.sql.exec(q, ...b).toArray() }
  begin(why) { const id = 'b' + rnd(9); this.sql.exec('INSERT INTO packs(id, at, why) VALUES(?, ?, ?)', id, Date.now(), why); return id }
  put(id, n, data) { if (!this.all('SELECT 1 x FROM packs WHERE id = ? AND done = 0', id).length) return false; this.sql.exec('INSERT INTO bits(pack, n, data) VALUES(?, ?, ?) ON CONFLICT(pack, n) DO UPDATE SET data = excluded.data', id, n, data); return true }
  end(id, count, bits, at) {
    const [g] = this.all('SELECT COUNT(*) n, COALESCE(SUM(LENGTH(data)), 0) size FROM bits WHERE pack = ?', id); if (!bits || g.n !== bits) return false; this.sql.exec('UPDATE packs SET count = ?, bits = ?, size = ?, done = 1, at = COALESCE(?, at) WHERE id = ?', JSON.stringify(count || {}), bits, g.size, at || null, id); this.tidy(); return true;
  }
  drop(id) { this.sql.exec('DELETE FROM bits WHERE pack = ?', id); this.sql.exec('DELETE FROM packs WHERE id = ?', id) }
  list() { return this.all('SELECT * FROM packs WHERE done = 1 ORDER BY at DESC').map(p => ({ ...p, count: JSON.parse(p.count) })) }
  bit(id, n) { return this.all('SELECT data FROM bits WHERE pack = ? AND n = ?', id, n)[0]?.data || null }
  /* every day for two weeks, then one a week, up to 30 days. Copies that were never finished go after a day */
  tidy(now = Date.now()) {
    const L = this.all('SELECT id, at, why, done FROM packs ORDER BY at DESC'), weeks = new Set(), days = new Map(); for (const p of L) {
      const age = (now - p.at) / DAY; if (!p.done) { if (age > 1) this.drop(p.id); continue } if (age > 30) { this.drop(p.id); continue } if (age <= 14) { const d = `${p.why}${Math.floor(p.at / DAY)}`, n = (days.get(d) || 0) + 1; days.set(d, n); if (n > 6) this.drop(p.id); continue } const w = Math.floor(p.at / DAY / 7); weeks.has(w) ? this.drop(p.id) : weeks.add(w);
    }
    this.sql.exec('DELETE FROM gone WHERE at < ?', now - 70 * DAY);
  }
  /* who was erased. This list outlives every copy, so a restored copy never brings them back. own = they did it themselves */
  erased(id, own) { this.sql.exec('INSERT INTO gone(id, at, own) VALUES(?, ?, ?) ON CONFLICT(id) DO UPDATE SET at = excluded.at, own = excluded.own', id, Date.now(), own ? 1 : 0) }
  back(id) { this.sql.exec('DELETE FROM gone WHERE id = ? AND own = 0', id) }
  gone() { return this.all('SELECT id, own FROM gone') }
  note(k, v) { if (v === undefined) return this.all('SELECT v FROM notes WHERE k = ?', k)[0]?.v || ''; this.sql.exec('INSERT INTO notes(k, v) VALUES(?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, String(v)); return String(v) }
}
