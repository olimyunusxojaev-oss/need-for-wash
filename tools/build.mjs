import { build } from 'esbuild'; import { fileURLToPath } from 'node:url'; import path from 'node:path'; import fs from 'node:fs';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const t = Date.now();
await build({ absWorkingDir: root, entryPoints: { main: 'web/src/main.js', admin: 'web/src/admin.js', washer: 'web/src/washer.js' }, bundle: true, splitting: true, format: 'esm', minify: true, target: 'es2022', outdir: 'public/build', loader: { '.woff2': 'file' }, assetNames: '[name]-[hash]', external: ['/assets/*'], logLevel: 'warning' });
// папка сборки создаётся целиком: файлы прошлых сборок больше не нужны
const out = path.join(root, 'public/build'); for (const n of fs.readdirSync(out)) { const p = path.join(out, n); if (fs.statSync(p).mtimeMs < t - 1000) fs.unlinkSync(p); }
console.log(`сборка готова за ${Date.now() - t} мс`);
