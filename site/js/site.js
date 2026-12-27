/* Laffa's own server: accounts, plans, ads and licensed songs. On the website it is the same address.
   The phone app starts at Laffa's own address. A small file there says where Laffa is, so it can move without a new app, and a spare address is asked if that one stops answering. */
const Site = (() => {
  const app = !!window.LaffaAndroid, K = 'laffa-site'; let at = app ? CONFIG.SITE : ''; if (app) try { at = localStorage.getItem(K) || at } catch { }
  /* the Google Play version may not sell anything itself, so it shows no prices */
  const shop = (() => { try { return app && LaffaAndroid.store?.() === 'play' } catch { return false } })();
  const ask = async home => { const d = await (await fetch(home + 'where.json', { cache: 'no-store', ...(AbortSignal.timeout && { signal: AbortSignal.timeout(7000) }) })).json(); if (!/^https:\/\/[\w.-]+\/([\w./-]*\/)?$/.test(d.site)) throw new Error('where'); return d.site };
  let p = null; const find = () => !app ? Promise.resolve('') : p ??= (async () => { for (const home of new Set([at, CONFIG.SITE, CONFIG.SPARE])) if (home) try { at = await ask(home); try { localStorage.setItem(K, at) } catch { } return at } catch { } p = null; return at })();
  class Stop extends Error { constructor(code, d = {}) { super(code); this.code = code; this.d = d } }
  async function call(method, path, body, o = {}) {
    let r; const h = {}; if (body) h['content-type'] = 'application/json'; if (o.token) h.authorization = 'Bearer ' + o.token;
    try { r = await fetch(`${at}api/${path}`, { method, headers: h, body: body ? JSON.stringify(body) : undefined, keepalive: !!o.last, cache: 'no-store', ...(AbortSignal.timeout && !o.last && { signal: AbortSignal.timeout(25000) }) }) } catch { throw new Stop('net') }
    let d = null; try { d = await r.json() } catch { } if (r.ok && d) return d; throw new Stop(d?.error || (r.status === 404 || r.status === 405 ? 'none' : 'net'), d || {});
  }
  const mins = s => s > 90 ? many(Math.ceil(s / 60), 'minute') : many(Math.max(1, s || 1), 'second');
  const WORDS = {
    net: 'Laffa can’t reach its server. Check your connection and try again.', none: 'Laffa’s server isn’t set up at this address yet.', setup: 'Laffa isn’t open yet. Its owner still has to set it up.', closed: 'This is closed right now.', name: 'Write your name.', email: 'Check the email address.', taken: 'This email already has an account. Sign in instead.',
    wrong: 'That email and password don’t match.', slow: d => `That was too many tries. Wait ${mins(d.wait)}, then try again.`, blocked: d => `This account is blocked.${d.why ? ` Reason: ${d.why}.` : ''}${d.contact ? ` Questions? ${d.contact}` : ''}`, code: 'That code isn’t right, or it has run out.', signin: 'You’ve been signed out. Sign in again.', empty: 'Write something first.', gone: 'This account was deleted by its owner.', from: 'Write the number or address you sent the money from.', phone: 'Write your phone number, like 01012345678.', paymob: 'The payment page didn’t open. Try again in a minute, or pick another way to pay.', fawry: 'Fawry isn’t answering. Try again in a minute, or pick another way to pay.',
    plan: 'That plan isn’t on sale right now.', student: 'Ask for the student price first.', seated: 'Someone already pays for your Plus.', school: 'Write the name of your school or university.', sid: 'Write your student number.', invite: 'This invite doesn’t work any more. Ask for a new one.', self: 'This is your own invite. Send it to someone else.', head: 'You pay for a plan of your own. When it ends you can join this one.', full: 'Every place in this plan is taken.', big: 'That’s too big.', owner: 'The owner’s account can’t be deleted here.', busy: 'Laffa is busy. Try again in a moment.'
  };
  const words = e => { const w = WORDS[e?.code]; return typeof w === 'function' ? w(e.d) : w || 'Something went wrong. Try again.' };
  return { app, shop, find, base: () => at, call, words, mins };
})();
