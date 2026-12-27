/* A password never leaves the browser. It is turned into a long key here (600,000 rounds), and only the
   key travels, over an encrypted connection. The admin page uses the same file. */
const Key = {
  mail: s => String(s ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase(),
  async make(email, pass) {
    const e = new TextEncoder(), k = await crypto.subtle.importKey('raw', e.encode(pass.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
    const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode('laffa:' + Key.mail(email)), iterations: 600000 }, k, 256);
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
};
