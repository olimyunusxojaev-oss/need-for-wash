// Замена node:sqlite для демо: понимает ту часть SQL, которой пользуется папка server. Проверяется теми же тестами: node tools/test-demo.mjs
import { store } from './store.js';
const schema = {}, cache = new Map(), STOP = new Set(['FROM', 'WHERE', 'ORDER', 'LIMIT', 'JOIN', 'ON', 'AND', 'OR', 'DESC', 'ASC', 'THEN', 'ELSE', 'END', 'SET', 'VALUES']);
const lex = q => { const re = /\s*(?:'((?:[^']|'')*)'|(\d+(?:\.\d+)?)|([A-Za-z_]\w*)|(<>|<=|>=|[-+*/=<>(),.?]))/gy, out = []; let m, at = 0; while ((m = re.exec(q))) { at = re.lastIndex; out.push(m[1] !== undefined ? { s: m[1].replace(/''/g, "'") } : m[2] ? { n: +m[2] } : m[3] ? { id: m[3], up: m[3].toUpperCase() } : { op: m[4] }); } if (q.slice(at).trim()) throw new Error('SQL: ' + q.slice(at)); return out; };
const nul = v => v === null || v === undefined, cmp = (a, b) => nul(a) ? (nul(b) ? 0 : -1) : nul(b) ? 1 : typeof a !== typeof b ? (typeof a === 'number' ? -1 : 1) : a < b ? -1 : a > b ? 1 : 0;
const OPS = { OR: [1, (a, b) => +(!!a || !!b)], AND: [2, (a, b) => +(!!a && !!b)], '=': [3, (a, b) => +(cmp(a, b) === 0)], '<>': [3, (a, b) => +(cmp(a, b) !== 0)], '<': [4, (a, b) => +(cmp(a, b) < 0)], '>': [4, (a, b) => +(cmp(a, b) > 0)], '<=': [4, (a, b) => +(cmp(a, b) <= 0)], '>=': [4, (a, b) => +(cmp(a, b) >= 0)], '+': [5, (a, b) => a + b], '-': [5, (a, b) => a - b], '*': [6, (a, b) => a * b] };
const FN = { count: () => (e, c) => c.rows.length, sum: ([x]) => (e, c) => c.rows.length ? c.rows.reduce((s, r) => s + (x(r, c) ?? 0), 0) : null, min: ([x]) => (e, c) => c.rows.map(r => x(r, c)).filter(v => !nul(v)).sort(cmp)[0] ?? null, coalesce: xs => (e, c) => { for (const x of xs) { const v = x(e, c); if (!nul(v)) return v; } return null; } };

function parse(q) {
  const t = lex(q); let i = 0, params = 0, agg = false;
  const up = (w, k = i) => t[k]?.up === w, op = (o, k = i) => t[k]?.op === o, eat = w => (up(w) || op(w)) && !!++i, must = w => { if (!eat(w)) throw new Error(`SQL: нужно ${w} в «${q}»`); }, name = () => t[i++].id;
  const list = f => { const r = [f()]; while (eat(',')) r.push(f()); return r; };
  function atom() {
    const x = t[i++]; if (x.s !== undefined) return () => x.s; if (x.n !== undefined) return () => x.n; if (x.op === '?') { const k = params++; return (e, c) => c.p[k] ?? null; } if (x.op === '(') { const r = expr(); must(')'); return r; } if (x.op === '*') return () => 1;
    if (x.up === 'NULL') return () => null; if (x.up === 'CASE') { must('WHEN'); const a = expr(); must('THEN'); const b = expr(); must('ELSE'); const d = expr(); must('END'); return (e, c) => a(e, c) ? b(e, c) : d(e, c); }
    if (op('(')) { i++; const args = op(')') ? [] : list(() => expr()); must(')'); const f = x.id.toLowerCase(); if (!FN[f]) throw new Error('SQL: функция ' + f); if (f !== 'coalesce') agg = true; return FN[f](args); }
    if (eat('.')) { const c = name(); return Object.assign(e => e[x.id][c], { as: c }); }
    return Object.assign(e => { for (const k in e) if (x.id in e[k]) return e[k][x.id]; throw new Error('SQL: нет поля ' + x.id); }, { as: x.id });
  }
  function expr(min = 0) { let a = atom(); for (;;) { const o = t[i]?.op ?? t[i]?.up, d = OPS[o]; if (!d || d[0] <= min) return a; i++; const l = a, r = expr(d[0]), logic = d[0] < 3; a = (e, c) => { const x = l(e, c), y = r(e, c); return logic ? d[1](x, y) : nul(x) || nul(y) ? null : d[1](x, y); }; } }
  const where = () => eat('WHERE') ? expr() : () => 1, set = () => list(() => { const c = name(); must('='); return [c, expr()]; });
  let run;
  if (eat('SELECT')) {
    const cols = list(() => { if (op('*')) { i++; return null; } const f = expr(); return [t[i]?.id && !STOP.has(t[i].up) ? name() : f.as ?? '1', f]; }); must('FROM');
    const src = () => { const n = name(); return [n, t[i]?.id && !STOP.has(t[i].up) ? name() : n]; }, from = [src()]; let on = () => 1; if (eat('JOIN')) { from.push(src()); must('ON'); on = expr(); }
    const w = where(); let ord = [], lim = Infinity; if (eat('ORDER')) { must('BY'); ord = list(() => { const f = expr(), d = eat('DESC') ? -1 : 1; eat('ASC'); return [f, d]; }); } if (eat('LIMIT')) lim = t[i++].n;
    run = p => { const c = { p, rows: [] }; let es = [{}]; for (const [n, a] of from) es = es.flatMap(e => store.tables[n].rows.map(r => ({ ...e, [a]: r }))); es = es.filter(e => on(e, c) && w(e, c)); const pick = e => Object.assign({}, ...cols.map(k => k ? { [k[0]]: k[1](e, c) } : e[from[0][1]])); if (agg) { c.rows = es; return [pick({})]; } return es.sort((a, b) => { for (const [f, d] of ord) { const v = cmp(f(a, c), f(b, c)); if (v) return v * d; } return 0; }).slice(0, lim).map(pick); };
  } else if (eat('INSERT')) {
    const ignore = eat('OR') && eat('IGNORE'); must('INTO'); const n = name(), s = schema[n]; let cols = s.cols; if (eat('(')) { cols = list(name); must(')'); } must('VALUES'); must('('); const vals = list(() => expr()); must(')'); let key, upd; if (eat('ON')) { must('CONFLICT'); must('('); key = name(); must(')'); must('DO'); must('UPDATE'); must('SET'); upd = set(); }
    run = p => { const T = store.tables[n], c = { p }, r = { ...s.def }; cols.forEach((k, j) => { r[k] = vals[j]({}, c); }); if (s.auto) r[s.pk] ??= ++T.seq; const old = T.rows.find(x => x[key ?? s.pk] === r[key ?? s.pk]); if (old) { if (upd) Object.assign(old, Object.fromEntries(upd.map(([k, f]) => [k, f({ [n]: old, excluded: r }, c)]))); else if (!ignore) throw new Error('SQL: повтор ключа в ' + n); return { changes: upd ? 1 : 0, lastInsertRowid: T.seq }; } T.rows.push(r); return { changes: 1, lastInsertRowid: T.seq }; };
  } else if (eat('UPDATE')) { const n = name(); must('SET'); const s = set(), w = where(); run = p => { const c = { p }; let k = 0; for (const r of store.tables[n].rows) if (w({ [n]: r }, c)) { Object.assign(r, Object.fromEntries(s.map(([a, f]) => [a, f({ [n]: r }, c)]))); k++; } return { changes: k }; };
  } else if (eat('DELETE')) { must('FROM'); const n = name(), w = where(); run = p => { const T = store.tables[n], c = { p }, was = T.rows.length; T.rows = T.rows.filter(r => !w({ [n]: r }, c)); return { changes: was - T.rows.length }; };
  } else throw new Error('SQL: ' + q);
  if (i !== t.length) throw new Error('SQL: лишнее в конце «' + q + '»'); return run;
}
function create(q) {
  const [, n, body] = /^CREATE TABLE IF NOT EXISTS (\w+)\((.*)\)$/s.exec(q), s = { cols: [], def: {}, pk: '', auto: false };
  for (const c of body.split(/,(?![^(]*\))/)) { const k = c.trim().split(/\s+/)[0], d = / DEFAULT ('(?:[^']|'')*'|\d+)/.exec(c)?.[1]; s.cols.push(k); s.def[k] = d === undefined ? null : d[0] === "'" ? d.slice(1, -1) : +d; if (/PRIMARY KEY/.test(c)) { s.pk = k; s.auto = /INTEGER/.test(c); } }
  schema[n] = s; const T = store.tables[n] ??= { rows: [], seq: 0 }; for (const r of T.rows) for (const k of s.cols) r[k] ??= s.def[k];
}
export class DatabaseSync {
  close() {}
  exec(sql) { for (const q of sql.split(';').map(x => x.trim()).filter(Boolean)) { if (/^BEGIN/.test(q)) this.snap = structuredClone(store.tables); else if (q === 'COMMIT') this.snap = null; else if (q === 'ROLLBACK') { store.tables = this.snap; this.snap = null; } else if (/^CREATE TABLE/.test(q)) create(q); else if (!/^(PRAGMA|CREATE (UNIQUE )?INDEX)/.test(q)) throw new Error('SQL: ' + q); } }
  prepare(q) { let f = cache.get(q); if (!f) cache.set(q, f = parse(q)); return { all: (...p) => f(p), get: (...p) => f(p)[0], run: (...p) => f(p) }; }
}
