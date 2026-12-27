/* The record deck. In "world" mode the record is the Earth seen from above the
   North Pole: turning it changes longitude, moving the arm changes latitude.
   In "song" mode the record is the cover art and the arm shows progress. */
const Deck = (() => {
  const RAD = Math.PI / 180, CMAX = 146;          // rim sits at 56 degrees south

  const frac = lat => Math.min(1, (90 - lat) / CMAX);
  const norm = a => ((a % 360) + 540) % 360 - 180;
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

  /* ---- which country is nearest to any point on the record ---- */
  let grid = null; const G = 360;
  function nearest(x, y) {                         // x,y in -1..1 on the unrotated record
    if (!grid) grid = buildGrid();
    const i = Math.max(0, Math.min(G - 1, Math.round((x + 1) / 2 * G))), j = Math.max(0, Math.min(G - 1, Math.round((y + 1) / 2 * G)));
    return C.list[grid[j * G + i]] || null;
  }
  function buildGrid() {
    const cv = document.createElement('canvas'); cv.width = cv.height = G;
    const g = cv.getContext('2d', { willReadFrequently: true }), out = new Int16Array(G * G).fill(-1), dist = new Float32Array(G * G).fill(1e9);
    const k = G / 2000, seeds = [];
    C.list.forEach((c, n) => {
      if (!c.n) return;
      if (c.d) {
        g.setTransform(k, 0, 0, k, G / 2, G / 2); g.fillStyle = '#f00'; const p = new Path2D(c.d); g.fill(p);
        const b = g.getImageData(0, 0, G, G).data;
        for (let q = 0; q < G * G; q++) if (b[q * 4 + 3] > 110) { out[q] = n; dist[q] = 0; seeds.push(q); }
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, G, G);
      }
    });
    C.list.forEach((c, n) => {                     // small islands get their own patch of sea
      if (!c.n || (c.d && c.d.length > 60)) return;
      const r = frac(c.a) * G / 2, x = Math.round(G / 2 + r * Math.sin(c.o * RAD)), y = Math.round(G / 2 + r * Math.cos(c.o * RAD));
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const q = (y + dy) * G + x + dx; if (q >= 0 && q < G * G && (out[q] < 0 || (!dx && !dy))) { out[q] = n; dist[q] = 0; seeds.push(q); } }
    });
    let head = 0; while (head < seeds.length) {
      const q = seeds[head++], x = q % G, d = dist[q] + 1;
      for (const w of [x && q - 1, x < G - 1 && q + 1, q - G, q + G]) if (w !== false && w >= 0 && w < G * G && dist[w] > d) { dist[w] = d; out[w] = out[q]; seeds.push(w); }
    }
    return out;
  }

  /* ---- the picture pressed into the record ---- */
  const land = document.createElement('canvas'), full = document.createElement('canvas'); let landSize = 0, paintedAt = 0, heardKey = '';
  function world(size) {
    const heard = Object.keys(S.heard || {}).sort().join();
    if (landSize !== size) { drawLand(size); landSize = size; paintedAt = 0; }
    if (Date.now() - paintedAt > 60000 || heardKey !== heard) { drawFull(size); paintedAt = Date.now(); heardKey = heard; }
    return full;
  }
  function drawLand(size) {
    land.width = land.height = size; const g = land.getContext('2d'), k = size / 2000;
    g.setTransform(k, 0, 0, k, size / 2, size / 2);
    const sea = g.createRadialGradient(0, 0, 60, 0, 0, 1000); sea.addColorStop(0, '#2E8CC9'); sea.addColorStop(.55, '#1F72B2'); sea.addColorStop(1, '#155B97');
    g.fillStyle = sea; g.beginPath(); g.arc(0, 0, 1000, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.10)'; g.lineWidth = 1.2;
    for (const lat of [66.5, 23.4, 0, -23.4]) { g.beginPath(); g.arc(0, 0, frac(lat) * 1000, 0, 7); g.stroke(); }
    g.lineJoin = 'round';
    for (const c of C.list) {
      if (!c.d) continue; const p = new Path2D(c.d);
      g.fillStyle = LAND[c.k]; g.fill(p); g.strokeStyle = 'rgba(30,20,60,.34)'; g.lineWidth = 1.5; g.stroke(p);
    }
    for (const c of C.list) if (!c.d && c.n) { const r = frac(c.a) * 1000; g.fillStyle = LAND[c.k]; g.beginPath(); g.arc(r * Math.sin(c.o * RAD), r * Math.cos(c.o * RAD), 4.5, 0, 7); g.fill(); }
  }
  function drawFull(size) {
    full.width = full.height = size; const g = full.getContext('2d'); g.drawImage(land, 0, 0);
    // night: soft twilight computed from the real position of the sun
    const n = 220, m = document.createElement('canvas'); m.width = m.height = n; const h = m.getContext('2d'), im = h.createImageData(n, n), s = Sky.sun(Date.now());
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (i + .5) / n * 2 - 1, y = (j + .5) / n * 2 - 1, r = Math.hypot(x, y); const la = 90 - Math.min(r, 1.03) * CMAX, lo = Math.atan2(x, y) / RAD;
      const alt = Sky.alt(la, lo, s), t = Math.max(0, Math.min(1, (4 - alt) / 16)), q = (j * n + i) * 4;
      im.data[q] = 20; im.data[q + 1] = 12; im.data[q + 2] = 58; im.data[q + 3] = 172 * t * t * (3 - 2 * t);
    }
    h.putImageData(im, 0, 0); g.save(); g.beginPath(); g.arc(size / 2, size / 2, size / 2, 0, 7); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(m, 0, 0, size, size);
    // every light is where a real station broadcasts from
    const k = size / 2000, D = C.dots;
    for (let i = 0; i < D.length; i += 3) {
      const la = D[i], lo = D[i + 1], alt = Sky.alt(la, lo, s); if (alt > -2) continue;
      const r = frac(la) * 1000 * k, x = size / 2 + r * Math.sin(lo * RAD), y = size / 2 + r * Math.cos(lo * RAD), w = (1.1 + D[i + 2] * .75) * k;
      g.globalAlpha = Math.min(1, (-alt - 2) / 9) * .95; g.fillStyle = '#FFE7A6'; g.beginPath(); g.arc(x, y, Math.max(.6, w), 0, 7); g.fill();
      if (D[i + 2] > 2) { g.globalAlpha *= .2; g.beginPath(); g.arc(x, y, w * 2.6, 0, 7); g.fill(); }
    }
    g.restore();
  }

  /* ---- where things sit, for each page and screen ---- */
  const LAYOUT = {
    home(w, h) { return innerWidth <= 700 ? { cx: w * .5, cy: -h * .03, R: Math.max(h * .95, w * .78), P: [1.12, .98], L: 1.42 } : w < 1010 ? { cx: w * .82, cy: h * .60, R: Math.min(h * .84, w * .345), P: [1.06, -.80], L: 1.36 } : { cx: w - Math.min(w * .27, 430), cy: h * .60, R: Math.min(h * .84, w * .345, 470), P: [1.06, -.80], L: 1.36 }; },
    world(w, h) { return innerWidth <= 900 ? { cx: w * .5, cy: -h * .04, R: Math.max(h * .96, Math.min(w * .80, h * 1.02)), P: [1.12, .98], L: 1.42 } : { cx: w * .41, cy: h * .52, R: Math.min(w * .53, h * .58), P: [1.0, -.86], L: 1.36 }; },
    /* the welcome page: half of the record is inside its sleeve, on the right, or below on a phone. M turns the arm to the other side */
    gate(w, h) { if (innerWidth <= 900) { const R = Math.min(w * .40, 250); return { cx: w * .5, cy: R + 6, R, P: [1.14, -.42], L: 1.30, M: -1 } } const x = w - parseFloat(getComputedStyle(document.querySelector('.g-side')).getPropertyValue('--slv')), R = Math.min(h * .46, x * .98, 350); return { cx: x + R * .10, cy: h * .5, R, P: [-1.05, -.82], L: 1.36, M: -1 } },
    now(w, h) { const R = Math.min(w * .40, h * .44); return { cx: w * .5 - R * .10, cy: h * .52, R, P: [1.04, -.80], L: 1.36 }; }
  };

  return class {
    static land(size) { drawLand(size); landSize = 0; return land }
    constructor(host, o) {
      Object.assign(this, { host, o, th: 0, r: .5, tTh: 0, tR: .5, lift: 0, cc: null, play: false, raf: 0, drag: null, art: '' });
      host.classList.add('deck', 'deck-' + o.mode);
      host.innerHTML = `<div class="disc"><div class="spin">${o.mode === 'world' ? '<canvas></canvas><svg viewBox="-1000 -1000 2000 2000"><path></path></svg>' : '<div class="art"></div>'}</div><i class="ring"></i><i class="sheen"></i><i class="hub"></i></div>
        <svg class="arm" aria-hidden="true"><g class="shadow"><path/></g><g class="body"></g></svg><div class="tip" aria-hidden="true"></div>`;
      const q = s => host.querySelector(s);
      this.disc = q('.disc'); this.spin = q('.spin'); this.cv = q('canvas'); this.sel = q('svg path'); this.ring = q('.ring'); this.arm = q('.arm'); this.armB = q('.body'); this.armS = q('.shadow'); this.tip = q('.tip'); this.artEl = q('.art');
      this.disc.addEventListener('pointerdown', e => this.down(e, 'disc')); this.arm.addEventListener('pointerdown', e => this.down(e, 'arm'));
      this.disc.addEventListener('pointermove', e => { if (!this.drag && e.pointerType === 'mouse' && o.mode === 'world') this.hover(e); });
      this.disc.addEventListener('pointerleave', () => { if (!this.drag) this.showTip(null); });
      this.ro = new ResizeObserver(() => this.size()); this.ro.observe(host); this.size();
      if (o.mode === 'world') this.tick = setInterval(() => this.paint(), 60000);
    }
    destroy() { this.ro.disconnect(); cancelAnimationFrame(this.raf); clearInterval(this.tick); this.host.innerHTML = ''; }

    size() {
      const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return;
      const l = this.l = LAYOUT[this.o.layout](w, h); l.px = l.cx + l.P[0] * l.R; l.py = l.cy + l.P[1] * l.R; l.len = l.L * l.R;
      const d = this.disc.style; d.width = d.height = 2 * l.R + 'px'; d.transform = `translate(${l.cx - l.R}px,${l.cy - l.R}px)`;
      this.host.style.setProperty('--R', l.R + 'px'); this.drawArm(); this.paint(); if (this.cc) this.aim(this.cc, true); this.put();
    }
    paint() {
      if (!this.cv || !this.l) return; const px = Math.min(1900, Math.round(2 * this.l.R * Math.min(2.5, devicePixelRatio || 1)));
      const src = world(px); this.cv.width = this.cv.height = px; this.cv.getContext('2d').drawImage(src, 0, 0);
    }
    drawArm() {
      const { len: L, R } = this.l, t = Math.max(5, R * .021), hs = Math.max(24, R * .092), body = `M${-R * .16} 0 L0 0 C${L * .42} ${-R * .11} ${L * .72} ${-R * .11} ${L - hs * 1.25} ${-hs * .30}`;
      this.armS.innerHTML = `<path d="${body} L${L - hs * .2} ${-hs * .05}" fill="none" stroke="rgba(25,8,35,.32)" stroke-width="${t * 1.5}" stroke-linecap="round"/>`;
      this.armB.innerHTML = `<path d="${body}" fill="none" stroke="#CFC2D6" stroke-width="${t * 1.25}" stroke-linecap="round"/><path d="${body}" fill="none" stroke="#FFF8F2" stroke-width="${t * .62}" stroke-linecap="round" transform="translate(0 ${-t * .16})"/>
        <rect x="${-R * .24}" y="${-R * .045}" width="${R * .12}" height="${R * .09}" rx="${R * .014}" fill="#4A2857"/><rect x="${-R * .24}" y="${-R * .045}" width="${R * .12}" height="${R * .03}" rx="${R * .012}" fill="#6D4480"/>
        <circle r="${R * .085}" fill="#F3E7EA"/><circle r="${R * .085}" fill="none" stroke="rgba(43,21,51,.22)" stroke-width="1.5"/><circle r="${R * .045}" fill="#4A2857"/><circle r="${R * .017}" fill="#FFC043"/>
        <g transform="translate(${L} 0) rotate(17)"><rect x="${-hs * 1.12}" y="${-hs * .20}" width="${hs * 1.16}" height="${hs * .40}" rx="${hs * .09}" fill="#E8472F"/><rect x="${-hs * 1.12}" y="${-hs * .20}" width="${hs * 1.16}" height="${hs * .13}" rx="${hs * .08}" fill="#FF7657"/><path d="M${-hs * .55} ${-hs * .22} q${hs * .06} ${-hs * .32} ${hs * .34} ${-hs * .34}" fill="none" stroke="#CFC2D6" stroke-width="${t * .5}" stroke-linecap="round"/></g>
        <circle class="stylus" cx="${L}" cy="0" r="${Math.max(3.5, R * .012)}"/><circle class="grab" cx="${L - hs * .4}" cy="0" r="${Math.max(30, hs * .9)}" fill="transparent"/>`;
    }
    /* tip of the arm for a radius, by the law of cosines */
    tipAt(r) {
      const { P, L } = this.l, d = Math.hypot(P[0], P[1]), rr = Math.max(Math.abs(d - L) + .012, Math.min(.985, r)), base = Math.atan2(P[1], P[0]), g = Math.acos(Math.max(-1, Math.min(1, (d * d + rr * rr - L * L) / (2 * d * rr))));
      const a = base + g * (this.l.M || 1); return { a: a / RAD, x: this.l.cx + rr * this.l.R * Math.cos(a), y: this.l.cy + rr * this.l.R * Math.sin(a), r: rr };
    }
    put() {
      if (!this.l) return; const t = this.tipAt(this.r), { px, py, R } = this.l; this.t = t;
      if (this.o.mode === 'world') this.spin.style.transform = `rotate(${this.th}deg)`;
      const a = Math.atan2(t.y - py, t.x - px) / RAD, up = this.lift * R * .035;
      const flip = this.l.M < 0 ? ' scale(1 -1)' : ''; this.armB.setAttribute('transform', `translate(${px} ${py - up}) rotate(${a})${flip}`); this.armS.setAttribute('transform', `translate(${px + R * .012 + up * .5} ${py + R * .022 + up}) rotate(${a})${flip}`);
      this.ring.style.setProperty('--r', t.r); this.ring.style.setProperty('--a', t.a + 'deg');
      this.tip.style.transform = `translate(${t.x}px,${t.y}px)`;
    }
    /* turn the record and move the arm until this country is under the needle */
    aim(cc, now, turns = 0) {
      const c = C.by[cc]; if (!c || !this.l) return; this.cc = cc; this.sel.setAttribute('d', c.d || this.dot(c));
      this.tR = frac(c.a); const a = this.tipAt(this.tR).a, want = a - (90 - c.o); this.tTh = this.th + norm(want - this.th) + 360 * turns;
      if (now || calm()) { this.th = this.tTh; this.r = this.tR; this.lift = 0; this.put(); return Promise.resolve(); }
      return this.glide(turns ? 2600 : 620 + Math.min(700, Math.abs(this.tTh - this.th) * 5));
    }
    dot(c) { const r = frac(c.a) * 1000, x = r * Math.sin(c.o * RAD), y = r * Math.cos(c.o * RAD); return `M${x - 11} ${y}a11 11 0 1 0 22 0a11 11 0 1 0 -22 0z`; }
    glide(ms) {
      cancelAnimationFrame(this.raf); const t0 = performance.now(), a0 = this.th, r0 = this.r, a1 = this.tTh, r1 = this.tR, e = x => x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
      return new Promise(res => { const f = t => { const k = Math.max(0, Math.min(1, (t - t0) / ms)), q = e(k); this.th = a0 + (a1 - a0) * q; this.r = r0 + (r1 - r0) * Math.min(1, e(Math.min(1, k * 1.15))); this.lift = Math.sqrt(Math.max(0, Math.sin(Math.PI * k))); if (k >= 1) this.lift = 0; this.put(); if (k < 1) this.raf = requestAnimationFrame(f); else res(); }; this.raf = requestAnimationFrame(f); });
    }
    pos(e) { const b = this.host.getBoundingClientRect(), x = e.clientX - b.left - this.l.cx, y = e.clientY - b.top - this.l.cy; return { a: Math.atan2(y, x) / RAD, r: Math.hypot(x, y) / this.l.R }; }
    at(a, r) { const d = (a - this.th) * RAD; return nearest(r * Math.cos(d), r * Math.sin(d)); }
    under() { const t = this.tipAt(this.r); return this.at(t.a, t.r); }
    hover(e) { const p = this.pos(e), c = p.r < 1 ? this.at(p.a, p.r) : null; this.showTip(c, e); }
    showTip(c, e) {
      if (!c) { this.host.style.cursor = ''; this.tip.classList.remove('on'); return; }
      this.tip.textContent = c.name; this.tip.classList.add('on'); if (e) { const b = this.host.getBoundingClientRect(); this.tip.style.transform = `translate(${e.clientX - b.left}px,${e.clientY - b.top}px)`; }
    }
    down(e, what) {
      if (e.button) return; const p = this.pos(e); if (what === 'disc' && p.r > 1) return; if (this.o.mode === 'song' && what === 'disc') return;
      e.preventDefault(); cancelAnimationFrame(this.raf); const el = e.currentTarget; el.setPointerCapture(e.pointerId);
      const d = this.drag = { what, a: p.a, x: e.clientX, y: e.clientY, moved: 0, v: 0, t: performance.now(), th0: this.th }; this.host.classList.add('dragging');
      const move = ev => {
        const q = this.pos(ev), now = performance.now(); d.moved = Math.max(d.moved, Math.hypot(ev.clientX - d.x, ev.clientY - d.y)); if (d.moved < 5) return;
        if (what === 'disc') { const da = norm(q.a - d.a); d.a = q.a; this.th += da; d.v = d.v * .6 + da / Math.max(8, now - d.t) * .4 * 16; d.t = now; this.lift = Math.min(1, this.lift + .2); }
        else { this.r = Math.max(.14, Math.min(.98, q.r)); this.lift = 1; }
        this.put(); if (this.o.mode === 'world') { const c = this.under(); if (c && c.c !== this.cc) { this.cc = c.c; this.sel.setAttribute('d', c.d || this.dot(c)); this.o.pass?.(c.c); } this.showTip(c); this.tip.style.transform = `translate(${this.t.x}px,${this.t.y}px)`; } else this.o.scrub?.(this.progress());
      };
      const up = ev => {
        el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); this.drag = null; this.host.classList.remove('dragging'); this.showTip(null);
        if (this.o.mode === 'song') { this.lift = 0; this.put(); if (d.moved >= 5) this.o.seek?.(this.progress()); return; }
        if (d.moved < 5) { if (ev.type === 'pointercancel') return; const c = what === 'disc' ? this.at(p.a, p.r) : null; if (c) this.o.pick?.(c.c); return; }
        let v = what === 'disc' && performance.now() - d.t < 90 ? d.v : 0; if (calm()) v = 0;
        const coast = () => { if (Math.abs(v) > .35) { this.th += v; v *= .955; this.put(); const c = this.under(); if (c && c.c !== this.cc) { this.cc = c.c; this.sel.setAttribute('d', c.d || this.dot(c)); this.o.pass?.(c.c); } this.raf = requestAnimationFrame(coast); } else { const c = this.under(); if (c) this.o.pick?.(c.c); } }; coast();
      };
      el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    }
    /* song mode: outer edge is 0, the hub is 1 */
    progress() { return Math.max(0, Math.min(1, (.955 - this.r) / .60)); }
    setProgress(p) { if (this.drag) return; this.r = .955 - Math.max(0, Math.min(1, p || 0)) * .60; this.put(); }
    setArt(u) { if (u === this.art) return; this.art = u; this.artEl.style.backgroundImage = u ? `url("${u}")` : ''; }
    /* the cover of the song a station is playing, as the label in the middle of the record */
    setLabel(u) { if (u === this.lab) return; this.lab = u; const h = this.host.querySelector('.hub'); h.classList.toggle('cov', !!u); h.style.backgroundImage = u ? `url("${u}")` : ''; }
    playing(on) { this.play = on; this.host.classList.toggle('on', on); }
  };
})();
