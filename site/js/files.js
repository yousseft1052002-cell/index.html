/* Downloads. Only songs whose artists allow it, and licensed songs whose owners allow it:
   they are saved on this device, play with no internet, and some can be saved as an ordinary MP3 file. */
const Files = (() => {
  let db; const jobs = new Map(), line = [], urls = new Map(); let busy = 0;
  const open = () => db ??= new Promise((ok, no) => { const r = indexedDB.open('laffa', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; no(r.error) } });
  const tx = async (mode, f) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('files', mode), q = f(t.objectStore('files')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('storage')) }) };
  const own = t => t.k === 'a' || t.k === 'l', has = t => own(t) && S.down.some(x => x.id === t.id), can = t => own(t) && (!!t.dl || has(t)), from = (t, spare) => t.k === 'l' ? Api.sound(t) : Api.stream(t.id, spare), job = t => jobs.get(t.id), tell = t => document.dispatchEvent(new CustomEvent('files', { detail: t.id }));
  async function link(key) { if (urls.has(key)) return urls.get(key); const b = await tx('readonly', s => s.get(key)); if (!b) return ''; const u = URL.createObjectURL(b); urls.set(key, u); return u }
  async function grab(url, seen, ctl) {
    const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error(r.status); const all = +r.headers.get('content-length') || 0, type = r.headers.get('content-type') || 'audio/mpeg'; if (!r.body?.getReader) { const b = await r.blob(); seen?.(1); return b }
    const rd = r.body.getReader(), parts = []; let n = 0; for (; ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; seen?.(all ? n / all : 0, n) } if (all && n < all) throw new Error('cut'); return new Blob(parts, { type: /^audio/.test(type) ? type : 'audio/mpeg' });
  }
  async function next() {
    if (busy >= 2 || !line.length) return; const t = line.shift(), j = jobs.get(t.id); if (!j) return next(); busy++; j.state = 'on'; tell(t);
    try {
      let last = 0; const see = p => { j.p = p; if (performance.now() - last > 120) { last = performance.now(); tell(t) } }; let b;
      for (let i = 0; ; i++) { try { b = await grab(from(t, i === 1), see, j.ctl); break } catch (e) { if (e.name === 'AbortError' || i >= 2) throw e; await wait(1400) } }
      if (b.size < 60000) throw new Error('small'); await tx('readwrite', s => s.put(b, t.id)); if (t.big) for (const o of ['', ...(t.am || [])]) { try { const c = await grab(o ? o + new URL(t.big).pathname : t.big, null, new AbortController()); if (c.size > 500) { await tx('readwrite', s => s.put(new Blob([c], { type: 'image/jpeg' }), 'c' + t.id)); break } } catch { } }
      const c = { ...t, size: b.size, at: Date.now() }; delete c.p; S.down = [c, ...S.down.filter(x => x.id !== t.id)]; save(); jobs.delete(t.id); say(`${t.title} is on this device.`); navigator.storage?.persist?.().catch(() => { });
    } catch (e) { jobs.delete(t.id); if (e.name !== 'AbortError') say(e.name === 'QuotaExceededError' ? 'There’s no space left on this device for downloads.' : navigator.onLine === false ? 'You’re offline. Connect to the internet to download.' : `${t.title} didn’t download. Try again.`) }
    busy--; tell(t); next();
  }
  return {
    has, can, job, link,
    get(t) { if (has(t) || jobs.has(t.id)) return; jobs.set(t.id, { state: 'wait', p: 0, ctl: new AbortController() }); line.push(t); tell(t); next(); next() },
    stop(t) { const j = jobs.get(t.id); if (!j) return; j.ctl.abort(); jobs.delete(t.id); const i = line.findIndex(x => x.id === t.id); if (i >= 0) line.splice(i, 1); tell(t) },
    async drop(t) { S.down = S.down.filter(x => x.id !== t.id); save(); for (const k of [t.id, 'c' + t.id]) { const u = urls.get(k); if (u) { urls.delete(k); setTimeout(() => URL.revokeObjectURL(u), 2000) } } try { await tx('readwrite', s => { s.delete(t.id); return s.delete('c' + t.id) }) } catch { } tell(t) },
    async wipe() { S.down = []; save(); try { await tx('readwrite', s => s.clear()) } catch { } urls.clear(); tell({ id: '' }) },
    /* save an ordinary MP3 into the phone's or laptop's Downloads folder, or the studio file the artist uploaded */
    async asFile(t, studio) {
      const url = studio ? Api.file(t.id) : from(t), name = `${t.artist} - ${t.title}`.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) + (studio ? '.' + t.hq : t.k === 'l' && t.m4a ? '.m4a' : '.mp3');
      if (window.LaffaAndroid?.saveFile) { LaffaAndroid.saveFile(url, name); return say(`Saving ${name} to your Downloads folder.`) }
      say(has(t) && !studio ? `Saving ${name}.` : `Getting ${name}. This takes a moment.`); try { const u = !studio && await link(t.id).catch(() => '') || URL.createObjectURL(await grab(url, null, new AbortController())); const a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove() } catch { say(`${t.title} didn’t download. Try again.`) }
    },
    total: () => S.down.reduce((n, t) => n + (t.size || 0), 0), async room() { try { const e = await navigator.storage.estimate(); return Math.max(0, e.quota - e.usage) } catch { return 0 } }
  };
})();
const megs = n => n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : Math.max(1, Math.round(n / 1e6)) + ' MB';
