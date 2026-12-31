// Те же проверки, что в test/api.test.js, но с базой из демо-версии (web/demo/sqlite.js)
import { build } from 'esbuild'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import path from 'node:path'; import fs from 'node:fs';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'tools/_demo.test.mjs');
await build({ absWorkingDir: root, entryPoints: ['test/api.test.js'], outfile: out, bundle: true, platform: 'node', format: 'esm', target: 'node22', packages: 'external', logLevel: 'warning', plugins: [{ name: 'demo-db', setup(b) { b.onResolve({ filter: /^node:sqlite$/ }, () => ({ path: path.join(root, 'web/demo/sqlite.js') })); } }] });
const r = spawnSync(process.execPath, ['--test', out], { cwd: root, stdio: 'inherit' }); fs.unlinkSync(out); process.exit(r.status ?? 1);
