// Замены модулей Node, которыми пользуется сервер: в демо он выполняется прямо в браузере
import { store, music } from './store.js';
const K = new Uint32Array(64), H0 = new Uint32Array(8); { let n = 0; for (let c = 2; n < 64; c++) { let p = true; for (let d = 2; d * d <= c; d++) if (c % d === 0) { p = false; break; } if (!p) continue; if (n < 8) H0[n] = (c ** .5 % 1) * 2 ** 32; K[n++] = (Math.cbrt(c) % 1) * 2 ** 32; } }
function sha256(b) {
  const len = b.length, m = new Uint8Array(((len + 72) >> 6) << 6), v = new DataView(m.buffer), h = H0.slice(), w = new Uint32Array(64), R = (x, n) => (x >>> n) | (x << (32 - n)); m.set(b); m[len] = 128; v.setUint32(m.length - 8, len / 2 ** 29); v.setUint32(m.length - 4, len << 3);
  for (let o = 0; o < m.length; o += 64) { for (let i = 0; i < 16; i++) w[i] = v.getUint32(o + i * 4); for (let i = 16; i < 64; i++) { const a = w[i - 15], c = w[i - 2]; w[i] = w[i - 16] + (R(a, 7) ^ R(a, 18) ^ (a >>> 3)) + w[i - 7] + (R(c, 17) ^ R(c, 19) ^ (c >>> 10)); } let [A, B, C, D, E, F, G, H] = h; for (let i = 0; i < 64; i++) { const t = H + (R(E, 6) ^ R(E, 11) ^ R(E, 25)) + ((E & F) ^ (~E & G)) + K[i] + w[i] | 0, u = (R(A, 2) ^ R(A, 13) ^ R(A, 22)) + ((A & B) ^ (A & C) ^ (B & C)) | 0; H = G; G = F; F = E; E = D + t | 0; D = C; C = B; B = A; A = t + u | 0; } [A, B, C, D, E, F, G, H].forEach((x, i) => { h[i] += x; }); }
  const out = new Uint8Array(32), d = new DataView(out.buffer); h.forEach((x, i) => d.setUint32(i * 4, x)); return out;
}
export class Buffer extends Uint8Array {
  static from(x, enc) { if (typeof x !== 'string') return new Buffer(x); if (enc === 'hex') return new Buffer((x.match(/../g) ?? []).map(h => parseInt(h, 16))); if (enc === 'base64') return new Buffer(Array.from(atob(x), c => c.charCodeAt(0))); return new Buffer(new TextEncoder().encode(x)); }
  static concat(l) { const r = new Buffer(l.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of l) { r.set(x, o); o += x.length; } return r; }
  toString(enc, a = 0, b = this.length) { const s = this.subarray(a, b); if (enc === 'hex') return Array.from(s, x => x.toString(16).padStart(2, '0')).join(''); if (enc === 'latin1' || enc === 'base64' || enc === 'base64url') { const l = Array.from(s, x => String.fromCharCode(x)).join(''); return enc === 'latin1' ? l : enc === 'base64' ? btoa(l) : btoa(l).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); } return new TextDecoder().decode(s); }
}
export const process = { env: {}, argv: [], platform: 'browser', exit() {} };
const bytes = x => typeof x === 'string' ? Buffer.from(x) : x;
export const randomBytes = n => crypto.getRandomValues(new Buffer(n)), createHash = () => { let d; return { update(x) { d = bytes(x); return this; }, digest: e => new Buffer(sha256(d)).toString(e) }; };
export const scryptSync = (p, salt) => new Buffer(sha256(Buffer.concat([bytes(p), salt]))), timingSafeEqual = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
export const fileURLToPath = () => '/site/server/x.js', exec = () => {};
const join = (...a) => { const o = []; for (const s of a.join('/').split('/')) if (s === '..') o.pop(); else if (s && s !== '.') o.push(s); return '/' + o.join('/'); }, missing = () => { throw new Error('ENOENT'); };
export const http = { handler: null };
export default {
  join, resolve: join, normalize: p => join(p), dirname: p => join(p, '..'), basename: p => p.split('/').pop(), extname: p => /\.\w+$/.exec(p)?.[0] ?? '', sep: '/',
  mkdirSync() {}, readdirSync: () => Object.keys(music), statSync: missing, createReadStream: missing, writeFileSync: (p, d) => { store.files[p] = d; }, rmSync: p => { delete store.files[p]; },
  createGzip: missing, createServer: h => { http.handler = h; return { on() {}, listen() {} }; },
};
