// node tools/build.mjs: обычная сборка в public/build. С ключом --demo: папка dist для хостинга без сервера (GitHub Pages)
import { build } from 'esbuild'; import { fileURLToPath } from 'node:url'; import path from 'node:path'; import fs from 'node:fs';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), demo = process.argv.includes('--demo'), from = demo ? 'web/demo' : 'web/src', to = demo ? 'dist/build' : 'public/build';
const t = Date.now(), D = n => path.join(root, 'web/demo', n);
if (demo) { fs.rmSync(path.join(root, 'dist'), { recursive: true, force: true }); fs.cpSync(path.join(root, 'public'), path.join(root, 'dist'), { recursive: true, filter: f => path.basename(f) !== 'build' }); fs.writeFileSync(path.join(root, 'dist/.nojekyll'), ''); }
// в демо сервер выполняется в браузере, поэтому модули Node заменяются на web/demo
const shims = { name: 'demo', setup(b) { b.onResolve({ filter: /^node:|^@anthropic-ai\/sdk|\/live\.js$/ }, a => a.path === 'node:sqlite' ? { path: D('sqlite.js') } : a.path.startsWith('node:') ? { path: D('node.js') } : a.path.startsWith('@') ? { path: D('anthropic.js') } : { path: D('live.js') }); } };
await build({ absWorkingDir: root, entryPoints: Object.fromEntries(['main', 'admin', 'washer'].map(n => [n, `${from}/${n}.js`])), bundle: true, splitting: true, format: 'esm', minify: true, target: 'es2022', outdir: to, loader: { '.woff2': 'file' }, assetNames: '[name]-[hash]', external: ['../assets/*'], logLevel: 'warning', ...(demo ? { plugins: [shims], inject: [D('globals.js')], define: { 'import.meta.url': '"file:///site/server/x.js"' } } : {}) });
// папка сборки создаётся целиком: файлы прошлых сборок больше не нужны
const out = path.join(root, to); for (const n of fs.readdirSync(out)) { const p = path.join(out, n); if (fs.statSync(p).mtimeMs < t - 1000) fs.unlinkSync(p); }
console.log(`${demo ? 'демо в папке dist собрано' : 'сборка готова'} за ${Date.now() - t} мс`);
