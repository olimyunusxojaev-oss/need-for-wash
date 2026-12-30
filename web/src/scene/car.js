import * as THREE from 'three';
import { buildSeats } from './seats.js';

export const U = {
  uCarInv: { value: new THREE.Matrix4() }, uTime: { value: 0 }, uDirt: { value: .34 }, uFoam: { value: 0 }, uWet: { value: .15 },
  uWipe: { value: -3.2 }, uFoamWipe: { value: -3.2 }, uScan: { value: 0 }, uScanZ: { value: -3 }, uXray: { value: 0 }, uSwirl: { value: 0 }, uIn: { value: 0 },
  uPaint: { value: new THREE.Color(0x061c78) }, uPaintNew: { value: new THREE.Color(0xe04a26) }, uPaintWipe: { value: -3.2 }, uHeat: { value: 0 },
};
const HEAD = /* glsl */`
uniform float uTime,uDirt,uFoam,uWet,uWipe,uFoamWipe,uScan,uScanZ,uXray,uSwirl,uIn,uPaintWipe,uHeat; uniform vec3 uPaint,uPaintNew; varying vec3 vCar;
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return vn(p)*.54+vn(p*2.3+7.)*.29+vn(p*5.3+3.)*.17;}
float drops(vec3 p,float s){vec3 q=p*s,i=floor(q),f=fract(q);float m=0.;vec3 b=step(.5,f)-1.;for(int k=0;k<8;k++){vec3 g=b+vec3(k&1,(k>>1)&1,k>>2);float a=h13(i+g);vec3 o=.25+.5*fract(a*vec3(17.3,31.7,57.1));float r=.14+.26*fract(a*91.);m=max(m,step(.45,a)*(1.-smoothstep(0.,r,length(g+o-f))));}return sqrt(m);}
vec3 bump(vec3 n,float h,float k){vec3 dpx=dFdx(-vViewPosition),dpy=dFdy(-vViewPosition);vec3 r1=cross(dpy,n),r2=cross(n,dpx);float d=dot(dpx,r1);vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2);return normalize(abs(d)*n-g*k+1e-9);}
float gDirt=0.,gFoam=0.,gDrop=0.,gFoamH=0.;
`;
const LOGIC = /* glsl */`
{ float big=fb(vCar*2.3+3.), sm=fb(vCar*vec3(14.,9.,14.));
  float low=1.-smoothstep(.12,1.05,vCar.y), arch=max(1.-smoothstep(.3,.95,length(vCar.yz-vec2(.34,1.2))),1.-smoothstep(.3,.95,length(vCar.yz-vec2(.34,-1.8))));
  float edge=vCar.z+(big-.5)*.55, clean=smoothstep(-.08,.08,uWipe-edge);
  gDirt=clamp(uDirt*(1.-clean)*(smoothstep(.42,.85,big+low*.46+arch*.3)*.85+.06+sm*.16),0.,.96);
  float fz=vCar.z+(sm-.5)*.5, cover=smoothstep(-.12,.12,uFoamWipe-fz)*(1.-clean)*uFoam;
  float cell=fb(vCar*26.+vec3(0.,uTime*.22,0.)); gFoam=cover*smoothstep(.22,.46,cell*.55+fb(vCar*5.+vec3(0.,uTime*.12,0.))*.6); gFoamH=cell*gFoam;
  gDrop=uWet*(1.-gDirt)*(1.-gFoam);
}`;

function inject(mat, o = {}) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uCarInv; varying vec3 vCar;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCar=(uCarInv*modelMatrix*vec4(transformed,1.)).xyz;');
    const skin = o.skin ? `
      float bl=smoothstep(.03,.2,diffuseColor.b-diffuseColor.r); float ed=vCar.z+(fb(vCar*3.)-.5)*.3;
      vec3 pc=mix(uPaint,uPaintNew,smoothstep(-.05,.05,uPaintWipe-ed)); float wet=exp(-abs(uPaintWipe-ed)*7.)*step(-3.1,uPaintWipe)*step(uPaintWipe,3.1);
      diffuseColor.rgb=mix(diffuseColor.rgb,pc,bl); diffuseColor.rgb=mix(diffuseColor.rgb,uPaintNew*1.4,wet*bl*.6);
      float blu=bl;` : 'float blu=0.;';
    const xray = o.xray ? `if(uXray>.001){float zone=smoothstep(.35,.75,vCar.z)*smoothstep(.3,.42,vCar.y);float k=uXray*zone;vec2 g=gl_FragCoord.xy;float ign=fract(52.9829189*fract(dot(g,vec2(.06711056,.00583715))));if(ign<k*.86)discard;}` : '';
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${xray}${skin}\n${o.interior ? 'gDirt=clamp(uIn*smoothstep(.35,.7,fb(vCar*7.)+.16)*(1.-smoothstep(-.05,.05,uFoamWipe-vCar.z)),0.,.8);' : LOGIC}
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.205,.155,.105)*(.75+.5*fb(vCar*30.)),gDirt); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.50,.55,.58),gFoam);
        ${o.glass ? 'diffuseColor.a=max(diffuseColor.a,max(gDirt*.8,gFoam*.95));' : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.93,gDirt);roughnessFactor=mix(roughnessFactor,.55,gFoam);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=(1.-gDirt)*(1.-gFoam);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float dFade=1.-smoothstep(3.,9.,length(vViewPosition)); float dr=gDrop>.01?drops(vCar+vec3(0.,uTime*.004,0.),58.)*dFade:0.;
        vec3 nWet=normal; ${o.interior ? '' : `nWet=bump(normal,dr*gDrop,.0032); nWet=bump(nWet,gFoamH,.03); normal=mix(normal,nWet,max(gFoam,.6)); normal=bump(normal,fb(vCar*60.)*gDirt,.004);`}
        ${o.skin ? `vec3 fl=vec3(h13(floor(vCar*900.)),h13(floor(vCar*900.)+9.),h13(floor(vCar*900.)+19.))-.5; normal=normalize(normal+fl*.045*dFade*(1.-gDirt)*(1.-gFoam));` : ''}`)
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
        #ifdef USE_CLEARCOAT
        clearcoatNormal=normalize(mix(nonPerturbedNormal,nWet,clamp(gDrop+gFoam,0.,1.)));
        if(uSwirl>.001){float a=vn(vCar*vec3(3.,160.,3.)+vn(vCar*9.)*14.)-.5;clearcoatNormal=normalize(clearcoatNormal+vec3(a,-a,a*.5)*uSwirl*.09);}
        #endif`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
        material.clearcoat*=(1.-gDirt)*(1.-gFoam*.8); material.clearcoatRoughness=clamp(material.clearcoatRoughness+uSwirl*.22,.02,1.);
        #endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${o.disc ? 'float rr=length(vCar.yz-vec2(.34,1.56));totalEmissiveRadiance+=vec3(1.,.16,.02)*uHeat*2.1*smoothstep(.06,.1,rr)*step(0.,vCar.z)*(.55+.45*vn(vec3(vCar.yz*30.,uTime)));' : ''}
        if(uScan>.001){float d=vCar.z-uScanZ;float ln=exp(-abs(d)*26.);vec3 gr=abs(fract(vCar*9.)-.5);float wire=smoothstep(.47,.5,max(max(gr.x,gr.y),gr.z))*exp(-abs(d)*1.5);totalEmissiveRadiance+=vec3(.12,.85,1.)*uScan*(ln*7.+wire*3.2);}
        ${o.xray ? 'if(uXray>.001){float zone=smoothstep(.35,.75,vCar.z)*smoothstep(.3,.42,vCar.y);float fr=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.);totalEmissiveRadiance+=vec3(.1,.7,.9)*zone*uXray*(fr*1.6+.05);}' : ''}`);
  };
  mat.customProgramCacheKey = () => JSON.stringify(o);
  return mat;
}

function engine() {
  const g = new THREE.Group(), al = new THREE.MeshStandardMaterial({ color: 0xaeb4b8, metalness: .9, roughness: .32 }), bk = new THREE.MeshStandardMaterial({ color: 0x15171a, metalness: .4, roughness: .45 }), rd = new THREE.MeshStandardMaterial({ color: 0xe04a26, metalness: .3, roughness: .35, emissive: 0x501000 }), hot = new THREE.MeshStandardMaterial({ color: 0x8a5a3a, metalness: 1, roughness: .35 });
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const e = new THREE.Mesh(geo, m); e.position.set(x, y, z); e.rotation.set(rx, ry, rz); g.add(e); return e; };
  add(new THREE.BoxGeometry(.34, .26, .62), al, 0, .46, 1.35); add(new THREE.BoxGeometry(.5, .08, .7), bk, 0, .31, 1.35);
  for (const s of [-1, 1]) { add(new THREE.BoxGeometry(.17, .11, .6), rd, s * .17, .64, 1.35, 0, 0, -s * .55); for (let i = 0; i < 4; i++) { const z = 1.13 + i * .15; add(new THREE.TorusGeometry(.12, .024, 10, 20, Math.PI), al, s * .07, .67, z, 0, 0, s > 0 ? -.2 : .2); add(new THREE.CylinderGeometry(.02, .024, .3, 10), hot, s * .33, .47, z, 0, 0, s * .6); add(new THREE.CylinderGeometry(.012, .012, .05, 6), bk, s * .2, .71, z, 0, 0, -s * .55); } }
  const p = [add(new THREE.CylinderGeometry(.09, .09, .04, 28), bk, 0, .44, 1.7, Math.PI / 2), add(new THREE.CylinderGeometry(.055, .055, .04, 24), al, .17, .56, 1.7, Math.PI / 2), add(new THREE.CylinderGeometry(.055, .055, .04, 24), al, -.17, .56, 1.7, Math.PI / 2)];
  for (const q of p) { const b = new THREE.Mesh(new THREE.BoxGeometry(.02, .045, .07), al); b.position.x = .03; q.add(b); }
  add(new THREE.BoxGeometry(.66, .3, .05), bk, 0, .5, 1.98); g.userData.pulleys = p; g.visible = false; return g;
}

export function buildCar(gltf, aniso, TL) {
  const car = new THREE.Group(), body = gltf.scene.getObjectByName('car') ?? gltf.scene; car.add(body);
  const P = o => new THREE.MeshPhysicalMaterial(o), cache = {};
  const make = (m) => {
    const n = m.name, map = m.map; if (map) { map.anisotropy = aniso; map.wrapS = map.wrapT = THREE.RepeatWrapping; }
    const D = THREE.DoubleSide, x = { xray: true };
    if (n === 'bmwSKIN') return inject(P({ map, metalness: .62, roughness: .36, clearcoat: 1, clearcoatRoughness: .035, side: D }), { skin: true, xray: true });
    if (n === 'sidemirrors') return inject(P({ map, color: 0xffffff, metalness: .5, roughness: .25, clearcoat: 1, clearcoatRoughness: .04, side: D }), x);
    if (n === 'glass') return inject(P({ color: 0xdfeaf0, transparent: true, opacity: .16, roughness: .03, metalness: 0, clearcoat: 1, side: THREE.FrontSide, depthWrite: false }), { glass: true });
    if (n.startsWith('window')) return inject(P({ color: 0x1d2529, transparent: true, opacity: .46, roughness: .03, metalness: .1, clearcoat: 1, clearcoatRoughness: .02, side: D, depthWrite: false }), { glass: true });
    if (n === 'chrome' || n.endsWith('_chrome') && !n.includes('RIM')) return inject(P({ map, metalness: 1, roughness: .16, side: D }), x);
    if (n === 'bmw_RIM_chrome') return inject(P({ map, color: 0xc3c8cc, metalness: .95, roughness: .24, clearcoat: .5, side: D }), {});
    if (n.startsWith('bmw_RIM')) return inject(P({ map, metalness: .35, roughness: .5, side: D }), {});
    if (n.startsWith('bmw_TIRE')) return inject(P({ map, metalness: 0, roughness: .78, side: D }), {});
    if (n === 'brakedisc') return inject(P({ map, metalness: .85, roughness: .35, side: D }), { disc: true });
    if (n.includes('HEADLIGHT') || n.includes('BRAKELIGHT')) return inject(P({ map, emissiveMap: map, emissive: n.includes('BRAKE') ? 0xff2a12 : 0xdff1ff, emissiveIntensity: .25, metalness: .3, roughness: .18, clearcoat: 1, side: D, name: n }), {});
    if (n.startsWith('bmw_INTERIOR_mate')) return inject(P({ map, metalness: 0, roughness: .8, sheen: .4, side: D }), { interior: true });
    if (n === 'carbon') return inject(P({ map, metalness: .3, roughness: .35, clearcoat: 1, side: D }), x);
    const c = m.color?.clone() ?? new THREE.Color(1, 1, 1);
    return inject(P({ map: map ?? null, color: map ? c : 0x101113, metalness: .2, roughness: n.includes('mate') || n.includes('matte') ? .72 : .4, side: D, alphaTest: n.includes('STITCH') || n.includes('BADGING') ? .35 : 0 }), x);
  };
  const lamps = { head: [], tail: [] };
  body.traverse(o => { if (!o.isMesh) return; const src = o.material; o.material = cache[src.name] ??= make(src); o.castShadow = !/glass|window/.test(src.name); o.receiveShadow = true; if (src.name.includes('HEADLIGHT')) lamps.head.push(o.material); if (src.name.includes('BRAKELIGHT')) lamps.tail.push(o.material); if (/^(glass|window)/.test(src.name)) o.renderOrder = 3; });
  const wheels = Object.fromEntries(['FL', 'FR', 'RL', 'RR'].map(k => [k, body.getObjectByName('wheel_' + k)]));
  for (const w of Object.values(wheels)) w.userData.home = w.position.clone();
  car.add(buildSeats(TL, aniso, inject));
  const eng = engine(); car.add(eng);
  return { car, wheels, engine: eng, lamps };
}
