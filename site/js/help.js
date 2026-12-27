/* Help: it answers by itself, in English or Arabic, and passes what it can't solve to a person.
   The same conversation opens on the Help page, and in a window for people who can't sign in. */
const Help = (() => {
  const KG = 'laffa-help', mine = () => { try { return localStorage.getItem(KG) || '' } catch { return '' } }, keepG = t => { try { t ? localStorage.setItem(KG, t) : localStorage.removeItem(KG) } catch { } };
  let d = null, box = null, busy = 0, lang = '', test = null, line = Promise.resolve(); const queue = []; const shop = Site.shop ? 1 : 0;
  const W = { en: { you: 'You', bot: 'Laffa', auto: 'answers by itself', team: 'The team', ask: 'Write what happened', send: 'Send', start: 'What happened? Pick one, or write it in your own words.', wait: 'A person has your message. You can close this page: the answer comes here.', said: 'Write back here if it isn’t solved.', testing: 'Testing', net: 'Internet', srv: 'Laffa', yt: 'YouTube', au: 'Independent songs', snd: 'Sound', more: 'Something else?' }, ar: { you: 'إنت', bot: 'Laffa', auto: 'رد تلقائي', team: 'الفريق', ask: 'اكتب اللي حصل', send: 'ابعت', start: 'حصل إيه؟ اختار من دول، أو اكتبها بطريقتك.', wait: 'رسالتك عند حد من الفريق. تقدر تقفل الصفحة، والرد هييجي هنا.', said: 'لو لسه ماتحلتش، اكتب هنا.', testing: 'بنجرب', net: 'النت', srv: 'Laffa', yt: 'يوتيوب', au: 'الفنانين المستقلين', snd: 'الصوت', more: 'حاجة تانية؟' } };
  const L = () => W[lang || d?.lang || 'en'] || W.en, clock = t => new Date(t).toLocaleString('en-GB', { ...(new Date(t).toDateString() !== new Date().toDateString() && { day: 'numeric', month: 'short' }), hour: '2-digit', minute: '2-digit' });
  /* one question at a time. What's written while an answer is on its way waits its turn, so nothing gets lost */
  const ask = (b, m) => { if (m) queue.push(m); busy++; draw(!!m); return line = line.then(() => one(b, m)) };
  async function one(b, m) {
    const x = { ...b, shop, ...(lang && { lang }) }; try {
      if (Me.in) d = b ? await Me.call('POST', 'help', x) : await Me.call('GET', `help?shop=${shop}${lang ? '&lang=' + lang : ''}`); else { const t = mine(); try { d = await Site.call('POST', 'guest', { ...x, ...(t && { talk: t }), ...(!b && { look: 1 }) }) } catch (e) { if (e.code !== 'nothing') throw e; keepG(''); d = await Site.call('POST', 'guest', { ...x, ...(!b && { look: 1 }) }) } if (d.talk) keepG(d.talk) }
      if (x.lang === lang) lang = ''; if (Me.in) Me.read()
    } catch (e) { say(e.code === 'closed' ? 'Help is closed right now.' : e.code === 'empty' ? 'Write what happened first.' : Site.words(e)); if (b?.text) back = b.text } finally { busy--; if (m) queue.splice(queue.indexOf(m), 1); draw(true) }
  }
  let back = '';
  const btn = (a, i) => h`<button class="btn sm${a.do === 'human' ? ' person' : ''}" type="button" data-ha="${i}">${a.t}</button>`;
  const msg = (m, last) => { const w = L(), who = m.by === 'me' ? w.you : m.by === 'team' ? w.team : w.bot; return h`<li class="say ${m.by}"><p class="who"><b>${who}</b>${m.by === 'bot' && h` <span>${w.auto}</span>`} <time datetime="${new Date(m.at).toISOString()}">${clock(m.at)}</time></p><p class="words" dir="auto">${m.text}</p>${last && m.acts?.length > 0 && h`<div class="acts-in">${m.acts.map(btn)}</div>`}</li>` };
  /* the language buttons and the box to write in are made once, so an answer that arrives never takes a tap or a word away */
  function frame() {
    box.innerHTML = String(h`<div class="seg small" role="group" aria-label="Language"><button type="button" data-hl="en">English</button><button type="button" data-hl="ar" lang="ar">عربي</button></div><div class="flow"></div>
      <form class="help-in"><label class="vh" for="h-text"></label><textarea class="inp" id="h-text" rows="1" maxlength="1000" dir="auto"></textarea><button class="btn go" type="submit"></button></form>`);
    const f = $('.help-in', box), t = $('textarea', f), grow = () => { t.style.height = 'auto'; t.style.height = Math.min(150, t.scrollHeight + 3) + 'px' }; t.oninput = grow; t.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover:hover)').matches) { e.preventDefault(); f.requestSubmit() } };
    f.onsubmit = e => { e.preventDefault(); const v = t.value.trim(); if (!v) return t.focus(); t.value = ''; grow(); send({ text: v }, v) }; $$('[data-hl]', box).forEach(b => b.onclick = () => { lang = b.dataset.hl; if (d) d.lang = lang; load() });
    $('.flow', box).onclick = e => { const b = e.target.closest('[data-ha]'); if (!b) return; const k = b.dataset.ha; act(k[0] === 'm' ? d.menu[+k.slice(1)] : d.msgs.at(-1)?.acts?.[+k]) };
  }
  function draw(jump) {
    if (!box?.isConnected) return; if (!$('.flow', box)) frame(); const w = L(), ar = (lang || d?.lang) === 'ar', l = [...d?.msgs || [], ...queue], t = $('#h-text', box);
    box.dir = ar ? 'rtl' : 'ltr'; box.lang = ar ? 'ar' : 'en'; $$('[data-hl]', box).forEach(b => b.setAttribute('aria-pressed', yn((b.dataset.hl === 'ar') === ar))); $('.help-in label', box).textContent = t.placeholder = w.ask; $('.help-in .btn', box).textContent = w.send; if (back) { t.value = back; back = ''; t.oninput() }
    const x = String(h`${d ? h`<ol class="talk" aria-live="polite">${l.map((m, i) => msg(m, i === l.length - 1 && !busy && !test))}</ol>${!l.length || d.state === 'done' ? h`<p class="help-top">${l.length ? w.more : w.start}</p><div class="acts-in menu-in">${d.menu.map((a, i) => btn(a, 'm' + i))}</div>` : ''}${d.state === 'wait' && !busy ? h`<p class="state">${w.wait}</p>` : d.state === 'said' ? h`<p class="state">${w.said}</p>` : ''}` : h`<div class="talk ghost" aria-hidden="true"><span class="txt"><b>.</b><small>.</small></span></div>`}
      ${test && h`<ul class="tests" aria-live="polite">${test.map(([k, v]) => h`<li data-v="${v}"><i aria-hidden="true">${v === 1 ? I('check') : v === 0 ? I('close') : ''}</i>${w[k]}</li>`)}</ul>`}${busy > 0 && h`<p class="dots" aria-label="${w.testing}"><i></i><i></i><i></i></p>`}`), o = $('.flow', box); if (o.said !== x) { o.innerHTML = x; o.said = x }
    if (jump) { const x = $('.talk > li:last-child', box); x?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }) }
  }
  /* what you wrote shows at once, and the answer under it */
  function send(b, text) { return ask(b, { id: 0, by: 'me', at: Date.now(), text }).then(() => $('.help-in textarea', box)?.focus({ preventScroll: true })) }
  async function act(a) {
    if (!a || busy) return; switch (a.do) {
      case 'go': undlg(); return Me.in ? goTo(a.to) : null; case 'topic': return send({ topic: a.k }, a.t); case 'human': case 'ok': return send({ do: a.do }, a.t); case 'check': return check(); case 'lost': undlg(); return Gate.open('lost');
      case 'zero': S.whole = false; save(); if (Play.st.tube) Play.toggle(); return say('Famous songs are off, so nothing plays from YouTube. Turn them on again in Settings.'); case 'tube': S.whole = true; save(); return say('Famous songs are on.');
      case 'lite': S.lite = true; save(); return say('Save data is on.'); case 'sync': try { await Me.sync(true); return say('Your library is on this device.') } catch (e) { return say(Site.words(e)) }
      case 'outall': try { await Me.call('POST', 'signoutall'); return say('Signed out everywhere else. Now change your password on your account page.') } catch (e) { return say(Site.words(e)) }
    }
  }
  /* tries each thing a song needs, on this device */
  const soon = (p, ms) => Promise.race([Promise.resolve(p).then(() => 1, () => 0), new Promise(r => setTimeout(r, ms, 0))]);
  function beep() { const n = 2400, b = new Uint8Array(44 + n), v = new DataView(b.buffer), put = (o, s) => [...s].forEach((c, i) => b[o + i] = c.charCodeAt(0)); put(0, 'RIFF'); v.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); put(36, 'data'); v.setUint32(40, n, true); for (let i = 0; i < n; i++) b[44 + i] = 128 + Math.round(34 * Math.sin(i * .345) * Math.sin(Math.PI * i / n)); const a = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))); a.volume = Math.max(.25, S.vol ?? 1); return a.play() }
  async function check() {
    test = ['net', 'srv', 'yt', 'au', 'snd'].map(k => [k, 2]); draw(); $('.tests', box)?.scrollIntoView({ block: 'nearest' }); const set = (k, v) => { test?.forEach(x => { if (x[0] === k) x[1] = v }); draw() }, r = { off: S.whole ? 0 : 1 };
    const one = async (k, p, ms = 8000) => { r[k] = await soon(p(), ms); set(k, r[k]) }; await one('net', async () => { if (navigator.onLine === false) throw 0; const x = await fetch((Site.base() || '') + 'manifest.webmanifest', { cache: 'no-store' }); if (!x.ok) throw 0 }); if (!r.net && navigator.onLine !== false) r.net = await soon(fetch('https://de1.api.radio-browser.info/json/stats'), 6000);
    if (r.net) await Promise.all([one('srv', () => Site.call('GET', 'config')), one('yt', () => Tube.load(), 10000), one('au', async () => { const l = await Api.trending(); if (!l.length) throw 0 }), one('snd', beep, 4000)]); await wait(500); test = null; return ask({ checked: r });
  }
  const load = () => ask(null);
  function mount(el) { box = el; d = null; test = null; draw(); load(); return () => { box = null } }
  /* the server sent news while the page is open */
  document.addEventListener('me', () => { if (box?.isConnected && Me.in && Me.help > 0 && !busy && !test) load() });
  return { mount, open: () => dlg('Help', h`<div class="help" id="helpbox"></div>`, () => mount($('#helpbox'))) };
})();
View.help = () => ({ title: 'Help', stay: true, html: h`<div class="bandhead"><button class="back" data-act="back">${I('back')}Back</button><h1>Help</h1><p class="note">You get an answer at once, in English or Arabic. What it can’t solve goes to a person.</p></div><div class="paper"><div class="help" id="helpbox"></div></div>`, mount: () => { const stop = Help.mount($('#helpbox')), k = setInterval(() => !document.hidden && Me.refresh().catch(() => { }), 45000); return () => { stop(); clearInterval(k) } } });
