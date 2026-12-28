/* Each country's top 10, counted once a day from what people there play on Laffa.
   A song counts the different people who played it in the last seven days. So that nobody is counted twice, each one leaves
   a scrambled mark that belongs to that person and that song only, and goes after a week. Three people are needed before a
   song shows, so a list never tells what one person listens to, and how many they were never leaves the server. */
const WEEK = 7, LEAST = 3, before = (day, n) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10) };
export const TABLES = `
      CREATE TABLE IF NOT EXISTS ears(cc TEXT, id TEXT, aid TEXT, h TEXT, day TEXT NOT NULL, PRIMARY KEY(cc, id, aid, h)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS charts(cc TEXT, day TEXT, list TEXT NOT NULL, PRIMARY KEY(cc, day)) WITHOUT ROWID;`;
export const hear = (db, p) => db.run('INSERT INTO ears(cc, id, aid, h, day) VALUES(?, ?, ?, ?, ?) ON CONFLICT(cc, id, aid, h) DO UPDATE SET day = excluded.day WHERE day <> excluded.day', p.cc, p.id, p.aid, p.h, p.day);
/* the first thing that happens on a new day: yesterday's plays go into the lists, before today's are added. The row without a country says it was done */
export function make(db, day) {
  if (db.all("SELECT 1 x FROM charts WHERE cc = '' AND day = ?", day).length) return false;
  const last = db.all("SELECT MAX(day) d FROM charts WHERE cc = ''")[0]?.d || '', was = {}; for (const c of db.all('SELECT cc, list FROM charts WHERE day = ?', last)) was[c.cc] = JSON.parse(c.list).map(x => x[0]);
  db.run('DELETE FROM ears WHERE day < ?', before(day, WEEK)); const by = {};
  for (const r of db.all('SELECT cc, id, aid, COUNT(*) n FROM ears GROUP BY cc, id, aid HAVING COUNT(*) >= ?', LEAST)) { const c = by[r.cc] ??= new Map(), o = c.get(r.id); if (!o || r.n > o.n) c.set(r.id, r) }
  for (const cc in by) { const at = i => { const n = (was[cc] || []).indexOf(i); return n < 0 ? 99 : n }, l = [...by[cc].values()].sort((a, b) => b.n - a.n || at(a.id) - at(b.id) || (a.id < b.id ? -1 : 1)).slice(0, 10); db.run('INSERT INTO charts(cc, day, list) VALUES(?, ?, ?) ON CONFLICT(cc, day) DO NOTHING', cc, day, JSON.stringify(l.map(x => [x.id, x.aid]))) }
  db.run("INSERT INTO charts(cc, day, list) VALUES('', ?, ?) ON CONFLICT(cc, day) DO NOTHING", day, JSON.stringify(last ? [[last]] : [])); db.run('DELETE FROM charts WHERE day < ? AND day <> ?', before(day, WEEK), last); return true;
}
const now = db => { const m = db.all("SELECT day, list FROM charts WHERE cc = '' ORDER BY day DESC LIMIT 1")[0]; return m ? [m.day, JSON.parse(m.list)[0]?.[0] || ''] : ['', ''] };
/* a country's list today, and the order it had the last time */
export function read(db, cc) { const [day, last] = now(db), of = d => { const r = db.all('SELECT list FROM charts WHERE cc = ? AND day = ?', cc, d)[0]; return r ? JSON.parse(r.list) : [] }; return { day, songs: of(day), was: of(last).map(x => x[0]) } }
export const lands = db => db.all("SELECT cc FROM charts WHERE day = ? AND cc <> '' ORDER BY cc", now(db)[0]).map(x => x.cc);
