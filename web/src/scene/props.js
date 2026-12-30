import * as THREE from 'three';

// Расстановка отсканированных моделей (Poly Haven, CC0). Планировка гаража и двора своя.
const PI = Math.PI, L = PI / 2, R = -PI / 2;
const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(), j = k => (rnd() - .5) * 2 * k;

function garageList() {
  const a = [], put = (n, x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => a.push([n, x, y, z, ry, s, rx, rz]);
  // стеллажи с химией у левой стены
  const shelf = [.445, .925, 1.425], racks = [-5.62, -4.66, -3.7];
  racks.forEach(z => put('worn_metal_rack', -5.27, 0, z, L));
  const row = (z, y, items) => items.forEach(([n, dz, dx = 0, ry = 0, s = 1]) => put(n, -5.27 + dx, y, z + dz, L + ry + j(.18), s));
  row(racks[0], shelf[0], [['metal_jerrycan', -.24, 0, .1], ['metal_jerrycan', .17, .05, -.2]]); row(racks[0], shelf[1], [['cardboard_box_01', -.05, 0, .1]]); row(racks[0], shelf[2], [['oil_tin', -.33], ['oil_tin', -.17, .03], ['oil_tin', .0, -.02], ['oil_tin', .16], ['oil_tin', .31, .04]]); row(racks[0], 1.905, [['plastic_crate_03', .02]]);
  row(racks[1], shelf[0], [['plastic_crate_03', -.18, 0, .05], ['multi_cleaner_5_litre', .27, .06]]); row(racks[1], shelf[1], [['multi_cleaner_5_litre', -.31, .1], ['multi_cleaner_5_litre', -.07, .08], ['multi_cleaner_5_litre', .17, .1], ['multi_cleaner_bottle', .35, .12]]); row(racks[1], shelf[2], [['all_purpose_cleaner', -.33, .1], ['all_purpose_cleaner', -.15, .08], ['all_purpose_cleaner', .02, .11], ['multi_cleaner_bottle', .19, .1], ['multi_cleaner_bottle', .3, .13], ['multi_cleaner_bottle', .24, -.05]]);
  row(racks[2], shelf[0], [['metal_toolbox', -.12, .02, .08, 1.1], ['oil_tin', .3, .05]]); row(racks[2], shelf[1], [['spray', -.33, .1], ['spray_dirty', -.24, .12], ['spray', -.15, .08], ['spray_dirty', -.05, .12], ['lubricant_spray', .05, .1, 0, 1.25], ['lubricant_spray', .15, .12, 0, 1.25], ['metal_jerrycan', .3, -.06, 1.3, .8]]); row(racks[2], shelf[2], [['cardboard_box_01', .12, 0, -.1, .92], ['spray', -.3, .1], ['spray_dirty', -.22, .13]]);
  // угол у ворот
  put('Barrel_01', -5.2, .01, -6.52, .4); put('barrel_03', -4.55, 0, -6.42, 2.1);
  // под вывеской: мойка высокого давления и шины
  put('portable_generator', -5.12, 0, -2.35, L + .12, 1.05);
  for (let i = 0; i < 4; i++) put('old_tyre', -5.2 + j(.03), .09 + i * .155, 1.35 + j(.03), j(3), 1, L); for (let i = 0; i < 2; i++) put('old_tyre', -4.98 + j(.03), .09 + i * .155, 2.02 + j(.03), j(3), 1, L);
  put('old_tyre', -5.4, .3, .72, L, 1, -.2); put('rusted_wheel_rim_01', -5.2, .63, 1.35, .6, 1, L);
  put('korean_fire_extinguisher_01', -5.36, 0, 2.55, L); put('power_box_01', -5.55, 1.75, 2.52, L, 1.25);
  // верстак
  put('metal_office_desk', -5.1, 0, 4.15, L); const t = .79;
  put('bench_vice_01', -4.78, t + .09, 3.42, L + .2); put('Drill_01', -5.0, t + .025, 3.95, .7, 1.1, L); put('pipe_wrench', -4.85, t + .02, 4.24, 0, 1, L, .5); put('metal_toolbox', -5.25, t, 4.72, L - .15); put('oil_tin', -5.38, t, 3.5, 1.1); put('lubricant_spray', -5.36, t, 3.7, .4, 1.25); put('spray_dirty', -5.38, t, 3.86, .4); put('spray', -5.3, t, 4.26, .4); put('spray', -5.36, t, 4.36, 2);
  put('tool_cart', -5.0, 0, 6.15, L + .06); put('metal_tool_chest', -5.02, .9, 6.2, L + .1, .95);
  put('ladder_sectioned_01', -5.42, .02, 7.4, L, 1.12, -.12); put('metal_trash_can', -5.05, 0, 8.3, 1.9);
  for (let i = 0; i < 3; i++) put('plastic_container', -5.12, i * .3, 9.25, L + j(.05));
  // правая стена
  put('barrel_03', 6.15, 0, -5.9, 1.2); put('barrel_03', 5.98, 0, -5.12, .2); put('Barrel_01', 6.2, .01, -4.42, 2.6); put('metal_jerrycan', 5.62, 0, -4.5, .5);
  for (let i = 0; i < 5; i++) put('old_tyre', 6.2 + j(.03), .09 + i * .155, -3.55 + j(.03), j(3), 1, L); for (let i = 0; i < 3; i++) put('old_tyre', 6.12 + j(.03), .09 + i * .155, -2.84 + j(.03), j(3), 1, L);
  put('worn_metal_rack', 6.27, 0, -1.6, R); for (const [n, y, dz, ry] of [['rusted_wheel_rim_01', shelf[0] + .08, -.22, 0], ['rusted_wheel_rim_01', shelf[0] + .08, .22, 1]]) put(n, 6.25, y, -1.6 + dz, ry, 1, L); put('plastic_crate_03', 6.25, shelf[1], -1.75, R); put('metal_toolbox', 6.25, shelf[1], -1.32, R, .85); put('cardboard_box_01', 6.27, shelf[2], -1.6, R + .1);
  put('tool_cart', 6.08, 0, .15, R - .05); put('metal_tool_chest', 6.1, .9, .2, R, 1); put('korean_fire_extinguisher_01', 6.4, 0, 1.15, R);
  put('cardboard_box_01', 6.2, .01, 2.0, R + .1, 1.25); put('cardboard_box_01', 6.1, .01, 2.72, R - .25, 1.15); put('cardboard_box_01', 6.18, .435, 2.2, R + .4, 1.05); put('plastic_container', 6.12, 0, 3.75, R); put('plastic_container', 6.14, .3, 3.72, R + .06);
  put('power_box_01', 6.57, 1.7, .95, R, 1.2); put('ladder_sectioned_01', 6.42, .02, 5.1, R, 1.12, -.12); put('metal_trash_can', 6.1, 0, 6.1, .3);
  // передняя стена: её видно, когда гость крутит камеру
  for (const x of [-3.6, -2.64, 2.6, 3.56]) put('worn_metal_rack', x, 0, 11.52, PI); put('metal_office_desk', .1, 0, 11.3, PI); put('metal_toolbox', .5, t, 11.4, PI + .2); put('metal_tool_chest', -.4, t, 11.45, PI);
  for (const [x, k] of [[-3.6, 0], [-2.64, 1], [2.6, 1], [3.56, 0]]) for (const y of shelf) if (rnd() > .5 || k) put('cardboard_box_01', x + j(.08), y, 11.5, PI + j(.2), .95); else { put('metal_jerrycan', x - .2, y, 11.5, PI + j(.3)); put('multi_cleaner_5_litre', x + .2, y, 11.45, PI + j(.3)); }
  for (let i = 0; i < 4; i++) put('old_tyre', 5.4 + j(.03), .09 + i * .155, 11.2 + j(.03), j(3), 1, L); put('Barrel_01', -5.1, .01, 11.3, 1); put('barrel_03', 6.1, 0, 10.6, 1);
  // под потолком: вентиляция, лампы
  for (let i = 0; i < 9; i++) put('duct', 5.55, 3.5, -6.2 + i * 1.99, 0, 1.4); put('duct_fan', 5.55, 3.5, 11.75, 0, 1.4, 0, 0); put('duct_fan', 5.55, 3.5, -6.28, PI, 1.4);
  for (const [x, z] of LAMPS) put('hanging_industrial_lamp', x, 4.25, z, j(1), 1);
  for (const [x, z] of TUBES) put('mounted_fluorescent_lights', x, 3.62, z, L, 1.9);
  return a;
}
export const LAMPS = [[-4.55, -4.7], [-4.45, 1.0], [-4.5, 4.3], [5.0, -4.2], [5.1, .9]];
export const TUBES = []; for (const x of [-1.15, 1.15]) for (const z of [-3.6, -1.6, .4, 2.4]) TUBES.push([x, z]);

export const YARD_LAMPS = [[-8.6, -14.6], [5.9, -15.4], [-13.4, -21.2]];
function yardList() {
  const a = [], put = (n, x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => a.push([n, x, y, z, ry, s, rx, rz]);
  put('factory', -24.5, 0, -27, 0, 1.06); put('flats', 9.2, 0, -28.5, -.16, 1.1); put('modular_fire_escape', 16.6, 4.4, -28.9, -.16, 1);
  // забор слева и справа
  for (let i = 0; i < 9; i++) put('fence', -17.6 + i * .12, 0, -8.6 - i * 1.95, L); for (let i = 0; i < 6; i++) put('fence', 13.2 + i * .1, 0, -10 - i * 1.95, L + .04);
  for (const [x, z, r] of [[-4.6, -11.3, .1], [-6.25, -11.55, -.12], [-7.95, -11.35, .06], [4.3, -12.2, -.2], [5.95, -11.8, .1], [7.6, -11.95, -.08], [-10.9, -23.6, .5]]) put('concrete_road_barrier_02', x, 0, z, r);
  put('covered_car', -10.6, 0, -18.7, .42, 1.05); put('covered_car', 9.9, 0, -18.1, -1.25, 1.02);
  for (const [x, z] of YARD_LAMPS) put('street_lamp_01', x, 0, z, j(1), 1.55);
  put('pole', -15.6, 0, -23, .3, 1.15); put('pole', 3.4, 0, -24.4, .1, 1.15); put('pole', 24.5, 0, -22, -.2, 1.15);
  put('utility_box_02', 7.3, 0, -26.6, -.16, 1.2); put('trash_rust', 6.1, 0, -25.9, .6, 1.1); put('trash_rust', -14.9, 0, -25.9, 2, 1.1); put('trash_rust', -7.0, 0, -25.8, 1, 1.1); put('barrel', 0, -50, 0);
  for (const [x, y, z] of [[11.6, 3.3, -28.7], [15.1, 6.6, -29.2], [-12.2, 4.4, -26.55], [-3.5, 7.7, -26.55]]) put('aircon', x, y, z, x > 0 ? -.16 : 0, 1);
  return a.filter(q => q[0] !== 'barrel');
}

const dummy = new THREE.Object3D(); dummy.rotation.order = 'YXZ';
/** Одинаковые предметы рисуются за один вызов */
function scatter(gltf, list, o) {
  const g = new THREE.Group(), lib = {}; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse(m => { if (m.isMesh) { let n = m; while (n.parent && n.parent !== gltf.scene) n = n.parent; (lib[n.name] ??= []).push(m); } });
  const by = {}; for (const p of list) (by[p[0]] ??= []).push(p);
  for (const [n, ps] of Object.entries(by)) for (const m of lib[n] ?? (console.warn('нет модели', n), [])) {
    const I = new THREE.InstancedMesh(m.geometry, m.material, ps.length); ps.forEach(([, x, y, z, ry, s, rx, rz], i) => { dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); dummy.scale.setScalar(s); dummy.updateMatrix(); I.setMatrixAt(i, dummy.matrix.clone().multiply(m.matrixWorld)); });
    I.castShadow = o.shadow(n, m.material); I.receiveShadow = true; I.computeBoundingSphere(); I.matrixAutoUpdate = false; g.add(I);
  }
  return g;
}
const glow = (r, g, b, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b).multiplyScalar(k) });

export function placeModels(garage, yard, G, mobile) {
  const seen = new Set(), glass = new THREE.MeshStandardMaterial({ color: 0x0b1013, roughness: .12, metalness: .2, envMapIntensity: .35 }), bulbs = { warm: G.M.warm, tube: G.M.tube };
  const tune = (gltf, env, fix) => gltf.scene.traverse(m => {
    if (!m.isMesh) return; const x = m.material; if (fix(m, x.name)) return; if (seen.has(x)) return; seen.add(x); x.envMapIntensity = env; for (const k of ['map', 'normalMap', 'roughnessMap']) if (x[k]) x[k].anisotropy = mobile ? 2 : 6;
  });
  tune(garage, .85, (m, n) => { if (n === 'hanging_industrial_lamp_glass') return m.material = bulbs.warm; if (n === 'mounted_fluorescent_lights_glass') return m.material = bulbs.tube; });
  const lit = [glow(1, .56, .24, 1.35), glow(1, .66, .36, .8)];
  tune(yard, .16, (m, n) => { if (/:lit$/.test(n)) return m.material = lit[n.includes('factory') ? 0 : 1]; if (/_glass$|windows_glass$/.test(n) && !n.startsWith('street')) return m.material = glass; if (n === 'street_lamp_01_glass' || n === 'street_lamp_01_bulb') return m.material = G.M.sodium; });
  const small = /spray|bottle|cleaner|oil_tin|Drill|wrench|lubricant/;
  const inn = scatter(garage, garageList(), { shadow: (n, m) => !m.isMeshBasicMaterial && !small.test(n) }), out = scatter(yard, yardList(), { shadow: () => false });
  G.root.add(inn); G.out.add(out); return { inn, out };
}
/** На телефоне текстуры вдвое меньше: память видеочипа там быстро кончается */
export async function shrink(gltf, max) {
  const T = new Set(); gltf.scene.traverse(m => { if (m.isMesh) for (const v of Object.values(m.material)) if (v?.isTexture) T.add(v); });
  await Promise.all([...T].map(async t => { const i = t.image; if (!i || Math.max(i.width, i.height) <= max) return; const k = max / Math.max(i.width, i.height); t.image = await createImageBitmap(i, { resizeWidth: i.width * k | 0, resizeHeight: i.height * k | 0, resizeQuality: 'high' }); i.close?.(); t.needsUpdate = true; }));
}
