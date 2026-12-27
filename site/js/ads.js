/* The free plan's ads. They are the owner's own pictures, on Laffa's own pages, and never beside or before YouTube's player:
   YouTube's rules keep other ads away from it. A short break comes only before songs and stations that play in Laffa itself. */
const Ads = (() => {
  let turn = Math.floor(Math.random() * 97), songs = 0, stop = null; const on = () => Me.in && !Me.plus && Me.cfg.ads?.on !== 0, sell = () => !!Me.cfg.plus?.on && !Site.shop, pic = a => a.pic ? Site.base() + a.pic : '';
  function next(spot) { const l = Me.ads.filter(a => a.spot === 'both' || a.spot === spot).flatMap(a => Array(Math.max(1, a.weight || 1)).fill(a)); return l.length ? l[turn++ % l.length] : null }
  const link = (a, inner) => a.link ? h`<a class="ad-in" href="${a.link}" target="_blank" rel="noopener sponsored nofollow" data-adtap="${a.id}">${inner}</a>` : h`<div class="ad-in">${inner}</div>`;
  const body = a => h`${a.pic && h`<span class="ad-pic" style="aspect-ratio:${a.w}/${a.h}"><img src="${pic(a)}" alt="" loading="lazy" decoding="async"></span>`}<span class="ad-txt"><b dir="auto">${a.title}</b>${a.words && h`<span dir="auto">${a.words}</span>`}</span>`;
  /* one ad for a page. With no advertiser, the place says what Plus does */
  function card() {
    if (!on()) return ''; const a = next('card');
    if (a) return h`<aside class="ad" data-ad="${a.id}" aria-label="Ad"><span class="ad-tag">Ad</span>${link(a, body(a))}</aside>`;
    return sell() ? h`<aside class="ad own" data-ad="" aria-label="Laffa Plus"><a class="ad-in" href="#/plus"><span class="ad-disc" aria-hidden="true"></span><span class="ad-txt"><b>Laffa without ads</b><span>From ${Math.min(...(Me.cfg.plus.plans || PLANS0).map(p => p.price))} pounds a month. Students pay less, families share.</span></span></a></aside>` : '';
  }
  /* an ad counts once it is really on the screen */
  const eye = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting && e.intersectionRatio >= .5) { eye.unobserve(e.target); const id = e.target.dataset.ad; if (id) Me.adSeen(id) } }), { threshold: [.5] });
  new MutationObserver(m => m.forEach(x => x.addedNodes.forEach(n => { if (n.nodeType === 1) (n.matches('.ad[data-ad]') ? [n] : $$('.ad[data-ad]', n)).forEach(a => eye.observe(a)) }))).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('click', e => { const t = e.target.closest('[data-adtap]'); if (t) Me.adSeen(t.dataset.adtap, true) }, true);

  /* the break: after every few songs, seven seconds, then the next one starts by itself */
  const due = t => on() && t.k !== 'y' && !document.hidden && navigator.onLine !== false && songs >= (Me.cfg.ads?.every || 4) && !!Me.ads.some(a => a.spot !== 'card');
  const count = t => { if (t.k !== 'y') songs++ };
  function pause() {
    songs = 0; const a = next('break'); return new Promise(done => {
      const b = document.createElement('div'); let left = 7; b.id = 'brk'; b.className = 'brk'; b.setAttribute('role', 'dialog'); b.setAttribute('aria-modal', 'true'); b.setAttribute('aria-label', 'A short ad break'); b.tabIndex = -1;
      b.innerHTML = String(h`<div class="brk-in"><p class="brk-top"><span class="ad-tag">Ad</span><span class="brk-n" role="timer">Music in <b>${left}</b></span></p>${link(a, body(a))}${sell() ? h`<a class="lk" href="#/plus">Listen without ads</a>` : ''}</div>`); document.body.append(b); b.focus({ preventScroll: true }); Me.adSeen(a.id);
      const end = go => { clearInterval(k); b.remove(); stop = null; done(go) }, k = setInterval(() => { if (document.hidden) return; if (--left <= 0) end(true); else $('.brk-n b', b).textContent = left }, 1000); stop = () => end(false); $('a[href="#/plus"]', b)?.addEventListener('click', () => end(false));
    });
  }
  return { card, due, count, pause, cancel: () => stop?.(), on };
})();
