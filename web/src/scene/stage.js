import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { TexturePass } from 'three/addons/postprocessing/TexturePass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { buildGarage, buildEnvScene, SUN } from './garage.js';
import { buildCar, U } from './car.js';
import { placeModels, shrink, YARD_LAMPS } from './props.js';
import { bakeSky, nightDome, makeScatter, compositeMat, gradeShader, blit } from './atmosphere.js';
import { Particles, Smoke } from './fx.js';

const V = (...a) => new THREE.Vector3(...a), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2, seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1), smooth = (t, a, b) => { t = seg(t, a, b); return t * t * (3 - 2 * t); };

// Куда смотрит камера: у каждой услуги своё место на машине
export const SHOTS = {
  home: [[3.9, 1.02, 5.5], [-.05, .6, .1], 35], wash: [[4.9, 1.25, 1.7], [.1, .58, .0], 44], complex: [[4.6, 1.5, -1.9], [.1, .62, .0], 44], interior: [[-.08, 1.1, .62], [.03, .55, -.75], 73],
  polish: [[2.75, 1.32, 3.5], [.5, .74, .95], 33], engine: [[1.55, 1.75, 3.75], [0, .56, 1.25], 36], diag: [[-4.7, 2.0, 1.9], [0, .5, .2], 40], tyres: [[3.2, .72, 3.3], [1.0, .38, 1.5], 34], brakes: [[2.75, .52, 2.3], [.85, .35, 1.56], 28],
  body: [[4.4, 1.15, -3.3], [.2, .6, -.5], 38], optics: [[1.9, .72, 5.6], [.1, .55, 1.9], 36], suspension: [[3.8, .34, 4.1], [0, .78, .3], 38],
  booking: [[4.9, .85, 3.4], [0, .6, .1], 36], reviews: [[2.7, 1.4, 3.9], [-5.5, 1.62, -1.1], 44], gallery: [[-3.8, 1.25, -4.7], [0, .62, -.4], 38], contacts: [[2.9, 1.5, 4.1], [-.6, 2.0, -12], 46], chat: [[3.2, .9, 4.6], [.2, .62, .8], 32],
};

// Монтаж въезда, около 10 секунд: машина едет по улице, сворачивает во двор, влетает в бокс, её заносит. Потом камера 8 секунд подходит ближе.
// rel: точки заданы относительно машины, aim: взгляд идёт за машиной, slide: камера чуть отстаёт от машины.
const CUTS = [
  { a: [[-1.5, .62, -8.3], [0, .75, 0], 25], b: [[-.9, .46, -8.9], [0, .62, 0], 22], d: 3.9 + .9, head: 1, aim: true },
  { a: [[2.35, .42, 3.5], [.35, .5, .2], 36], b: [[1.95, .3, 2.5], [.45, .42, .4], 33], d: 1.75, head: 1, rel: true },
  { a: [[2.1, .42, 5.8], [.1, .7, -12], 30], b: [[1.7, .34, 4.9], [.15, .55, 0], 40], d: 2.35, head: 1 },
  { a: [[3.5, .24, -3.1], [.5, .42, -1.7], 38], b: [[3.15, .32, -.5], [.75, .42, -.2], 36], d: 2.2, head: .8, slide: true },
];

// Путь задней оси: улица, плавный левый поворот, прямая в бокс. Кривизна нарастает и спадает плавно, поэтому кузов и руль не дёргаются.
const BASE = 2.95, REAR = 1.39, LEAD = .9, ROLL = 4.6, DRIVE = 4.2; // LEAD: пока гаснет заставка, машина едет за кадром
const ROAD = (() => {
  const N = 400, ramp = .36, bend = u => { const q = Math.min(u, 1 - u) / ramp; return q >= 1 ? 1 : q * q * (3 - 2 * q); }, turn = 8.6, pts = [[0, 0, -Math.PI / 2, 0]]; let sum = 0; for (let i = 0; i < N; i++) sum += bend((i + .5) / N) / N;
  for (let i = 0; i < N; i++) { const c = bend((i + .5) / N) * Math.PI / 2 / sum, [x, z, a] = pts[i], m = a + c / N / 2; pts.push([x + Math.sin(m) / N, z + Math.cos(m) / N, a + c / N, bend((i + 1) / N) * Math.PI / 2 / sum]); }
  const L = turn / -pts[N][0], z1 = -14.6 - REAR, z0 = z1 - pts[N][1] * L, end = L - REAR - z1; // end: длина от начала поворота до места в боксе
  return { L, N, pts, turn, z0, z1, end };
})();
/** s: путь задней оси от начала поворота, метры. Возвращает центр машины, её курс и угол колёс */
function road(s) {
  let x, z, a, c = 0; if (s <= 0) [x, z, a] = [ROAD.turn - s, ROAD.z0, -Math.PI / 2]; else if (s >= ROAD.L) [x, z, a] = [0, ROAD.z1 + s - ROAD.L, 0];
  else { const q = s / ROAD.L * ROAD.N, i = Math.min(ROAD.N - 1, q | 0), k = q - i, A = ROAD.pts[i], B = ROAD.pts[i + 1], m = n => A[n] + (B[n] - A[n]) * k; x = ROAD.turn + m(0) * ROAD.L; z = ROAD.z0 + m(1) * ROAD.L; a = m(2); c = m(3) / ROAD.L; }
  return [x + Math.sin(a) * REAR, z + Math.cos(a) * REAR, a, c];
}
/** Путь по времени: спокойный въезд, притормозил в повороте, газ, затем торможение с заносом. Последние 17 м едет DRIVE секунд */
function rolled(t) {
  const T = ROLL, v0 = 5, v1 = 17 * 2.2 / DRIVE, from = -9.4, len = ROAD.end - 17 - from, u = t / T, u2 = u * u, u3 = u2 * u; if (t <= 0) return from + v0 * t; if (t >= T) return ROAD.end - 17 * (1 - clamp((t - T) / DRIVE, 0, 1)) ** 2.2;
  return from + (u3 - 2 * u2 + u) * T * v0 + (3 * u2 - 2 * u3) * len + (u3 - u2) * T * v1;
}
const softMin = (a, b, k = .55) => -Math.log(Math.exp(-k * a) + Math.exp(-k * b)) / k;
// Лампа, до которой точке слишком далеко или к которой она повёрнута спиной, не считается: картинка та же, видеокарте легче
{ const k = 'lights_fragment_begin', call = /RE_Direct\( directLight,/g; if (!THREE.ShaderChunk[k].includes('dot(geometryNormal,directLight.direction)')) THREE.ShaderChunk[k] = THREE.ShaderChunk[k].replace(call, 'if(directLight.visible&&dot(geometryNormal,directLight.direction)>-.12) $&'); }
const FACTORY = 0x061c78;
export async function createStage(canvas, onProgress = () => {}) {
  const mobile = matchMedia('(pointer:coarse)').matches || innerWidth < 760;
  const Q = mobile ? { px: 1.35, msaa: 2, part: 96, smoke: 110, steps: 11, refl: 384, shadow: 1024 } : { px: 1.5, msaa: 4, part: 200, smoke: 220, steps: 18, refl: 640, shadow: 2048 };
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace;
  let px = Math.min(devicePixelRatio, Q.px); r.setPixelRatio(px);
  const aniso = Math.min(8, r.capabilities.getMaxAnisotropy());
  const mgr = new THREE.LoadingManager(); mgr.onProgress = (_, a, b) => onProgress(a / b);
  const loaded = new Promise(res => { mgr.onLoad = res; });
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, .04, 600); cam.layers.enable(1);
  const TL = new THREE.TextureLoader(mgr), night = TL.load('/assets/sky.webp'); const G = buildGarage(TL, aniso); scene.add(G.root);
  const GL = new GLTFLoader(mgr), [gltf, gar, yrd] = await Promise.all(['car', 'garage', 'yard'].map(n => GL.loadAsync(`/assets/${n}.glb`))); if (mobile) await Promise.all([shrink(gar, 512), shrink(yrd, 512)]); placeModels(gar, yrd, G, mobile); const C = buildCar(gltf, aniso, TL); scene.add(C.car); await loaded;

  const tSky = bakeSky(r), sky = nightDome(night, tSky); scene.add(sky);
  const pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromScene(buildEnvScene(), .012, .1, 100).texture; scene.environmentIntensity = .62;

  // свет
  const sun = new THREE.DirectionalLight(0xffcfa6, 2.3); sun.position.copy(SUN).multiplyScalar(18); sun.castShadow = true; sun.shadow.mapSize.setScalar(Q.shadow); Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -7, near: 1, far: 40 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; sun.shadow.radius = 2;
  const key = new THREE.SpotLight(0xb9e9ff, 62, 14, 1.0, .75, 1.7); key.position.set(.5, 3.6, 2.4); key.target.position.set(0, 0, .3); key.castShadow = true; key.shadow.mapSize.setScalar(1024); key.shadow.bias = -.0006; key.shadow.normalBias = .02; key.shadow.camera.near = .5;
  const w1 = new THREE.PointLight(0xffb478, 17, 10, 1.7), w2 = w1.clone(), w3 = w1.clone(); w3.position.set(5, 2.7, .7); w3.intensity = 12; w1.position.set(-4.3, 2.8, 2.3); w2.position.set(-4.5, 2.8, -4.7);
  const yardL = YARD_LAMPS.map(([x, z]) => [x, 5.2, z, 105]).map(([x, y, z, k]) => { const l = new THREE.PointLight(0xffb574, k, 34, 1.6); l.position.set(x, y, z); return l; });
  const hemi = new THREE.HemisphereLight(0x9fbcc4, 0x34302b, .8), front = new THREE.PointLight(0xd3ecf0, 9, 14, 1.7); front.position.set(3.2, 2.9, 6.4);
  const beam = new THREE.SpotLight(0xdcefff, 0, 14, .5, .6, 1.4); beam.position.set(0, .6, 2.3); beam.target.position.set(0, .1, 8);
  scene.add(...yardL, sun, sun.target, key, key.target, w1, w2, w3, hemi, front, beam, beam.target);

  // отражение в мокром полу: зеркальная камера + mip-уровни по шероховатости
  const refl = new THREE.WebGLRenderTarget(Q.refl, Q.refl, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), mcam = new THREE.PerspectiveCamera(), MU = { tRefl: { value: refl.texture }, uRM: { value: new THREE.Matrix4() }, uReflLod: { value: Math.log2(Q.refl) }, uWetF: { value: 0 }, uLiftF: { value: 0 }, uCar: { value: new THREE.Vector3() }, uSkid: { value: 0 }, uTime: U.uTime };
  G.M.yard.userData.mirror = { tRefl: MU.tRefl, uRM: MU.uRM }; G.M.yard.envMap = scene.environment; G.M.yard.envMapIntensity = .03; const yardG = G.out.children.find(m => m.material === G.M.yard); // лужи во дворе отражают то же зеркало, что и пол
  G.M.floor.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, MU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uRM;varying vec4 vR;varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;vR=uRM*vec4(vW,1.);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tRefl;uniform vec3 uCar;uniform float uReflLod,uWetF,uLiftF,uTime,uSkid;varying vec4 vR;varying vec3 vW;float fRough=1.;float pud=0.;float fh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float fn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(fh(i),fh(i+vec2(1,0)),f.x),mix(fh(i+vec2(0,1)),fh(i+vec2(1,1)),f.x),f.y);}float rip(vec2 p){return sin(p.x*17.+uTime*3.1+sin(p.y*9.+uTime))*sin(p.y*15.-uTime*2.7+sin(p.x*11.));}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nfloat near=1.-smoothstep(1.2,3.4,length(vW.xz*vec2(1.,.62)));
        float pn=fn(vW.xz*.55+3.)*.62+fn(vW.xz*1.6)*.26+fn(vW.xz*5.)*.12;pud=smoothstep(.55,.66,pn);float damp_=smoothstep(.40,.62,pn);diffuseColor.rgb*=.72+.62*fn(vW.xz*.3+7.);
        vec2 ln=abs(vec2(abs(vW.x)-1.72,vW.z-3.35));float line=(1.-smoothstep(.045,.055,ln.x))*step(abs(vW.z+.2),3.55);line=max(line,(1.-smoothstep(.045,.055,ln.y))*step(abs(vW.x),1.76));line*=smoothstep(.32,.62,fn(vW.xz*4.)*.6+fn(vW.xz*19.)*.4)*.75;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.36,.24),line*(1.-pud*.6));
        {float kz=1.-pow(clamp(-(vW.z+1.8)/17.,0.,1.),.4545),th=-.42*sin(3.14159*smoothstep(.42,1.,kz)),xr=-1.8*sin(th),tr=(1.-smoothstep(.07,.13,abs(abs(vW.x-xr)-.78*cos(th))))*step(vW.z,-1.75)*smoothstep(-7.,-5.4,vW.z)*step(vW.z,uCar.y-1.7);tr*=.45+.55*smoothstep(.3,.6,fn(vec2(vW.x*46.,vW.z*2.)));diffuseColor.rgb*=1.-tr*uSkid*.86;roughnessFactor=mix(roughnessFactor,.55,tr*uSkid);}
        roughnessFactor=mix(roughnessFactor,.30,damp_*.65);roughnessFactor=mix(roughnessFactor,.035,pud);diffuseColor.rgb*=mix(1.,.5,max(pud,damp_*.6));roughnessFactor=mix(roughnessFactor,.07,near*uWetF*.85);diffuseColor.rgb*=1.-near*uWetF*.4;fRough=roughnessFactor;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,pud*.95));`)
      .replace('#include <opaque_fragment>', `{vec2 u=vR.xy/vR.w;vec3 wn=inverseTransformDirection(normal,viewMatrix);float still=1.-smoothstep(.05,.5,fRough);u+=wn.xz*mix(.12,.035,still)+rip(vW.xz)*.0016*uWetF;float f=.045+.955*pow(1.-max(dot(normal,normalize(vViewPosition)),0.),4.);vec3 rc=min(textureLod(tRefl,u,clamp(fRough*fRough*uReflLod*1.15,0.,uReflLod-2.)).rgb,vec3(12.));rc=rc/(1.+max(max(rc.r,rc.g),rc.b)*.32);
        vec2 cp=vW.xz-uCar.xy;float cc=cos(uCar.z),cs=sin(uCar.z);cp=mat2(cc,cs,-cs,cc)*cp;vec2 q=abs(cp)-vec2(.72,2.05);float d=length(max(q,0.))+min(max(q.x,q.y),0.);float ao=mix(smoothstep(-.35,.6,d),1.,clamp(uLiftF*.8,0.,.75));outgoingLight*=mix(.12,1.,ao);outgoingLight+=rc*f*mix(1.5,.32,smoothstep(.05,.8,fRough))*mix(.45,1.,ao);}\n#include <opaque_fragment>`);
  };

  // двухстоечный подъёмник: выезжает из пола, когда машина поднимается
  const jack = new THREE.Group(); for (const s of [-1, 1]) { const col = new THREE.Mesh(new THREE.BoxGeometry(.16, 1.5, .2), G.M.coral); col.position.set(s * 1.28, -.77, -.1); const pad = new THREE.Mesh(new THREE.BoxGeometry(.62, .06, 1.5), G.M.steel); pad.position.set(s * .98, .02, -.1); for (const m of [col, pad]) { m.castShadow = m.receiveShadow = true; jack.add(m); } } jack.visible = false; scene.add(jack);
  const P = new Particles(r, Q.part), S = new Smoke(Q.smoke); scene.add(P.mesh);
  const scat = makeScatter(tSky); scat.defines.STEPS = Q.steps; const comp = compositeMat();
  let rt, half, half2, outRT; const composer = new EffectComposer(r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
  const tp = new TexturePass(null), bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .34, .62, 1.15), grade = new ShaderPass(gradeShader); composer.addPass(tp); composer.addPass(bloom); composer.addPass(grade);
  let W = 1, H = 1;
  function resize() {
    W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; r.setPixelRatio(px); r.setSize(W, H, false); const w = Math.max(2, W * px | 0), h = Math.max(2, H * px | 0);
    for (const t of [rt, half, half2, outRT]) t?.dispose();
    rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: Q.msaa, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    const hw = w >> 1, hh = h >> 1, o = { type: THREE.HalfFloatType, depthBuffer: false }; half = new THREE.WebGLRenderTarget(hw, hh, o); half2 = new THREE.WebGLRenderTarget(hw, hh, o); outRT = new THREE.WebGLRenderTarget(w, h, o);
    composer.setPixelRatio(px); composer.setSize(W, H); scat.uniforms.tDepth.value = rt.depthTexture; Object.assign(comp.uniforms.tC, { value: rt.texture }); comp.uniforms.tD.value = rt.depthTexture; comp.uniforms.tF.value = half.texture; comp.uniforms.tS.value = half2.texture; comp.uniforms.uPx.value.set(1 / hw, 1 / hh);
    S.u.tDepth.value = rt.depthTexture; S.u.uRes.value.set(hw, hh); tp.map = outRT.texture; grade.uniforms.uAsp.value = W / H; cam.aspect = W / H;
  }
  addEventListener('resize', resize); resize();

  // камера
  const st = { shot: 'home', t: 0, dur: 1, from: null, to: null, svc: null, st: 0, yaw: 0, pitch: 0, ty: 0, tp: 0, lampOn: 1, exp: 1, intro: 0, lift: 0, panel: false, fade: 1, flash: 0, shake: 0, cuts: null, headForce: 0, drive: null, stop: 9, spin: null, manual: null, paint: null };
  const view = n => { const [p, t, f] = n === 'interior' && W / H < 1 ? [[-.14, 1.04, .46], [.36, .56, -.42], 62] : SHOTS[n]; return { p: V(...p), t: V(...t), f }; };
  const cur = { p: V(6.1, .55, 10.6), t: V(0, .7, 0), f: 27 };
  function path(a, b, k) {
    const c = V(0, .7, 0), A = a.p.clone().sub(c), B = b.p.clone().sub(c), aa = Math.atan2(A.x, A.z), ba = Math.atan2(B.x, B.z); let d = ba - aa; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
    const inA = Math.hypot(A.x, A.z) < 1.4, inB = Math.hypot(B.x, B.z) < 1.4; const kr = inB ? k ** 2.4 : inA ? 1 - (1 - k) ** 2.4 : k; const q = aa + d * k, R = lerp(Math.hypot(A.x, A.z), Math.hypot(B.x, B.z), kr) + (inA || inB ? 0 : Math.sin(Math.PI * k) * Math.abs(d) * .32);
    return { p: V(Math.sin(q) * R, lerp(A.y, B.y, k) + .7 + (inB || inA ? Math.sin(Math.PI * k) * .75 : 0), Math.cos(q) * R), t: a.t.clone().lerp(b.t, k), f: lerp(a.f, b.f, k), roll: Math.sin(Math.PI * k) * d * .07 };
  }
  function go(name, dur) { if (!SHOTS[name]) return; st.shot = name; st.from = { p: cur.p.clone(), t: cur.t.clone(), f: cur.f }; st.to = view(name); st.t = 0; st.ty = st.tp = 0; st.dur = dur ?? clamp(st.from.p.distanceTo(st.to.p) * .28, 1.0, 2.1); }
  function service(id) { if (st.svc === id) return; const prev = st.svc; st.svc = id; st.st = 0; st.stage2 = false; if (id === 'wash' || id === 'complex') { U.uWipe.value = U.uFoamWipe.value = -3.2; U.uDirt.value = .95; } if (id === 'interior') { U.uIn.value = 1; U.uFoamWipe.value = -3.2; } if (id === 'body') { U.uPaintWipe.value = -3.2; } if (prev === 'body') { if (st.paint != null) U.uPaint.value.set(st.paint); U.uPaintWipe.value = -3.2; } if (id === 'body') U.uPaintNew.value.set(st.paint ?? 0xe04a26); if (id) { st.manual = null; st.spin = null; } if (id === 'polish') { U.uSwirl.value = 1; } if (SHOTS[id]) go(id); else if (!id) go('home'); }

  // указатель: покрутить машину
  let drag = null; canvas.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!drag) return; const lim = st.shot === 'home' ? 3.2 : .7; st.ty = clamp(st.ty - (e.clientX - drag[0]) * .006, -lim, lim); st.tp = clamp(st.tp + (e.clientY - drag[1]) * .003, -.18, .5); drag = [e.clientX, e.clientY]; });
  for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, () => { drag = null; });

  const J = { mode: 0, spread: .13, speed: 11, life: .75, col: [.62, .85, 1], size: .0055, stretch: .017, glow: .5, rate: 3 };
  const damp = (o, k, v, s, dt) => { o[k] += (v - o[k]) * (1 - Math.exp(-s * dt)); };
  const wheel = C.wheels.FL; let heat = 0, head = 0, xr = 0, scan = 0, mist = 0, envRot = 0, spin = 0, carX = 0, carZ = 0, carYaw = 0, speed = 0, puff = 0, onSkid = () => {};
  for (const w of [C.car, ...Object.values(C.wheels)]) w.rotation.order = 'YXZ';
  // во дворе нет карты теней: под машиной лежит мягкая тень
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 6.4).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 v;void main(){v=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;void main(){vec2 q=abs(v)-vec2(.74,2.08);float d=length(max(q,0.))+min(max(q.x,q.y),0.);gl_FragColor=vec4(0.,0.,0.,.9*(1.-smoothstep(-.3,.75,d)));}' })); shade.visible = false; scene.add(shade);
  // заезд: торможение со двора, занос на въезде, колёса блокируются в конце
  function drive(dt) {
    let steer = 0, lock = 0, skid = 0, lean = 0, pitch = 0, go2 = null; st.stop += dt;
    if (st.drive != null) {
      const was = (st.drive - ROLL) / DRIVE, s0 = rolled(st.drive); st.drive += dt; const s1 = rolled(st.drive), k = clamp((st.drive - ROLL) / DRIVE, 0, 1), a = -.42 * Math.sin(Math.PI * smooth(k, .42, 1)); let bend; [carX, carZ, carYaw, bend] = road(s1); carYaw += a;
      steer = Math.atan(BASE * bend) - a * 1.15; lean = bend * -.13 - a * .06; go2 = (s1 - s0) / Math.max(dt, 1e-4); lock = smooth(k, .66, .8); skid = smooth(k, .4, .55); pitch = lerp(-.014 * smooth(st.drive, 3.2, 4.2), .012, smooth(k, .1, .5)); MU.uSkid.value = 1;
      if (was < .46 && k >= .46) onSkid(); if (k >= 1) { st.drive = null; st.stop = 0; st.shake = .03; carX = carZ = carYaw = 0; }
    } else if (st.spin != null) { st.spin += dt / 9; carYaw = 2 * Math.PI * ease(clamp(st.spin, 0, 1)); if (st.spin >= 1) { st.spin = null; carYaw = 0; } }
    else if (carYaw) { const g = carYaw > Math.PI ? 2 * Math.PI : 0; carYaw += (g - carYaw) * (1 - Math.exp(-dt * 4)); if (Math.abs(g - carYaw) < .002) carYaw = 0; }
    speed = go2 ?? 0; puff += (skid - puff) * Math.min(1, dt * (skid > puff ? 9 : .75)); const roll = (st.drive != null ? speed : 0) * dt / .34 * (1 - lock);
    for (const w of Object.values(C.wheels)) if (w !== wheel) w.rotation.x += roll; spinIn = roll; C.wheels.FR.rotation.y = steer; steerIn = steer;
    C.car.position.x = carX; C.car.position.z = carZ; C.car.rotation.y = carYaw; C.car.rotation.x = st.drive != null ? pitch : .012 * Math.exp(-st.stop * 3.2) * Math.cos(st.stop * 11); C.car.rotation.z = lean; shade.visible = carZ < -6; shade.position.set(carX, .016, carZ); shade.rotation.y = carYaw; scat.uniforms.uCarX.value.set(carX, carZ, carYaw);
    const s = Math.sin(carYaw), c = Math.cos(carYaw); beam.position.set(carX + s * 2.3, .6, carZ + c * 2.3); beam.target.position.set(carX + s * 8, .1, carZ + c * 8); MU.uCar.value.set(carX, carZ, carYaw);
  }
  let spinIn = 0, steerIn = 0;
  const paintGlow = () => { const c = U.uPaintNew.value, m = Math.max(c.r, c.g, c.b, .02); return [.12 + c.r / m * .85, .12 + c.g / m * .85, .12 + c.b / m * .85]; };
  function animate(dt) {
    const id = st.svc, t = (st.st += dt); let em = null, lift = 0, wOut = 0, wSpin = 0, h = 0, he = .0, x = 0, sc = 0, mi = 0, wet = U.uWipe.value > 3 ? .2 : .08, floorWet = .25, steam = 0; const n = Math.sin(t * 2.4);
    if (id === 'wash' || (id === 'complex' && t < 7.6)) {
      const f = seg(t, 1, 3.4), w = seg(t, 3.9, 6.9); U.uFoam.value = 1; U.uFoamWipe.value = lerp(-3.2, 3.2, f); U.uWipe.value = Math.max(U.uWipe.value, lerp(-3.2, 3.3, w)); wet = w > 0 ? 1 : .2; floorWet = smooth(t, 1.5, 5); mi = smooth(t, 3.6, 5) * (1 - smooth(t, 7.2, 10)) * .8;
      if (f > 0 && f < 1) { const z = lerp(-2.6, 2.6, f); em = { ...J, mode: 2, a: V(-1.2, 2.3, z), b: V(1.7, 2.1, z), dir: V(0, -1, .1), spread: .4, speed: 4.5, col: [.9, .95, 1], size: .016, stretch: .004, glow: .42, life: 1.1, g: 4, rate: 2.4 }; }
      else if (w > 0 && w < 1) { const z = lerp(-2.6, 2.6, w); em = { ...J, a: V(2.35, 2.35, z), b: V(2.55, .5, z + .1), dir: V(-1, -.22, -.12 + n * .1) }; if ((t * 5 | 0) % 3 === 2) em = { ...J, a: V(-1, 3.1, z), b: V(1, 3.1, z), dir: V(0, -1, -.1) }; }
    }
    if (id === 'complex' && t > 7.6 && !st.stage2) { st.stage2 = true; U.uIn.value = 1; U.uFoamWipe.value = -3.2; U.uFoam.value = 0; go('interior', 2.3); }
    if (id === 'interior' || (id === 'complex' && st.stage2)) { const q = id === 'complex' ? t - 7.6 : t; U.uFoam.value = 0; U.uFoamWipe.value = lerp(-2.4, 1.6, seg(q, 2.2, 5.6)); steam = smooth(q, 1.4, 2.4) * (1 - smooth(q, 5.4, 7.5)); if (q > 7) U.uIn.value = 0; }
    if (id === 'polish') { U.uWipe.value = 3.3; U.uSwirl.value = 1 - smooth(t, 1.6, 5); envRot = Math.sin(t * .55) * .9; if (t > 1.5 && t < 5.4) { const a = t * 5; em = { mode: 2, a: V(.55 + Math.cos(a) * .22, .93, 1.45 + Math.sin(a) * .3), b: V(.55 + Math.cos(a) * .26, .95, 1.45 + Math.sin(a) * .34), dir: V(Math.cos(a), .5, Math.sin(a)), spread: .5, speed: 1.6, g: 3, life: .8, col: [1, .8, .55], size: .003, stretch: .012, glow: 1.4, rate: .25 }; } }
    if (id === 'engine') { x = smooth(t, .8, 2); steam = .8 * smooth(t, 1.2, 2.4); if (t > 2 && t < 6) em = { ...J, a: V(-.9, 1.9, 2.6), b: V(-.6, 1.9, 2.7), dir: V(.75 + n * .2, -1.1, -1), speed: 9, spread: .1, rate: 1.4 }; }
    if (id === 'diag') { sc = smooth(t, .6, 1.2); U.uScanZ.value = lerp(-2.9, 2.9, .5 - .5 * Math.cos(t * .9)); }
    if (id === 'tyres') { wOut = smooth(t, .9, 2); lift = .13 * smooth(t, .5, 1.1); wSpin = 1; }
    if (id === 'brakes') { wOut = 1.9 * smooth(t, .8, 1.7); lift = .13 * smooth(t, .5, 1.1); he = smooth(t, 1.8, 3.4) * (.75 + .25 * Math.sin(t * 3)); if (t > 2.4) em = { mode: 0, a: V(.93, .62, 1.62), b: V(.93, .58, 1.7), dir: V(.35, .5, 1), spread: .5, speed: 4.2, g: 9, life: .7, col: [1, .5, .14], size: .0032, stretch: .022, glow: 2.2, rate: .12 }; }
    if (id === 'body') { U.uPaintWipe.value = lerp(-3.2, 3.2, seg(t, 1.2, 4.6)); const z = U.uPaintWipe.value; if (z > -2.6 && z < 2.6) em = { mode: 2, a: V(1.7, 1.3, z), b: V(1.7, .5, z), dir: V(-1, -.05, 0), spread: .35, speed: 4, g: .8, life: .8, col: paintGlow(), size: .010, stretch: .004, glow: .35, rate: 1.7 }; }
    if (id === 'optics') h = t < 1 ? 0 : (t < 1.12 || t > 1.3) ? 1 : 0;
    if (st.headForce) h = Math.max(h, st.headForce);
    if (id === 'suspension') lift = .55 * smooth(t, .6, 2.2) + Math.sin(t * 1.6) * .012 * smooth(t, 2.2, 3);
    if (!id) { // ползунок «до и после»: вода идёт за рукой
      if (st.manual != null) { const to = lerp(-3.0, 3.2, st.manual), d = to - U.uWipe.value, z = U.uWipe.value += d * Math.min(1, dt * 7); damp(U.uDirt, 'value', .95, 3, dt); wet = .9; floorWet = .7; if (Math.abs(d) > .04 && z > -2.6 && z < 2.7) em = { ...J, a: V(2.35, 2.35, z), b: V(2.55, .5, z + .1), dir: V(-1, -.22, -.1 + n * .1) }; }
      else damp(U.uDirt, 'value', .34, 1, dt);
    }
    if (st.drive != null && speed > .6) { const s = Math.sin(carYaw), c = Math.cos(carYaw), X = carX - s * 1.9, Z = carZ - c * 1.9; em = { mode: 2, a: V(X - c * .9, .04, Z + s * .9), b: V(X + c * .9, .1, Z - s * .9), dir: V(-s * .6, .55, -1), spread: .5, speed: 2 + speed * .45, g: 7, life: .75, col: [1, .78, .55], size: .010, stretch: .012, glow: .5, rate: 2.6 }; }
    if (id !== 'polish') { envRot *= .95; if (U.uWipe.value > 3) U.uSwirl.value *= .96; else U.uSwirl.value = 0; }
    if (!id || !['wash', 'complex'].includes(id)) U.uFoam.value *= Math.exp(-dt * 2);
    P.emit(em); damp(st, 'lift', lift, 5, dt); heat += (he - heat) * Math.min(1, dt * 4); head += (h - head) * Math.min(1, dt * 14); xr += (x - xr) * Math.min(1, dt * 4); scan += (sc - scan) * Math.min(1, dt * 4); mist += (mi - mist) * Math.min(1, dt * 1.6); damp(U.uWet, 'value', wet, 1.4, dt); damp(MU.uWetF, 'value', floorWet, 1, dt);
    U.uHeat.value = heat; U.uXray.value = xr; U.uScan.value = scan; C.engine.visible = xr > .02; for (const p of C.engine.userData.pulleys) p.rotation.y += dt * 9;
    C.car.position.y = st.lift; jack.visible = st.lift > .02; jack.position.y = st.lift + .03; const wh = wheel.userData; wh.o = (wh.o ?? 0) + (wOut - (wh.o ?? 0)) * Math.min(1, dt * 4.5); wheel.position.set(wh.home.x + Math.min(wh.o, 1) * .62, wh.home.y + Math.min(wh.o, 1) * .12, wh.home.z + Math.max(0, wh.o - 1) * 1.25); spin = spin * .97 + wSpin * .03; wheel.rotation.x += dt * 2.2 * spin + spinIn; wheel.rotation.y = Math.min(wh.o, 1) * .38 * (wSpin ? 1 : .2) + steerIn;
    for (const m of C.lamps.head) m.emissiveIntensity = .22 + head * 7; for (const m of C.lamps.tail) m.emissiveIntensity = .5 + head * 3.5; beam.intensity = head * (st.drive != null ? 40 : 90); scene.environmentRotation.y = envRot;
    // дым: слив, выхлоп, пар под капотом и в салоне
    const E = st.lampOn; S.set(0, [-2.05, .05, .9], .34 * E, [.05, .26, .1], .2); const nr = ['body', 'complex'].includes(st.shot) ? .12 : 1; S.set(1, [2.2, .05, -2.6], .34 * nr, [-.04, .3, .12], .3); S.set(2, [-3.4, .1, -5.6], .34, [.12, .12, .22], 1); S.set(3, [4.4, .1, -5.4], .42 * nr, [-.1, .12, .2], 1); S.set(4, [1.02, .2, -.3], .20, [.35, .10, -.05], 0); S.set(5, id === 'wash' || id === 'complex' ? [0, .5, U.uWipe.value] : [-1.3, .06, -2.6], id === 'wash' || id === 'complex' ? mist * .55 : .2, [.05, .3, -.1], .5);
    if (puff > .01) { const s = Math.sin(carYaw), c = Math.cos(carYaw), v = Math.max(0, speed) * .3; for (const [i, w, dz] of [[1, -1, -1.75], [2, 1, -1.75], [3, -1, -2.4], [4, 1, -2.4]]) S.set(i, [carX + s * dz + c * .85 * w, .1, carZ + c * dz - s * .85 * w], puff * .72, [w * .16 + s * .4, .30, -.12 - v * .5], 1.25); }
    const inn = id === 'interior' || st.stage2; S.set(6, inn ? [-.41, .5, -.05] : [0, .75, 1.35], steam * (inn ? .32 : .5), [0, inn ? .10 : .42, inn ? .02 : .08], 0); S.set(7, inn ? [.41, .5, -.05] : [.25, .7, 1.5], steam * (inn ? .32 : .5), [0, inn ? .10 : .38, 0], 0);
  }

  let last = performance.now(), T = 0, running = false, frame = 0, slow = 0, drops = 0, best = .034, acc = 0, cnt = 0, level = 0; const mv = { v: 0 }; let beat = () => 0; const pInv = new THREE.Matrix4();
  function tick(now) {
    if (!running) return; requestAnimationFrame(tick); const raw = (now - last) / 1000; last = now; const dt = Math.min(raw, .05); render(dt);
    if (raw > .004) best = Math.min(best, raw); if (raw > Math.max(best * 1.6, .019)) drops++; // пропуски считаются от частоты экрана: 50, 60 или 144 Гц
    acc += raw; if (++cnt === 45) { const ms = acc / cnt * 1000; acc = cnt = 0; if (drops > 4 && px > .8 && !document.hidden && !st.cuts) { px *= .92; resize(); } drops = 0; best = Math.min(best * 1.05, .034); slow = ms > 27 ? slow + 1 : 0; if (slow >= 2 && level < 3 && !document.hidden) { level++; slow = 0; if (level === 1) px = Math.min(px, 1); if (level === 2) { px *= .8; scat.defines.STEPS = 9; scat.needsUpdate = true; } if (level === 3) px *= .8; resize(); } }
  }
  // ближнее рисуется первым: закрытые машиной стены и двор не раскрашиваются зря
  C.car.traverse(o => { if (o.isMesh && !o.material.transparent) o.renderOrder = -4; }); G.out.traverse(o => { if (o.isMesh && !o.material.transparent) o.renderOrder = 2; }); r.shadowMap.autoUpdate = false;
  function render(dt) {
    r.shadowMap.needsUpdate = frame % (st.drive != null || st.spin != null || st.svc ? 2 : 4) === 0;
    T += dt; frame++; U.uTime.value = T % 1000; st.intro += dt;
    if (st.to) { st.t = Math.min(1, st.t + dt / st.dur); const k = st.introRun ? 1 - (1 - st.t) ** 3 : ease(st.t), q = path(st.from, st.to, k); const sp = cur.p.distanceTo(q.p) / Math.max(dt, .001); cur.p.copy(q.p); cur.t.copy(q.t); cur.f = q.f; cam.up.set(Math.sin(q.roll), Math.cos(q.roll), 0); mv.v += ((st.introRun ? 0 : clamp(sp * .042, 0, .7)) - mv.v) * Math.min(1, dt * 10); if (st.t >= 1) { if (!st.introRun && st.dur > .5) st.shake = .012; st.to = null; st.introRun = false; } } else mv.v *= Math.exp(-dt * 9);
    if (st.cuts) { const c = st.cuts[0]; c.t = (c.t ?? 0) + dt; const k = Math.min(1, c.t / c.d), e = 1 - (1 - k) ** 1.6; cur.p.set(...c.a[0]).lerp(V(...c.b[0]), e); cur.t.set(...c.a[1]).lerp(V(...c.b[1]), e); cur.f = lerp(c.a[2], c.b[2], e); if (c.rel) for (const q of [cur.p, cur.t]) { q.applyAxisAngle(V(0, 1, 0), carYaw); q.x += carX; q.z += carZ; } if (c.aim) { cur.t.x += softMin(carX, 8.6); cur.t.z += carZ; } if (c.slide) { cur.t.z += carZ; cur.p.z += carZ * .6; } mv.v = Math.max(mv.v, c.aim ? 0 : clamp(speed * (c.rel ? .05 : .03), 0, .36)); st.headForce = c.head; if (k >= 1) { st.cuts.shift(); st.flash = .4; onCut(); if (!st.cuts.length) approach(); } }
    st.flash *= Math.exp(-dt * 7); st.shake *= Math.exp(-dt * 6);
    st.yaw += (st.ty - st.yaw) * Math.min(1, dt * 6); st.pitch += (st.tp - st.pitch) * Math.min(1, dt * 6);
    const idle = st.cuts ? 0 : st.shot === 'home' ? Math.sin(T * .16) * .16 : Math.sin(T * .2) * .045, off = cur.p.clone().sub(cur.t), inside = st.shot === 'interior' || st.stage2; if (!inside || st.to) off.applyAxisAngle(V(0, 1, 0), st.yaw + idle); else off.applyAxisAngle(V(0, 1, 0), clamp(st.yaw, -.5, .5) * .5); off.y += st.pitch * off.length(); cam.position.copy(cur.t).add(off); if (!inside && !st.cuts) { cam.position.x = clamp(cam.position.x, -5.2, 6.3); cam.position.y = clamp(cam.position.y, .16, 3.3); cam.position.z = clamp(cam.position.z, -6.4, 11.4); }
    if (st.shake > .001) { cam.position.x += Math.sin(T * 71) * st.shake; cam.position.y += Math.sin(T * 93) * st.shake; }
    cam.position.x += Math.sin(T * .7) * .008; cam.position.y += Math.sin(T * .9) * .006; cam.lookAt(cur.t);
    const port = W / H < 1, base = cur.f * Math.PI / 180; cam.fov = port ? Math.min(74, 2 * Math.atan(Math.tan(base / 2) * lerp(1, 1.02 / (W / H), .82)) * 180 / Math.PI) : cur.f; if (port) cam.setViewOffset(W, H, 0, H * .13, W, H); else st.cuts ? cam.setViewOffset(W, H, 0, 0, W, H) : cam.setViewOffset(W, H, W * (st.panel ? .16 : -.05), H * .105, W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    // лампы загораются по очереди
    const on = st.introStart == null ? 1 : [6.8, 7.1, 7.4, 7.85].reduce((a, s, i) => { const q = T - st.introStart - s; return a + (q < 0 ? 0 : q < .35 ? (Math.sin(q * 90 + i) > 0 ? .8 : .1) : 1) / 4; }, 0); st.lampOn = on; const b = beat(); G.M.tube.color.setRGB(.72, .95, 1).multiplyScalar(.15 + on * (5 + b * 2.2)); key.intensity = 62 * on * (1 + b * .12); front.intensity = 9 * on; sun.intensity = 2.3 * (st.cuts && cam.position.z < -7 ? .1 : 1); scene.environmentIntensity = .62 * Math.max(on, st.drive != null && carZ < -7 ? .55 : .16);
    drive(dt); animate(dt); U.uCarInv.value.copy(C.car.matrixWorld).invert(); C.car.updateMatrixWorld(true); U.uCarInv.value.copy(C.car.matrixWorld).invert(); MU.uLiftF.value = st.lift; P.step(dt, T, carYaw, st.lift, carX, carZ);
    // зеркало
    mcam.position.set(cam.position.x, -cam.position.y, cam.position.z); const f = V(0, 0, -1).applyQuaternion(cam.quaternion); mcam.up.copy(V(0, 1, 0).applyQuaternion(cam.quaternion)); mcam.up.x *= -1; mcam.up.z *= -1; mcam.lookAt(mcam.position.x + f.x, mcam.position.y - f.y, mcam.position.z + f.z); mcam.projectionMatrix.copy(cam.projectionMatrix); mcam.projectionMatrix.elements[9] *= -1; for (const i of [0, 8, 5, 9]) mcam.projectionMatrix.elements[i] *= .93; mcam.projectionMatrixInverse.copy(mcam.projectionMatrix).invert(); mcam.updateMatrixWorld(); mcam.matrixWorldInverse.copy(mcam.matrixWorld).invert();
    MU.uRM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(mcam.projectionMatrix).multiply(mcam.matrixWorldInverse);
    if (!inside || st.to) { G.floor.visible = yardG.visible = false; oblique(); r.setRenderTarget(refl); r.clear(); r.render(scene, mcam); G.floor.visible = yardG.visible = true; }
    r.setRenderTarget(rt); r.clear(); r.render(scene, cam);
    const nf = [cam.near, cam.far]; comp.uniforms.nf.value.set(...nf); S.u.nf.value.set(...nf); pInv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); const s = scat.uniforms; s.uIPV.value.copy(pInv); s.uCam.value.copy(cam.position); s.uTime.value = T; s.uLamp.value = on * (1 + b * .3); s.uHead.value = head; s.uMist.value = mist; s.uFrame.value = frame % 8; s.uDen.value = inside && !st.to ? .25 : 1; blit(r, scat, half);
    S.u.uT.value = T; S.u.uLamp.value = on; r.setRenderTarget(half2); r.setClearColor(0, 0); r.clear(); r.render(S.scene, cam); blit(r, comp, outRT); r.setRenderTarget(null);
    st.fade += ((st.introStart == null ? 1 : 0) - st.fade) * Math.min(1, dt * 1.6); const g = grade.uniforms; g.uT.value = T % 7; g.uMove.value = mv.v; g.uFade.value = st.fade; g.uExp.value = 1.0; g.uFlash.value = st.flash; composer.render(dt);
  }
  // отсекаем всё ниже пола наклонной ближней плоскостью: без отдельного варианта шейдеров
  const pl = new THREE.Plane(), cp = new THREE.Vector4(), qv = new THREE.Vector4();
  function oblique() { pl.set(V(0, 1, 0), .004).applyMatrix4(mcam.matrixWorldInverse); cp.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const e = mcam.projectionMatrix.elements; qv.set((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(qv)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w; }

  let onCut = () => {}; function approach() { st.cuts = null; st.headForce = 0; if (st.drive != null) { st.drive = ROLL + DRIVE; } st.introStart = Math.min(st.introStart, T - 9); cur.p.set(6.1, .55, 10.6); cur.t.set(0, .7, 0); cur.f = 27; st.from = { p: cur.p.clone(), t: cur.t.clone(), f: cur.f }; st.to = view('home'); st.t = 0; st.dur = 8; st.introRun = true; }
  // прогрев: все шейдеры собираются за экраном загрузки, а не на первом кадре
  const t0 = performance.now(); C.engine.visible = true; await r.compileAsync(scene, cam); C.engine.visible = false; const t1 = performance.now(); render(.016);
  // въезд показывает двор, которого нет на первом кадре: заранее рисуем каждый его план, чтобы шейдеры и текстуры не грузились на ходу
  { const p0 = cur.p.clone(), t0 = cur.t.clone(), f0 = cur.f; let at = -LEAD; st.introStart = T; for (const c of CUTS) { for (const k of [.05, .5, .95]) { st.cuts = [{ ...c, t: c.d * k }]; st.drive = Math.min(at + c.d * k, ROLL + DRIVE - .05); render(.002); r.getContext().finish(); } at += c.d; }
    st.cuts = st.drive = st.introStart = null; st.headForce = st.flash = st.shake = 0; st.fade = 1; carX = carZ = carYaw = speed = puff = head = mv.v = 0; MU.uSkid.value = 0; cur.p.copy(p0); cur.t.copy(t0); cur.f = f0; render(.016); }
  r.getContext().finish(); const warm = [Math.round(t1 - t0), Math.round(performance.now() - t1)];
  return {
    THREE, cam, st, U, render, go, service, renderer: r, get level() { return level; }, warm, setBeat: f => { beat = f; }, setPanel: v => { st.panel = v; }, setDirt: v => { U.uDirt.value = v; },
    start() { if (running) return; running = true; last = performance.now(); requestAnimationFrame(tick); }, stop() { running = false; },
    skip() { if (st.cuts) { st.flash = .6; approach(); st.dur = 2.6; } }, setCut: f => { onCut = f; }, setSkid: f => { onSkid = f; },
    // 0: вся машина в грязи, 1: вся чистая, null: ползунок убран
    wipe(v) { st.manual = v; },
    paint(hex) { U.uPaint.value.copy(U.uPaintWipe.value > 0 ? U.uPaintNew.value : U.uPaint.value); st.paint = hex; U.uPaintNew.value.set(hex); U.uPaintWipe.value = -3.2; st.st = 1.1; }, FACTORY,
    turn() { if (st.drive == null && st.spin == null && !carYaw) { st.spin = 0; return true; } return false; },
    enter(fast) { st.introStart = T - (fast ? 9 : 0); st.introRun = !fast; if (!fast) { st.drive = -LEAD; [carX, carZ, carYaw] = road(rolled(-LEAD)); st.cuts = CUTS.map(c => ({ ...c })); return; } if (fast) { const v = view('home'); cur.p.copy(v.p); cur.t.copy(v.t); cur.f = v.f; st.fade = 0; } else { st.from = { p: cur.p.clone(), t: cur.t.clone(), f: cur.f }; st.to = view('home'); st.t = 0; st.dur = 7.5; } },
  };
}
