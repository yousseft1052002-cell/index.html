/* Fawry. Laffa asks for a code, and the listener pays it in cash at any shop with a Fawry machine, or in the
   myFawry app. Cards and wallets are paid on Fawry's own page, so no card number ever passes through Laffa.
   A message that says "paid" only makes Laffa look: it asks Fawry itself before a plan turns on (see store.js). */
const enc = new TextEncoder(), TEST = 'https://atfawry.fawrystaging.com', LIVE = 'https://www.atfawry.com', MINE = /(^|\.)(atfawry\.com|fawrystaging\.com|fawry\.com)$/;
const text = v => v === undefined || v === null ? '' : String(v), two = n => Number(n).toFixed(2);
const sign = async (...p) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(p.join(''))))].map(x => x.toString(16).padStart(2, '0')).join('');
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0 };
export const home = live => live ? LIVE : TEST;

/* Fawry wants sums like 37.00, and JSON would write 37, so a sum travels as "#37.00" until the last moment */
async function call(k, path, o) {
  const r = await fetch(k.base + path, { signal: AbortSignal.timeout(15000), headers: { accept: 'application/json', ...(o && { 'content-type': 'application/json' }) }, ...(o && { method: 'POST', body: JSON.stringify(o).replace(/"#(\d+\.\d\d)"/g, '$1') }) }), t = await r.text(); let d = null; try { d = JSON.parse(t) } catch { } return { t, d, s: r.status };
}
const why = ({ d, s }) => text(d?.statusDescription || d?.description || d?.message) || `Fawry answered ${s}`;
const order = (k, p) => ({ merchantCode: k.code, merchantRefNum: p.id, customerMobile: p.phone, customerEmail: p.email, language: p.ar ? 'ar-eg' : 'en-gb', paymentExpiry: p.ends, chargeItems: [{ itemId: p.item, description: p.what, price: '#' + two(p.amount), quantity: 1 }], orderWebHookUrl: p.hook });

/* asks for a code. Gives the number people pay with */
export async function code(k, p) {
  const r = await call(k, '/ECommerceWeb/Fawry/payments/charge', { ...order(k, p), paymentMethod: 'PayAtFawry', amount: '#' + two(p.amount), currencyCode: 'EGP', description: p.what, signature: await sign(k.code, p.id, '', 'PayAtFawry', two(p.amount), k.key) });
  if (!r.d?.referenceNumber || r.d.statusCode && Number(r.d.statusCode) !== 200) throw new Error(why(r)); return text(r.d.referenceNumber);
}
/* asks for a page of Fawry's own, for cards and wallets. Gives its address */
export async function page(k, p) {
  const r = await call(k, '/fawrypay-api/api/payments/init', { ...order(k, p), returnUrl: p.back, authCaptureModePayment: false, signature: await sign(k.code, p.id, '', p.back, p.item, 1, two(p.amount), k.key) });
  const go = /https?:\/\/[^\s"'<>\\]+/.exec(typeof r.d === 'string' ? r.d : r.d ? JSON.stringify(r.d) : r.t)?.[0] || ''; let u = null; try { u = new URL(go) } catch { } if (r.s >= 400 || !u || !(u.protocol === 'https:' && MINE.test(u.hostname) || u.origin === new URL(k.base).origin)) throw new Error(why(r)); return go;
}

const STATE = { PAID: 'paid', NEW: 'wait', UNPAID: 'wait', PENDING: 'wait', EXPIRED: 'late', CANCELED: 'off', CANCELLED: 'off', FAILED: 'failed', REFUNDED: 'back' };
const shape = d => ({ id: text(d.merchantRefNumber ?? d.merchantRefNum), ref: text(d.fawryRefNumber ?? d.referenceNumber), amount: Number(d.orderAmount), state: STATE[text(d.orderStatus).toUpperCase()] || 'none', how: text(d.paymentMethod), code: Number(d.statusCode) || 0, said: text(d.statusDescription) });
/* asks how one order stands */
export async function look(k, id) {
  const r = await call(k, `/ECommerceWeb/Fawry/payments/status/v2?${new URLSearchParams({ merchantCode: k.code, merchantRefNumber: id, signature: await sign(k.code, id, k.key) })}`); if (!r.d || typeof r.d !== 'object') throw new Error(why(r)); return shape(r.d);
}
/* the message Fawry sends when something happens to an order. ok says whether it really carries Fawry's signature */
export async function read(b, key) {
  const f = shape(b), mark = text(b.messageSignature).toLowerCase(); if (!/^p[a-z0-9]{5,30}$/.test(f.id)) return null;
  return { ...f, ok: !!key && same(mark, await sign(f.ref, f.id, two(b.paymentAmount), two(b.orderAmount), text(b.orderStatus), text(b.paymentMethod), text(b.paymentRefrenceNumber ?? b.paymentReferenceNumber), key)) };
}
/* closes a code nobody will pay */
export async function cancel(k, ref) { const lang = 'en-gb'; await call(k, '/ECommerceWeb/api/orders/cancel-unpaid-order', { merchantAccount: k.code, orderRefNo: ref, lang, signature: await sign(ref, k.code, lang, k.key) }) }
