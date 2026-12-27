/* Paymob, for cards and wallets in Egypt. Its own page takes the payment, so no card number ever
   passes through Laffa. Every answer it sends is signed, and only signed answers count. */
const enc = new TextEncoder();
const FIELDS = ['amount_cents', 'created_at', 'currency', 'error_occured', 'has_parent_transaction', 'id', 'integration_id', 'is_3d_secure', 'is_auth', 'is_capture', 'is_refunded', 'is_standalone_payment', 'is_voided', 'order.id', 'owner', 'pending', 'source_data.pan', 'source_data.sub_type', 'source_data.type', 'success'];
const text = v => v === undefined || v === null ? '' : String(v), yes = v => v === true || v === 'true';

async function signed(parts, hmac, secret) {
  if (!secret || !/^[0-9a-f]{128}$/i.test(hmac)) return false; const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', k, Uint8Array.from(hmac.match(/../g), x => parseInt(x, 16)), enc.encode(parts.join('')));
}

/* asks for a payment page. Gives the page's address, and Paymob's own number for the order */
export async function start(k, p) {
  const [first, ...rest] = p.name.split(' '), r = await fetch(`${k.base}/v1/intention/`, {
    method: 'POST', headers: { authorization: `Token ${k.secret}`, 'content-type': 'application/json' }, signal: AbortSignal.timeout(20000),
    body: JSON.stringify({ amount: p.amount, currency: 'EGP', payment_methods: k.ways, items: [{ name: p.what, amount: p.amount, description: p.what, quantity: 1 }], billing_data: { first_name: first || 'Laffa', last_name: rest.join(' ') || 'Listener', email: p.email, phone_number: p.phone, country: 'EG' }, special_reference: p.id, notification_url: p.hook, redirection_url: p.back, expiration: 3600, extras: { laffa: p.id } })
  }), d = await r.json().catch(() => ({}));
  if (!r.ok || !d.client_secret) throw new Error(text(d.detail || d.message) || (Object.keys(d).length ? JSON.stringify(d) : `Paymob answered ${r.status}`));
  return { order: text(d.intention_order_id ?? d.payment_keys?.[0]?.order_id), go: `${k.base}/unifiedcheckout/?publicKey=${encodeURIComponent(k.public)}&clientSecret=${encodeURIComponent(d.client_secret)}` };
}

const shape = (o, order, mine) => ({ id: text(o.id), order, mine, amount: Number(o.amount_cents), currency: text(o.currency), ok: yes(o.success) && !yes(o.pending) && !yes(o.error_occured) && !yes(o.is_refunded) && !yes(o.is_voided) && !yes(o.is_refund) && !yes(o.is_void), back: yes(o.is_refunded) || yes(o.is_voided) || yes(o.success) && (yes(o.is_refund) || yes(o.is_void)) });

/* the message Paymob sends to the server after a payment */
export async function read(b, hmac, secret) {
  const o = b?.obj; if (!o || b.type && b.type !== 'TRANSACTION') return null; const at = f => f.split('.').reduce((x, k) => x?.[k], o); if (!await signed(FIELDS.map(f => text(at(f))), hmac, secret)) return null;
  return shape(o, text(o.order?.id), text(o.order?.merchant_order_id || o.payment_key_claims?.extra?.laffa));
}

/* the address the listener comes back with, which carries the same facts and the same kind of signature */
export async function returned(q, secret) {
  if (!await signed(FIELDS.map(f => text(q.get(f === 'order.id' ? 'order' : f))), q.get('hmac') || '', secret)) return null;
  return shape(Object.fromEntries(q), text(q.get('order')), text(q.get('merchant_order_id')));
}
