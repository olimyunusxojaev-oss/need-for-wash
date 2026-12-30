import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Сиденья: два спортивных кресла спереди и диван на двоих сзади. Форма считается по профилю и поперечному сечению, метры в системе машины.
const V = (x, y, z) => new THREE.Vector3(x, y, z), ss = (t, a, b) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); };
const line = p => new THREE.CatmullRomCurve3(p.map(([z, y]) => V(0, y, z)), false, 'centripetal');
/** Плавная таблица: [[t, значение], ...] */
const table = p => t => { let i = 0; while (i < p.length - 2 && t > p[i + 1][0]) i++; const [a, x] = p[i], [b, y] = p[i + 1]; return x + (y - x) * ss(t, a, b); };
/** Точки сечения с равным шагом по длине: x в долях полуширины, n в долях высоты валика */
const section = p => { const c = new THREE.CatmullRomCurve3(p.map(([x, n]) => V(x, n * .42, 0)), false, 'centripetal'); return t => { const q = c.getPointAt(Math.min(1, Math.abs(t))); return [Math.sign(t) * q.x, q.y / .42]; }; };

function surface(at, nu, nv) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu * 2 - 1, v = j / nv; pos.push(...at(u, v).toArray()); uv.push(i / nu, 1 - v); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Нормаль поверхности наружу, к пассажиру */
const normalAt = (at, u, v) => { const e = .004, a = at(Math.min(.98, u + e), v).sub(at(u - e, v)), b = at(u, Math.min(1, v + e)).sub(at(u, Math.max(0, v - e))); return a.cross(b).normalize(); };

/** Лента ремня по поверхности: путь задан точками (u, v) */
function strap(at, path, width, lift, n = 44) {
  const c = new THREE.CatmullRomCurve3(path.map(([u, v, h = 0]) => V(u, v, h)), false, 'centripetal'), P = [], N = [];
  for (let i = 0; i <= n; i++) { const q = c.getPoint(i / n), nn = normalAt(at, q.x, q.y); P.push(at(q.x, q.y).addScaledVector(nn, lift + q.z)); N.push(nn); }
  // натянутый ремень не повторяет каждую ямку
  for (let k = 0; k < 10; k++) for (let i = 1; i < n; i++) { const m = P[i - 1].clone().add(P[i + 1]).multiplyScalar(.5), d = m.sub(P[i]); if (d.dot(N[i]) > 0) P[i].addScaledVector(d, .6); else P[i].addScaledVector(d.addScaledVector(N[i], -d.dot(N[i])), .5); }
  const pos = [], uv = [], idx = []; let L = 0;
  for (let i = 0; i <= n; i++) { const t = P[Math.min(n, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize(), side = N[i].clone().cross(t).normalize(); if (i) L += P[i].distanceTo(P[i - 1]); for (let k = 0; k <= 4; k++) { const s = k / 2 - 1; pos.push(...P[i].clone().addScaledVector(side, s * width / 2).addScaledVector(N[i], -.0035 * s * s).toArray()); uv.push(k / 4, L / (width * 4)); } }
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const a = i * 5 + k; idx.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); g.userData = { P, N }; return g;
}
const rrect = (w, h, r, S = THREE.Shape) => { const s = new S(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; };
const plate = (w, h, r, d, hole) => { const s = rrect(w, h, r); if (hole) s.holes.push(rrect(...hole, THREE.Path)); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: Math.min(.002, d), bevelThickness: Math.min(.002, d), bevelSegments: 3, curveSegments: 8 }); };
const place = (g, p, n, up = V(0, 1, 0), spin = 0) => { const z = n.clone().normalize(), x = up.clone().cross(z).normalize(), y = z.clone().cross(x), m = new THREE.Matrix4().makeBasis(x, y, z); if (spin) m.multiply(new THREE.Matrix4().makeRotationZ(spin)); return g.applyMatrix4(m.setPosition(p)); };
const flat = l => mergeGeometries(l.map(g => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }));

function bucket() {
  const spine = line([[.285, .335], [.318, .385], [.285, .438], [.18, .436], [.05, .402], [-.08, .368], [-.19, .358], [-.268, .405], [-.298, .50], [-.312, .62], [-.332, .75], [-.352, .87], [-.362, .97], [-.366, 1.05], [-.388, 1.108], [-.425, 1.112]]);
  const w = table([[0, .205], [.1, .232], [.38, .238], [.52, .222], [.70, .268], [.80, .232], [.88, .165], [.96, .152], [1, .135]]), b = table([[0, .012], [.08, .05], [.3, .085], [.42, .13], [.56, .135], [.70, .105], [.82, .06], [.92, .062], [1, .012]]);
  const sec = section([[0, 0], [.3, .015], [.52, .10], [.70, .50], [.82, .88], [.92, 1], [1.02, .86], [1.07, .5], [1.08, .12]]);
  const frame = v => { const p = spine.getPointAt(v), t = spine.getTangentAt(v); return [p, V(0, -t.z, t.y)]; };
  // нормаль профиля смотрит на сидящего: вверх у подушки, вперёд у спинки
  const at = (u, v) => { const [p, n] = frame(v), [x, h] = sec(u); return p.clone().add(V(x * w(v), 0, 0)).addScaledVector(n, h * b(v)); };
  const back = section([[0, -1], [.45, -1], [.78, -.86], [.98, -.45], [1.09, .1], [1.105, .55], [1.075, .72]]);
  const shellAt = (u, v) => { const k = .012 + v * .976, [p, n] = frame(k), [x, h] = back(u), t = .052 * ss(v, -.12, .1) * (1 - .5 * ss(v, .9, 1)); return p.clone().add(V(x * w(k) + Math.sign(u) * .003 * Math.abs(u), 0, 0)).addScaledVector(n, h < 0 ? h * t : h * b(k)); };
  const pad = surface(at, 56, 120), shell = surface(shellAt, 40, 90); shell.setIndex([...shell.index.array].map((_, i, a) => a[i - i % 3 + [0, 2, 1][i % 3]])); shell.computeVertexNormals(); const suv = shell.attributes.uv; for (let i = 0; i < suv.count; i++) suv.setXY(i, suv.getX(i) * 5, suv.getY(i) * 9);
  // ремни: плечевые из прорезей, поясные из-под валиков, нижний между ног
  const hub = [0, .385], belts = [], metal = [], dark = [];
  for (const s of [-1, 1]) {
    const sh = strap(at, [[s * .30, .795, -.012], [s * .29, .765, .004], [s * .27, .68], [s * .21, .56], [s * .11, .45], [s * .035, hub[1] + .02, .006]], .05, .008), lap = strap(at, [[s * .99, .335], [s * .84, .345], [s * .55, .365], [s * .28, .38], [s * .06, hub[1], .006]], .048, .008, 30); belts.push(sh, lap);
    const { P, N } = sh.userData; for (const i of [25, 27]) metal.push(place(plate(.062, .012, .004, .003), P[i].clone().addScaledVector(N[i], .001), N[i], P[i].clone().sub(P[i + 1]))); metal.push(place(plate(.064, .036, .006, .002, [.05, .02, .003]), P[26].clone().addScaledVector(N[26], .0005), N[26], P[26].clone().sub(P[27])));
    const q = [s * .30, .80], n = normalAt(at, ...q), p = at(...q); dark.push(place(plate(.078, .034, .012, .001), p.clone().addScaledVector(n, .0015), n)); metal.push(place(plate(.094, .05, .02, .005, [.074, .03, .013]), p.clone().addScaledVector(n, .001), n));
  }
  belts.push(strap(at, [[0, .13, -.004], [0, .2], [0, .29], [0, hub[1] - .015, .006]], .046, .008, 20));
  const hn = normalAt(at, ...hub), hp = at(...hub).addScaledVector(hn, .012), lathe = new THREE.LatheGeometry([[0, .018], [.012, .018], [.014, .0165], [.022, .0165], [.0245, .0155], [.031, .013], [.034, .009], [.034, 0]].map(p => new THREE.Vector2(...p)), 40).rotateX(Math.PI / 2); metal.push(place(lathe, hp, hn)); dark.push(place(plate(.034, .006, .002, .0015), hp.clone().addScaledVector(hn, .0178), hn, undefined, .7));
  // крепление: боковые пластины с облегчением и салазки
  for (const s of [-1, 1]) {
    const m = new THREE.Shape(); m.moveTo(-.2, -.075); m.lineTo(.2, -.075); m.quadraticCurveTo(.215, -.07, .205, -.05); m.lineTo(.17, .085); m.quadraticCurveTo(.16, .10, .14, .10); m.lineTo(-.13, .075); m.quadraticCurveTo(-.155, .072, -.165, .055); m.lineTo(-.215, -.055); m.quadraticCurveTo(-.215, -.075, -.2, -.075);
    for (const [x, r] of [[-.09, .028], [0, .032], [.095, .035]]) { const h = new THREE.Path(); h.absarc(x, .003, r, 0, Math.PI * 2, true); m.holes.push(h); }
    const g = new THREE.ExtrudeGeometry(m, { depth: .004, bevelEnabled: true, bevelSize: .001, bevelThickness: .001, bevelSegments: 2, curveSegments: 20 }).rotateY(-Math.PI / 2); g.translate(s * .205, .315, .04); dark.push(g);
    const r = plate(.03, .022, .004, .5).translate(s * .205, .228, -.21); metal.push(r);
    for (const z of [-.12, .2]) metal.push(new THREE.CylinderGeometry(.009, .009, .008, 6).rotateZ(Math.PI / 2).translate(s * .213, .262, z));
  }
  return { pad, shell, belts: flat(belts), metal: flat(metal), dark: flat(dark) };
}

function bench() {
  const spine = line([[-.752, .455], [-.735, .50], [-.755, .553], [-.83, .566], [-.92, .552], [-.985, .558], [-1.022, .612], [-1.062, .70], [-1.112, .80], [-1.158, .89], [-1.20, .945], [-1.25, .95]]);
  const sec = section([[0, 0], [.9, 0], [.965, -.12], [1.0, -.6], [1.0, -1.6]]), frame = v => { const p = spine.getPointAt(v), t = spine.getTangentAt(v); return [p, V(0, -t.z, t.y)]; };
  const at = (u, v) => { const [p, n] = frame(v), [x, h] = sec(u), c = Math.abs(((Math.abs(x) * .5 + .5) * 2 % 1) - .5) * 2, edge = Math.min(1, ss(v, 0, .12), 1 - ss(v, .88, 1)); return p.clone().add(V(x * (.57 - .07 * ss(v, .55, .9)), 0, 0)).addScaledVector(n, h * .05 + (.036 * ss(c, .5, .95) - .015 * Math.exp(-((x / .02) ** 2))) * edge); };
  const pad = surface(at, 96, 80), heads = [], posts = [];
  for (const s of [-1, 1]) { const g = new THREE.SphereGeometry(1, 40, 28), p = g.attributes.position, e = .55, f = t => Math.sign(t) * Math.abs(t) ** e; for (let i = 0; i < p.count; i++) p.setXYZ(i, f(p.getX(i)) * .108, f(p.getY(i)) * .052, f(p.getZ(i)) * .034); const q = g.attributes.uv; for (let i = 0; i < q.count; i++) q.setXY(i, .02 + .06 * q.getX(i), q.getY(i) * .2); g.computeVertexNormals(); g.rotateX(-.42).translate(s * .25, 1.004, -1.222); heads.push(g); for (const k of [-1, 1]) posts.push(new THREE.CylinderGeometry(.005, .005, .09, 12).rotateX(-.42).translate(s * .25 + k * .045, .95, -1.198)); }
  return { pad, heads: flat(heads), posts: flat(posts) };
}

export function buildSeats(TL, aniso, inject) {
  const tex = (n, srgb, rep) => { const t = TL.load(`/assets/${n}.webp`); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }, D = THREE.DoubleSide, P = o => new THREE.MeshPhysicalMaterial({ side: D, ...o }), I = m => inject(m, { interior: true });
  const cloth = k => { const orm = tex(`seat_${k}_orm`); return I(P({ map: tex(`seat_${k}_c`, true), normalMap: tex(`seat_${k}_n`), roughnessMap: orm, aoMap: orm, metalness: 0, sheen: .55, sheenRoughness: .55, sheenColor: new THREE.Color(0x5a1a16), normalScale: new THREE.Vector2(1.1, 1.1) })); };
  const M = { front: cloth('front'), rear: cloth('rear'), shell: I(P({ map: tex('shell_c', true, true), metalness: .2, roughness: .55, clearcoat: .55, clearcoatRoughness: .22 })), belt: I(P({ map: tex('belt_c', true, true), normalMap: tex('belt_n', false, true), color: new THREE.Color(2.6, 2.6, 2.6), roughness: .72 })), metal: I(P({ color: 0xc9cdd0, metalness: 1, roughness: .28 })), dark: I(P({ color: 0x0b0c0e, metalness: .5, roughness: .5 })) };
  const g = new THREE.Group(), add = (geo, m, x = 0) => { const e = new THREE.Mesh(geo, m); e.position.x = x; e.castShadow = e.receiveShadow = true; g.add(e); }, f = bucket(), r = bench();
  for (const x of [.415, -.415]) { add(f.pad, M.front, x); add(f.shell, M.shell, x); add(f.belts, M.belt, x); add(f.metal, M.metal, x); add(f.dark, M.dark, x); }
  add(r.pad, M.rear); add(r.heads, M.rear); add(r.posts, M.metal); g.name = 'seats'; return g;
}
