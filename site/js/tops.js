/* The Top 10 of every country, as albums.
   The cover is the record itself: ten grooves, the first song on the outside as on a real one, each as long as its song is
   played, and the country in the middle. The songs are the ones people in that country play on Laffa, counted once a day.
   Places nobody has filled yet are held by the most played songs of the country's own singers. */
const Tops = (() => {
  const keep = {}; async function once(k, min, make) { const c = keep[k]; if (c && Date.now() - c.t < min * 6e4) return c.v; const v = make(); keep[k] = { t: Date.now(), v }; try { return await v } catch (e) { delete keep[k]; throw e } }
  const ask = cc => once('top' + cc, 10, () => Me.call('GET', 'top' + (cc ? '?cc=' + cc : ''))).catch(() => ({ day: '', lands: [], songs: [], was: [] }));

  /* the country, turned into a small shape that fits a record's label */
  const fit = {}; const land = c => fit[c.c] ??= (() => { if (!c.s) return h`<circle class="land" cx="50" cy="50" r="7"/>`; const n = c.s.match(/[ML]?-?[\d.]+ -?[\d.]+/g).map(p => p.replace(/[ML]/, '').split(' ').map(Number)), X = n.map(p => p[0]), Y = n.map(p => p[1]), x = (Math.min(...X) + Math.max(...X)) / 2, y = (Math.min(...Y) + Math.max(...Y)) / 2, z = 18.5 / Math.max(...n.map(p => Math.hypot(p[0] - x, p[1] - y))); return h`<path class="land" transform="translate(50 50) scale(${z.toFixed(3)}) translate(${(-x).toFixed(1)} ${(-y).toFixed(1)})" d="${c.s}"/>` })();
  /* l: how much each song is played, 0 to 1 */
  const cover = (c, l) => h`<svg class="ten" viewBox="0 0 100 100" style="--c:${LAND[c.k]}" aria-hidden="true"><rect width="100" height="100"/>${Array.from({ length: 10 }, (_, i) => { const r = (45.5 - i * 2.42).toFixed(2); return h`<circle class="t" cx="50" cy="50" r="${r}"/><circle class="g" cx="50" cy="50" r="${r}" pathLength="100" stroke-dasharray="${Math.max(7, Math.min(96, (l[i] || .1) * 96)).toFixed(1)} 100"/>` })}${land(c)}</svg>`;
  const steps = Array.from({ length: 10 }, (_, i) => 1 - i * .085), long = p => p.map(x => 10 ** ((x - p[0]) / 10));

  /* every country with an album: yours, its neighbours, then the rest, the most played first */
  const all = async () => { const [t, d] = await Promise.all([once('covers', 600, () => Cat.raw('tops')), ask('')]), own = new Set(d.lands), mine = C.by[C.home], L = t.split('\n').filter(Boolean).map(l => { const [cc, p, who] = l.split('\t'); return { c: C.by[cc], p: p.split(',').map(Number), who } }).filter(x => x.c); for (const cc of own) if (C.by[cc] && !L.some(x => x.c.c === cc)) L.push({ c: C.by[cc], p: [0], who: '' });
    return L.map(x => ({ ...x, own: own.has(x.c.c), w: x.p.reduce((a, b) => a + 10 ** (b / 10), 0) })).sort((a, b) => (b.c === mine) - (a.c === mine) || REGIONS().indexOf(a.c.r) - REGIONS().indexOf(b.c.r) || b.w - a.w) };
  const REGIONS = () => { const r = ['Arab world', 'Africa', 'Asia', 'Europe', 'North America', 'Central America & Caribbean', 'South America', 'Oceania'], m = C.by[C.home].r; return r.sort((a, b) => (b === m) - (a === m)) };
  const sleeveOf = x => h`<div class="sleeve" data-n="${plain(x.c.name)}" data-reg="${x.c.r}" style="--c:${LAND[x.c.k]}"><a href="#/top/${x.c.c}" aria-label="${x.c.name} Top 10"><span class="cov">${cover(x.c, x.own ? steps : long(x.p))}</span><b>${x.c.name}</b><small dir="auto">${x.own ? 'Played there this week' : x.who}</small></a>${playDot('#/top/' + x.c.c, `${x.c.name} Top 10`)}</div>`;

  /* one album: { songs, moves, own, day }. A song people sent that isn't in Laffa's list is left out */
  const key = t => t.k + ':' + t.id;
  async function own(L) { const a = L.filter(x => x[0][0] === 'a').map(x => x[0].slice(2)), A = a.length ? await Api.byIds(a).catch(() => []) : [], lic = Api.licensed(); return (await Promise.all(L.map(async ([id, aid]) => { const i = id.slice(2); try { if (id[0] === 'y') return (await Api.singer(aid)).songs.find(s => s.id === i || s.alt === i) } catch { return } return id[0] === 'l' ? lic.find(t => t.id === i) : A.find(t => t.id === i) }))).map((t, n) => t && { t, id: L[n][0] }).filter(Boolean) }
  const album = cc => once('al' + cc, 10, async () => {
    const [base, d] = await Promise.all([LANDS.has(cc) ? Api.land(cc).then(x => x.songs) : [], ask(cc)]), mine = d.songs.length ? await own(d.songs) : [], name = t => songKey(t.title) + (t.aid || t.artist), seen = new Set(), songs = [], ids = [];
    for (const { t, id } of [...mine, ...base.map(t => ({ t, id: key(t) }))]) { if (songs.length > 9) break; if (seen.has(name(t))) continue; seen.add(name(t)); songs.push(t); ids.push(id) }
    const was = [...new Set([...d.was, ...base.map(key)])].slice(0, 10), n = ids.filter(i => mine.some(m => m.id === i)).length; if (!songs.length) throw new Error('none');
    return { songs, own: n, day: d.day, moves: n ? ids.map(i => { const at = was.indexOf(i); return at < 0 ? 'new' : at - ids.indexOf(i) }) : null, long: n || !songs.every(t => t.p) ? steps : long(songs.map(t => t.p)) }
  });
  return { all, album, cover, sleeveOf, REGIONS, LANDS: () => LANDS };
})();
const moved = m => m === 'new' ? h`<i class="mv nw" aria-label="New">new</i>` : m > 0 ? h`<i class="mv up" aria-label="Up ${m}">${m}</i>` : m < 0 ? h`<i class="mv dn" aria-label="Down ${-m}">${-m}</i>` : h`<i class="mv" aria-label="Same place"></i>`;
const TOPNOTE = 'Counted again every day from what people play on Laffa. Until a country has enough listeners, its own singers’ most played songs hold the places.';

/* the shelf on Home, with a way to jump to each part of the world */
function topShelf() {
  let stop = () => { }; const box = () => $('#tops .body');
  fill('tops', Tops.all, l => h`<div class="chips one" role="group" aria-label="Parts of the world">${Tops.REGIONS().filter(r => l.some(x => x.c.r === r)).map((r, i) => h`<button class="chip" data-reg="${r}" aria-current="${yn(!i)}">${r}</button>`)}</div><div class="strip">${l.map(Tops.sleeveOf)}</div>`).then(() => {
    const s = $('.strip', box()), chips = $$('.chip', box()); if (!s || !chips.length) return; const pad = () => parseFloat(getComputedStyle(s).paddingLeft) || 0, slow = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', to = x => s.scrollTo({ left: x, behavior: slow }); let hold = 0;
    const mark = r => chips.forEach(c => { const on = c.dataset.reg === r; if (on && c.getAttribute('aria-current') !== 'true') { const b = c.parentNode; b.scrollTo({ left: c.offsetLeft - b.offsetLeft - 60, behavior: slow }) } c.setAttribute('aria-current', yn(on)) }), first = () => $$('.sleeve', s).find(x => x.offsetLeft + 40 > s.scrollLeft + s.offsetLeft + pad());
    chips.forEach(c => c.onclick = () => { const x = $(`.sleeve[data-reg="${c.dataset.reg}"]`, s); hold = Date.now() + 900; mark(c.dataset.reg); to(c === chips[0] ? 0 : x.offsetLeft - s.offsetLeft - pad()) }); let q = 0; const look = () => { cancelAnimationFrame(q); q = requestAnimationFrame(() => { if (Date.now() < hold) return; const x = first(); if (x) mark(x.dataset.reg) }) }; s.addEventListener('scroll', look, { passive: true }); $$('#tops [data-by]').forEach(b => { b.hidden = false; b.onclick = () => to(s.scrollLeft + b.dataset.by * (s.clientWidth - 120)) }); stop = () => cancelAnimationFrame(q);
  }); return () => stop();
}

View.tops = () => ({
  title: 'Top 10 of every country', html: h`<div class="bandhead"><button class="back" data-act="back">${I('back')}Back</button><h1>Top 10 of every country</h1><p class="note">${TOPNOTE}</p><p class="note">Each cover has ten grooves, one for each song. The longer the groove, the more the song is played.</p><label class="field" style="margin-top:17px">${I('search')}<input id="findtop" type="search" placeholder="Find a country" autocomplete="off" aria-label="Find a country"></label></div><div class="paper" id="allt"><div class="body">${ghosts(8, true)}</div></div>`,
  mount() {
    fill('allt', Tops.all, l => h`${Tops.REGIONS().map(r => { const m = l.filter(x => x.c.r === r).sort((a, b) => a.c.name.localeCompare(b.c.name)); return m.length > 0 && h`<div class="region"><h2>${r}</h2><div class="wall">${m.map(Tops.sleeveOf)}</div></div>` })}<p class="note" id="notop" hidden>No album for that country yet. It gets one when enough people there play music on Laffa.</p>`).then(() => find());
    const i = $('#findtop'), find = () => { const q = plain(i.value.trim()); $$('#allt .region').forEach(r => { let n = 0; $$('.sleeve', r).forEach(x => { x.hidden = !!q && !x.dataset.n.split(' ').some((w, k, a) => a.slice(k).join(' ').startsWith(q)); n += !x.hidden }); r.hidden = !n }); const no = $('#notop'); if (no) no.hidden = $$('#allt .region').some(r => !r.hidden) }; i.oninput = find;
  }
});

View.top = cc => {
  const c = C.by[cc]; if (!c) return View.home(); const name = `${c.name} Top 10`;
  return { ...loading(name), title: name, mount(live) {
    let songs = []; const lit10 = () => $$('.hero .g').forEach((g, i) => g.classList.toggle('on', !!songs[i] && Play.isOn(songs[i]))); document.addEventListener('play:item', lit10);
    (async () => { try {
      const a = await Tops.album(cc); if (!live()) return; songs = a.songs; const r = reg(songs), by = {}; for (const t of songs) by[t.aid || t.artist] = (by[t.aid || t.artist] || 0) + 1; const most = Math.max(...Object.values(by)), day = a.day && new Date(a.day + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }), from = `the most played songs by singers from ${c.name}, at most ${['', 'one', 'two', 'three', 'four', 'five'][most] || most} from each`;
      const sub = a.own ? h`What people in ${c.name} played most on Laffa this week, counted on ${day}.${a.own < 10 && ` The rest are ${from}.`}` : h`${from[0].toUpperCase() + from.slice(1)}. Once enough people in ${c.name} play music on Laffa, their own list takes over, new every day.`;
      $('#main').innerHTML = String(h`${heroOf({ title: name, face: Tops.cover(c, a.long), sub }, '', h`${playAll(r)}<button class="btn" data-act="copylist" data-l="${r}" data-t="${name}">${I('plus')}Save a copy</button>`)}<div class="paper">${sec('t10', 'The ten songs', { note: !S.whole && wholeNote(), body: rows(songs, { rank: true, moves: a.moves }) })}${LANDS.has(cc) && h`<p style="margin-top:22px"><a class="btn sm" href="#/hits/${cc}">More songs from ${c.name}</a></p>`}${sec('near', c.r === 'Arab world' ? 'More from the Arab world' : `More from ${c.r}`, { link: '#/tops', more: 'All countries' })}</div>`); lit(); lit10();
      fill('near', () => Tops.all().then(l => l.filter(x => x.c.r === c.r && x.c !== c)), l => h`<div class="strip">${l.slice(0, 14).map(Tops.sleeveOf)}</div>`, { quiet: true });
    } catch (e) { live() && failed(e, route) } })(); return () => document.removeEventListener('play:item', lit10);
  } };
};
