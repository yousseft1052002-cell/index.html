/* Songs saved with an older Laffa came from another service. Each one is looked up by name in the new list, once, and the new one takes its place.
   What can't be found is dropped, because it couldn't play any more. If the internet stops half way, nothing changes and it's tried again next time. */
const Move = (() => {
  const old = t => t?.k === 'd', near = (a, b) => a === b || a.length > 2 && b.length > 2 && (a.includes(b) || b.includes(a));
  const all = () => [S.liked, S.recent, S.q, ...S.lists.map(l => l.items)].flat().filter(old), holds = () => all().length > 0 || (S.artists || []).some(old);
  async function song(t) { const r = await Cat.find(`${t.artist} ${t.title}`), k = songKey(t.title), a = plain(t.artist); return r.songs.find(x => songKey(x.title) === k && near(plain(x.artist), a)) }
  async function singer(t) { const r = await Cat.find(t.name), n = plain(t.name); return r.artists.find(x => plain(x.name) === n || plain(x.ar || '') === n) }
  async function run() {
    if (!holds() || navigator.onLine === false) return; const songs = new Map(), people = new Map();
    try { for (const t of all()) if (!songs.has(t.id)) songs.set(t.id, await song(t)); for (const t of S.artists || []) if (old(t)) people.set(t.id, await singer(t)) } catch { return }
    const swap = (l, by) => { const o = []; for (const t of l || []) { const n = old(t) ? by.get(t.id) : t; if (n && !o.some(x => x.k === n.k && x.id === n.id)) o.push(n) } return o };
    S.liked = swap(S.liked, songs); S.recent = swap(S.recent, songs); for (const l of S.lists) l.items = swap(l.items, songs); S.artists = swap(S.artists, people); if ((S.q || []).some(old)) { S.q = []; S.qi = -1 } save(); drawMine(); document.dispatchEvent(new Event('me:library'));
  }
  return { run, holds };
})();
