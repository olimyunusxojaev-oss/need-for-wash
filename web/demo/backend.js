// Демо для хостинга без сервера: код из папки server выполняется в браузере, база лежит в IndexedDB этого браузера
import { store, music } from './store.js'; import { http, Buffer } from './node.js'; import { DemoEvents, emit } from './live.js';
const idb = new Promise(ok => { try { const r = indexedDB.open('need-for-wash', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch { ok(null); } });
const kv = (mode, f) => idb.then(db => db && new Promise((ok, no) => { const t = db.transaction('kv', mode), r = f(t.objectStore('kv')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }));
let ver = 0, line = Promise.resolve(); const lock = f => navigator.locks ? navigator.locks.request('nfw-db', f) : (line = line.then(f, f));
const load = async () => { const v = await kv('readonly', s => s.get('ver')); if (v && v !== ver) { const d = await kv('readonly', s => s.get('data')); store.tables = d.tables; store.files = d.files; ver = v; } };
const save = async () => { ver = Date.now() + Math.random(); await kv('readwrite', s => { s.put({ tables: store.tables, files: store.files }, 'data'); s.put(ver, 'ver'); }).catch(() => {}); };
const loadMusic = async () => { const m = await kv('readonly', s => s.get('music')).catch(() => null); for (const k in music) delete music[k]; Object.assign(music, m); };
const ready = lock(async () => { await load(); await loadMusic(); await import('../../server/index.js'); await save(); });

// Вход сотрудника свой у каждой вкладки: рядом можно держать админку и экран мойщика
const songs = {}, jar = { sid: sessionStorage, cid: localStorage }, urls = {}, MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav' };
const fileUrl = (all, p) => { const k = Object.keys(store.files).find(x => x.endsWith(p)); return k ? urls[k] ??= URL.createObjectURL(new Blob([store.files[k]], { type: MIME[k.split('.').pop()] })) : p; };
async function call(u, { method = 'GET', body } = {}) {
  const cookie = Object.entries(jar).map(([k, s]) => s['nfw_' + k] && `${k}=${s['nfw_' + k]}`).filter(Boolean).join('; '); let code = 200, text = '';
  await http.handler({ url: u, method, headers: { cookie, 'content-type': 'application/json' }, socket: { remoteAddress: 'demo' }, on(e, f) { if (e === 'data' && body) queueMicrotask(() => f(Buffer.from(body))); if (e === 'end') queueMicrotask(f); }, destroy() {} },
    { setHeader(k, v) { if (k !== 'Set-Cookie') return; const [, n, x, age] = /^(\w+)=([^;]*);.*Max-Age=(\d+)/.exec(v); if (+age) jar[n]['nfw_' + n] = x; else delete jar[n]['nfw_' + n]; }, writeHead(c) { code = c; }, end(t) { text = t ?? ''; } });
  return new Response(text.replace(/"(\/uploads\/[^"]+)"/g, (a, p) => JSON.stringify(fileUrl(a, p))).replace(/"\/music\/([^"]+)"/g, (a, n) => { const k = decodeURIComponent(n); return music[k] ? JSON.stringify(songs[k] ??= URL.createObjectURL(music[k])) : a; }), { status: code, headers: { 'Content-Type': 'application/json' } });
}
const net = globalThis.fetch.bind(globalThis);
globalThis.fetch = (u, o) => typeof u === 'string' && u.startsWith('/api/') ? ready.then(() => lock(async () => { await load(); const r = await call(u, o); if (o?.method === 'POST') await save(); return r; })) : net(u, o);
globalThis.EventSource = DemoEvents;
/** Песни с компьютера посетителя: остаются в этом браузере и играют при следующих входах. Пустой список убирает их */
async function setMusic(files) {
  await ready; const m = {}; for (const f of files) if (/\.(mp3|ogg|wav|m4a|flac)$/i.test(f.name)) m[f.name] = f; if (files.length && !Object.keys(m).length) throw new Error('Нужны файлы MP3, M4A, OGG, WAV или FLAC');
  navigator.storage?.persist?.().catch(() => {}); let kept = true; await kv('readwrite', s => s.put(m, 'music')).then(loadMusic).catch(() => { kept = false; for (const k in music) delete music[k]; Object.assign(music, m); });
  for (const k in songs) { URL.revokeObjectURL(songs[k]); delete songs[k]; } emit('site', 'music'); return { count: Object.keys(music).length, kept };
}
globalThis.__demo = { setMusic, get songs() { return Object.keys(music).length; }, account: async role => { await ready; const f = Object.entries(store.files).find(([k]) => k.endsWith('accounts.txt'))?.[1] ?? '', m = new RegExp(`/${role}\\s+логин: (\\S+)\\s+пароль: (\\S+)`).exec(f); return m && { login: m[1], password: m[2] }; } };
