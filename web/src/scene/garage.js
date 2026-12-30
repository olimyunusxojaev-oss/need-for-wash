import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const SUN = new THREE.Vector3(0.42, 0.19, -0.88).normalize();
export const BACK_Z = -7;
const rnd = (() => { let s = 21; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
const tex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// Вывеска на кирпиче: краска по трафарету, стёртая водой и временем
function wallName() {
  return canvas(2048, 1024, (g, w, h) => {
    const F = '"Sofia Sans Extra Condensed Variable"'; g.textBaseline = 'alphabetic'; g.fillStyle = '#e9ebe2';
    const line = (t, px, x, y, max) => { g.font = `italic 900 ${px}px ${F}`; g.letterSpacing = `${-px * .02}px`; const k = max / g.measureText(t).width; g.save(); g.translate(x, y); g.scale(k, k); g.fillText(t, 0, 0); g.restore(); };
    line('NEED FOR', 300, 150, 262, 800); line('WASH', 900, 90, 900, 1780);
    g.fillStyle = '#e2431a'; g.beginPath(); g.moveTo(1010, 262); g.lineTo(1050, 92); g.lineTo(1930, 92); g.lineTo(1890, 262); g.fill();
    // потёртости: крупные проплешины, строчки кладки, мелкая крошка
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
    for (let i = 0; i < 90; i++) { const x = rnd() * w, y = rnd() * h, r = 20 + rnd() * 120, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(0,0,0,${.12 + rnd() * .4})`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
    g.fillStyle = '#000'; for (let i = 0; i < 9000; i++) { g.globalAlpha = .3 + rnd() * .7; const r = rnd() ** 3 * 7 + .6; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, r * (1 + rnd()), r, rnd() * 3, 0, 7); g.fill(); }
    for (let i = 0; i < 60; i++) { const x = rnd() * w; g.globalAlpha = .1 + rnd() * .3; g.fillRect(x, h * (.3 + rnd() * .5), 2 + rnd() * 7, 60 + rnd() * 340); }
  });
}
const NOISE = `float gh(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}float gn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(gh(i),gh(i+vec3(1,0,0)),f.x),mix(gh(i+vec3(0,1,0)),gh(i+vec3(1,1,0)),f.x),f.y),mix(mix(gh(i+vec3(0,0,1)),gh(i+vec3(1,0,1)),f.x),mix(gh(i+vec3(0,1,1)),gh(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
// Грязь и потёки: крупные пятна, подтёки сверху вниз, тёмный низ и углы под потолком. Убирает повтор плитки
function grime(m, k) {
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGw=(modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vGw;${NOISE}`).replace('#include <map_fragment>', `#include <map_fragment>
      {float a=gn(vGw*.55)*.6+gn(vGw*1.7+9.)*.4;float st=gn(vec3(vGw.x*6.,vGw.y*.35,vGw.z*6.))*gn(vec3(vGw.x*1.3,vGw.y*.2+4.,vGw.z*1.3));float low=1.-smoothstep(0.,.9,vGw.y+a*.5);float top=smoothstep(3.2,4.4,vGw.y);
      float g=clamp(smoothstep(.35,.85,a)*.55+smoothstep(.22,.55,st)*.6+low*.65+top*.45,0.,1.)*${k.toFixed(2)};diffuseColor.rgb*=mix(vec3(1.),vec3(.20,.17,.145),g);diffuseColor.rgb*=.78+.44*gn(vGw*.23+2.);}`);
  }; m.customProgramCacheKey = () => 'grime' + k; return m;
}

export function buildGarage(loader, aniso) {
  const root = new THREE.Group();
  const T = (n, s) => { const t = loader.load(`/assets/${n}_${s}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (s === 'c') t.colorSpace = THREE.SRGBColorSpace; return t; };
  const pbr = (n, o = {}) => { const orm = T(n, 'orm'); return new THREE.MeshStandardMaterial({ map: T(n, 'c'), normalMap: T(n, 'n'), aoMap: orm, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, ...o }); };
  const M = {
    floor: pbr('hangar', { color: 0xd6d2cc, normalScale: new THREE.Vector2(1.5, 1.5) }),
    concrete: grime(pbr('wall', { color: 0x9aa0a6 }), .55), tiles: grime(pbr('brick', { color: 0xb09a8e, normalScale: new THREE.Vector2(1.6, 1.6) }), .8), metal: grime(pbr('iron', { color: 0x8d8f90, normalScale: new THREE.Vector2(1.6, 1.6) }), .3),
    shutter: grime(pbr('shutter', { color: 0x8d9499, normalScale: new THREE.Vector2(1.4, 1.4) }), .7), rusty: grime(pbr('rusty', { color: 0xc9b3a6, normalScale: new THREE.Vector2(1.4, 1.4) }), .6),
    steel: new THREE.MeshStandardMaterial({ color: 0x8f959a, roughness: .34, metalness: .95 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: .55, metalness: .3 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: .82 }),
    coral: new THREE.MeshStandardMaterial({ color: 0xd63c14, roughness: .45, metalness: .1 }),
    tube: new THREE.MeshBasicMaterial({ color: new THREE.Color(.72, .95, 1).multiplyScalar(5) }),
    warm: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .5, .17).multiplyScalar(7) }),
    sodium: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .60, .26).multiplyScalar(9) }),
  };
  const bins = {};
  const put = (m, g, shadow = true) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); (bins[m + (shadow ? '' : '*')] ??= []).push(g); };
  // Короб с UV в метрах, чтобы рельеф был одного масштаба на всех стенах
  const box = (m, w, h, d, x, y, z, s = 2.4, ry = 0) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const X = p.getX(i) + x, Y = p.getY(i) + y, Z = p.getZ(i) + z; if (Math.abs(n.getY(i)) > .5) u.setXY(i, X / s, Z / s); else if (Math.abs(n.getX(i)) > .5) u.setXY(i, Z / s, Y / s); else u.setXY(i, X / s, Y / s); }
    if (ry) g.rotateY(ry); g.translate(x, y, z); put(m, g);
  };
  const cyl = (m, r, h, x, y, z, seg = 20, r2 = r, rx = 0, rz = 0) => { const g = new THREE.CylinderGeometry(r2, r, h, seg); g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); put(m, g); };
  const tor = (m, R, r, x, y, z, rx = Math.PI / 2) => { const g = new THREE.TorusGeometry(R, r, 12, 32); g.rotateX(rx); g.translate(x, y, z); put(m, g); };
  const hose = (m, pts, r) => put(m, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 60, r, 8));

  // стены и каркас
  box('tiles', .3, 3.3, 19, -5.75, 1.65, 2.5, 1.25); box('concrete', .34, 1.1, 19, -5.75, 3.85, 2.5, 4); box('steel', .36, .05, 19, -5.74, 3.3, 2.5);
  box('tiles', .3, 4.4, 19, 6.75, 2.2, 2.5, 1.25); box('concrete', 12.8, 4.4, .3, .5, 2.2, 12, 4);
  box('concrete', 12.8, .95, .5, .5, 3.92, BACK_Z, 4);
  for (const x of [-5.4, -1.95, 2.35, 6.4]) { box('concrete', .5, 3.5, .5, x, 1.75, BACK_Z); }
  for (const z of [-7, -3.4, .2, 3.8, 7.4, 11]) box('concrete', 12.6, .38, .34, .5, 4.05, z);
  box('metal', 12.8, .06, 19.4, .5, 4.4, 2.5, 1.8);
  box('shutter', 2.95, 1.55, .08, -3.67, 2.75, BACK_Z + .1, 1.9); box('shutter', 3.8, .34, .1, .2, 3.3, BACK_Z + .22, 1.9); box('shutter', 3.55, .5, .1, 4.4, 3.22, BACK_Z + .22, 1.9); box('dark', 3, .1, .14, -3.67, 1.96, BACK_Z + .1);
  // лотки и слив в полу
  box('dark', .34, .012, 9, -2.05, .004, .5); box('dark', .34, .012, 9, 2.05, .004, .5);
  for (const x of [-2.05, 2.05]) { for (let i = 0; i < 200; i++) box('metal', .3, .016, .014, x, .009, -4.48 + i * .045, .6); for (const q of [-.155, 0, .155]) box('metal', .016, .02, 9, x + q, .01, 0, .6); }
  // шланг мойки высокого давления лежит на полу, кабель и трубы идут по стене
  hose('rubber', [[-4.75, .3, -2.3], [-4.35, .06, -2.2], [-3.95, .02, -1.5], [-4.3, .02, -.7], [-4.75, .02, -.3], [-4.6, .02, .25], [-4.05, .02, .1], [-3.9, .02, -.7], [-4.3, .02, -1.15], [-4.7, .02, -.9]], .015);
  hose('rubber', [[-5.56, 2.05, 2.46], [-5.57, 2.6, 2.44], [-5.55, 3.1, 2.3], [-5.52, 3.22, 1], [-5.54, 3.12, -2], [-5.5, 3.24, -6]], .011); hose('rubber', [[-5.56, 2.05, 2.58], [-5.57, 2.7, 2.6], [-5.54, 3.16, 2.8], [-5.52, 3.2, 5], [-5.55, 3.1, 9]], .011);
  for (const x of [-5.38, -5.24]) cyl('steel', .032, 18.6, x, 3.82, 2.5, 12, .032, Math.PI / 2); cyl('steel', .032, 3.5, -5.5, 2.05, 8.9, 12); for (const z of [-5, -1, 3, 7]) box('steel', .34, .02, .04, -5.36, 3.865, z);

  for (const [k, gs] of Object.entries(bins)) { const m = new THREE.Mesh(mergeGeometries(gs), M[k.replace('*', '')]); m.castShadow = !k.endsWith('*'); m.receiveShadow = m.castShadow; m.matrixAutoUpdate = false; root.add(m); }

  // пол
  const fg = new THREE.PlaneGeometry(13, 19.4); fg.rotateX(-Math.PI / 2); fg.translate(.5, 0, 2.5);
  { const p = fg.attributes.position, u = fg.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 3.1 + .13, -p.getZ(i) / 3.1 + .31); }
  const floor = new THREE.Mesh(fg, M.floor); floor.receiveShadow = true; root.add(floor);

  const SW = 4.1, SH = 2.05, sy = 1.98, sz = -.2, bn = T('brick', 'n'); bn.repeat.set(-SW / 1.25, SH / 1.25); bn.offset.set((sz + SW / 2) / 1.25, (sy - SH / 2) / 1.25);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshStandardMaterial({ map: tex(wallName()), normalMap: bn, normalScale: new THREE.Vector2(1.5, 1.5), color: 0xb9b9b4, transparent: true, roughness: .82, envMapIntensity: .5, polygonOffset: true, polygonOffsetFactor: -4, depthWrite: false })); sign.rotation.y = Math.PI / 2; sign.position.set(-5.592, sy, sz); sign.receiveShadow = true; sign.renderOrder = 1; root.add(sign);

  // снаружи: мокрый двор, забор, контейнер, фонари и ночные панельки Чиланзара
  const out = new THREE.Group(); root.add(out); const add = (gs, m, sh = true) => { const x = new THREE.Mesh(mergeGeometries(gs.map(g => g.index ? g.toNonIndexed() : g)), m); x.receiveShadow = true; x.castShadow = sh; out.add(x); return x; };
  const tiled = (g, su, sv = su) => { g = g.toNonIndexed(); const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) Math.abs(n.getY(i)) > .5 ? u.setXY(i, p.getX(i) / su, p.getZ(i) / su) : Math.abs(n.getX(i)) > .5 ? u.setXY(i, p.getZ(i) / su, p.getY(i) / sv) : u.setXY(i, p.getX(i) / su, p.getY(i) / sv); return g; };
  const B = (w, h, d, x, y, z, s, ry = 0) => { const g = tiled(new THREE.BoxGeometry(w, h, d), s); if (ry) g.rotateY(ry); return g.translate(x, y, z); };
  const yg = new THREE.PlaneGeometry(90, 60, 1, 1); { const u = yg.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 22, u.getY(i) * 15); } yg.rotateX(-Math.PI / 2); yg.translate(0, -.02, -36.9);
  const ym = pbr('hangar', { color: 0x5d656c, normalScale: new THREE.Vector2(1.6, 1.6), envMapIntensity: .1 }); M.yard = ym; ym.onBeforeCompile = sh => { Object.assign(sh.uniforms, ym.userData.mirror); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uRM;varying vec4 vR;varying vec3 vGw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGw=(modelMatrix*vec4(position,1.)).xyz;vR=uRM*vec4(vGw,1.);'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tRefl;varying vec4 vR;varying vec3 vGw;${NOISE}float pud=0.;`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\npud=smoothstep(.52,.62,gn(vGw*vec3(.35,1.,.6))*.7+gn(vGw*1.3)*.3);roughnessFactor=mix(roughnessFactor*.75,.08,pud);diffuseColor.rgb*=mix(1.,.45,pud);').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,pud*.93));').replace('#include <opaque_fragment>', `{float nv=clamp(dot(normalize(vViewPosition),nonPerturbedNormal),0.,1.),f=.03+.97*pow(1.-nv,5.);vec2 ruv=vR.xy/max(vR.w,.001)+normal.xy*.012*(1.-pud*.7);vec3 rc=textureLod(tRefl,clamp(ruv,.002,.998),mix(5.,.8,pud)).rgb;rc/=1.+max(max(rc.r,rc.g),rc.b)*.3;outgoingLight/=1.+max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b)*.55;outgoingLight+=rc*f*mix(.22,.95,pud);}\n#include <opaque_fragment>`); }; add([yg], ym, false);
  // за фасадами стоят кирпичные корпуса: сбоку и через стекло не видно пустоты
  const dk = M.tiles.clone(); dk.onBeforeCompile = M.tiles.onBeforeCompile; dk.customProgramCacheKey = M.tiles.customProgramCacheKey; dk.envMapIntensity = .12; add([B(28.6, 12.9, 8, -10.19, 6.45, -31.62, 1.25), B(16.5, 13.9, 8, 0, 6.95, 0, 1.25).rotateY(-.16).translate(16.7, 0, -34)], dk, false);
  add([B(80, .14, 1.4, 0, .05, -25.7, 4), B(.3, 2.2, 22, -19.6, 1.08, -18, 4), B(46, 2.2, .3, 40, 1.08, -29, 4), B(20, 2.2, .3, -34.5, 1.08, -28, 4)], M.concrete, false);
  const wires = []; for (const dy of [0, .42]) for (const dx of [-.5, .5]) for (const [a, b] of [[[-44, 8.2, -21], [-15.6, 7.6, -23]], [[-15.6, 7.6, -23], [3.4, 7.6, -24.4]], [[3.4, 7.6, -24.4], [24.5, 7.6, -22]], [[24.5, 7.6, -22], [52, 8, -24]]]) { const m = a.map((v, i) => (v + b[i]) / 2); m[1] -= .8; wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, m, b].map(p => new THREE.Vector3(p[0], p[1] - dy * 2, p[2] + dx))), 24, .012, 5)); }
  add(wires, M.rubber, false);

  return { root, floor, out, M };
}

/** Окружение для отражений: софтбоксы и закатный проём, которые бегут по кузову */
export function buildEnvScene() {
  const s = new THREE.Scene(), add = (c, k, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, .6, 0); s.add(m); };
  s.add(new THREE.Mesh(new THREE.BoxGeometry(16, 9, 22), new THREE.MeshBasicMaterial({ color: 0x0b0c0f, side: THREE.BackSide })));
  add([1, .42, .16], 4.2, 11, 1.3, 1, .9, -8); add([1, .6, .42], 2.0, 11, 1.4, 1, 2.3, -8.1); add([.5, .5, .85], .9, 11, 1.4, 1, 3.7, -8.2);
  for (let k = 0; k < 4; k++) for (const x of [-1, 1]) add([.72, .94, 1], 15, 1.7, .16, x * .9, 3.7, 3.4 - k * 1.8);
  add([.6, .85, 1], 2.4, .5, 3.2, -6, 2, 3); add([.6, .85, 1], 1.6, .4, 3.2, 6.4, 2, 4.6); add([1, .55, .2], 6, .5, .5, -5.6, 3, 1.3); add([1, .55, .2], 6, .5, .5, -5.6, 3, -4.9); add([.8, .9, 1], 1.3, 7, .5, 0, 3.4, 9);
  add([.09, .08, .075], 1, 16, 22, 0, -.6, 0);
  return s;
}
