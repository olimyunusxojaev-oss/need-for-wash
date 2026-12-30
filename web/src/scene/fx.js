import * as THREE from 'three';
import { blit } from './atmosphere.js';

const SDF = /* glsl */`uniform float uYaw,uLift;uniform vec2 uPos;
float rb(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float carD(vec3 p){float c=cos(uYaw),s=sin(uYaw);p.xz-=uPos;p.xz=mat2(c,s,-s,c)*p.xz;p.y-=uLift;float a=rb(p-vec3(0.,.52,0.),vec3(.97,.34,2.4),.2);vec3 q=p-vec3(0.,1.0,-.3);q.x*=1.+max(q.y,0.)*.6;return min(a,rb(q,vec3(.68,.31,1.15),.24));}
vec3 carN(vec3 p){vec2 e=vec2(.02,0.);return normalize(vec3(carD(p+e.xyy)-carD(p-e.xyy),carD(p+e.yxy)-carD(p-e.yxy),carD(p+e.yyx)-carD(p-e.yyx)));}`;

/**
 * GPU-частицы: положение и скорость лежат в двух float-текстурах, физику считает видеокарта
 * (гравитация, вихревой шум, отскок от кузова и пола). Процессор только меняет режим излучателя.
 */
export class Particles {
  constructor(renderer, size) {
    this.r = renderer; this.size = size; this.n = size * size;
    const mk = () => new THREE.WebGLRenderTarget(size, size, { count: 2, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    this.a = mk(); this.b = mk();
    this.u = { tP: { value: null }, tV: { value: null }, uDt: { value: 0 }, uT: { value: 0 }, uYaw: { value: 0 }, uLift: { value: 0 }, uPos: { value: new THREE.Vector2() }, uInit: { value: 1 }, uMode: { value: 0 }, uRate: { value: 0 }, uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(0, -1, 0) }, uSpread: { value: .1 }, uSpeed: { value: 9 }, uG: { value: 9.8 }, uLife: { value: 1 }, uDust: { value: .1 } };
    this.sim = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: this.u, vertexShader: 'out vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: /* glsl */`
      layout(location=0) out vec4 oP; layout(location=1) out vec4 oV; in vec2 vUv; uniform sampler2D tP,tV;uniform float uDt,uT,uInit,uMode,uRate,uSpread,uSpeed,uG,uLife,uDust;uniform vec3 uA,uB,uDir;${SDF}
      vec3 h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
      vec3 curl(vec3 p){return vec3(sin(p.y*1.7+uT*.31)+cos(p.z*2.3-uT*.2),sin(p.z*1.9+uT*.27)*.6+cos(p.x*2.1)*.4,sin(p.x*1.5-uT*.23)+cos(p.y*2.7+uT*.17));}
      void main(){vec4 P=texture(tP,vUv),V=texture(tV,vUv);vec3 r=h3(vec3(vUv*917.,fract(uT*.137)*311.)),r2=h3(vec3(vUv.yx*733.,fract(uT*.211)*517.+3.));bool dust=vUv.y<uDust;
        if(uInit>.5){P=vec4(mix(vec3(-5.4,.1,-6.5),vec3(6.4,3.7,8.),r),r2.x);V=vec4(0.,0.,0.,r2.y);if(!dust)P.w=-1.;oP=P;oV=V;return;}
        if(dust){V.xyz+=(curl(P.xyz*.6)*.09+vec3(.02,.012,.05)-V.xyz)*min(uDt*.8,1.);P.xyz+=V.xyz*uDt;P.w=1.;if(P.y<.05||P.y>3.8||abs(P.x-.5)>6.2||P.z<-7.||P.z>9.5)P.xyz=mix(vec3(-5.4,.1,-6.5),vec3(6.4,3.7,8.),r);oP=P;oV=V;return;}
        P.w-=uDt/(uLife*(.6+.8*V.w));
        if(P.w<=0.){P=vec4(0.,-9.,0.,-1.);if(r.x<uRate*uDt*2.2){vec3 q=mix(uA,uB,r2.x);vec3 d=normalize(uDir+(r2-.5)*2.*uSpread+(r-.5)*uSpread);P=vec4(q,1.);V=vec4(d*uSpeed*(.75+.5*r.y),r.z);P.xyz+=V.xyz*uDt*r2.z;}}
        else{V.y-=uG*uDt;if(uMode>1.5)V.xyz+=curl(P.xyz*1.6)*uDt*1.3;V.xyz*=exp(-uDt*(uMode>1.5?1.6:.35));P.xyz+=V.xyz*uDt;float d=carD(P.xyz);
          if(d<0.&&P.y>0.){vec3 n=carN(P.xyz);P.xyz-=n*d;float vn=dot(V.xyz,n);if(vn<0.){V.xyz-=n*vn*(1.12+.35*r.x);V.xyz*=.42;V.xyz+=(r2-.5)*abs(vn)*.42+n*abs(vn)*.10;P.w*=.72;}}
          if(P.y<.012){P.y=.012;V.y=abs(V.y)*.22;V.xz=V.xz*.5+(r.xz-.5)*.7;P.w*=.55;}}
        oP=P;oV=V;}` });
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = this.n;
    this.mu = { tP: { value: null }, tV: { value: null }, uCol: { value: new THREE.Color(.7, .9, 1) }, uSize: { value: .007 }, uStretch: { value: .02 }, uGlow: { value: 1 }, uDust: this.u.uDust, uDustA: { value: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.mu, vertexShader: /* glsl */`
      uniform sampler2D tP,tV;uniform float uSize,uStretch,uDust,uGlow,uDustA;uniform vec3 uCol;varying vec2 q;varying vec4 c;
      void main(){int s=${size};ivec2 t=ivec2(gl_InstanceID%s,gl_InstanceID/s);vec4 P=texelFetch(tP,t,0),V=texelFetch(tV,t,0);bool dust=(float(t.y)+.5)/float(s)<uDust;q=position.xy;
        if(P.w<=0.){gl_Position=vec4(2.,2.,2.,1.);c=vec4(0.);return;}vec4 m=viewMatrix*vec4(P.xyz,1.);vec3 v=(viewMatrix*vec4(V.xyz,0.)).xyz;
        if(dust){float sun=exp(-abs(P.z+3.)*.16);m.xy+=position.xy*(.0022+.0032*V.w);c=vec4(mix(vec3(.5,.7,.8),vec3(1.,.55,.25),sun)*(.10+.5*V.w)*uDustA,1.);c*=smoothstep(.8,2.6,-m.z);}
        else{vec2 d=v.xy;float l=length(d);d=l>.01?d/l:vec2(0.,1.);vec2 nn=vec2(-d.y,d.x);float sz=uSize*(.5+V.w);m.xy+=nn*position.x*sz+d*position.y*(sz+l*uStretch);c=vec4(uCol*uGlow*smoothstep(0.,.25,P.w)*(.35+.65*V.w),1.);c*=smoothstep(.12,.6,-m.z);}
        gl_Position=projectionMatrix*m;}`, fragmentShader: 'varying vec2 q;varying vec4 c;void main(){float a=1.-smoothstep(.15,1.,length(q));if(a<=0.)discard;gl_FragColor=vec4(c.rgb*a,1.);}' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.layers.set(1);
  }
  emit(o) { const u = this.u, m = this.mu; u.uRate.value = o?.rate ?? 0; if (!o) return; u.uMode.value = o.mode ?? 0; u.uA.value.copy(o.a); u.uB.value.copy(o.b ?? o.a); u.uDir.value.copy(o.dir).normalize(); u.uSpread.value = o.spread ?? .1; u.uSpeed.value = o.speed ?? 8; u.uG.value = o.g ?? 9.8; u.uLife.value = o.life ?? 1; m.uCol.value.setRGB(...(o.col ?? [.6, .85, 1])); m.uSize.value = o.size ?? .006; m.uStretch.value = o.stretch ?? .016; m.uGlow.value = o.glow ?? .5; }
  step(dt, t, yaw, lift, x = 0, z = 0) { const u = this.u; u.uPos.value.set(x, z); u.uDt.value = Math.min(dt, .033); u.uT.value = t; u.uYaw.value = yaw; u.uLift.value = lift; u.tP.value = this.a.textures[0]; u.tV.value = this.a.textures[1]; blit(this.r, this.sim, this.b); u.uInit.value = 0; [this.a, this.b] = [this.b, this.a]; this.mu.tP.value = this.a.textures[0]; this.mu.tV.value = this.a.textures[1]; }
}

/** Дым и пар: мягкие клубы с эрозией шумом, подсвеченные закатом и лампами. Рисуются в половинном разрешении */
export class Smoke {
  constructor(n) {
    this.scene = new THREE.Scene(); this.E = 8;
    this.u = { uT: { value: 0 }, tDepth: { value: null }, uRes: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2() }, uEP: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uEV: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uLamp: { value: 1 } };
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u, vertexShader: /* glsl */`
      uniform float uT;uniform vec4 uEP[8],uEV[8];varying vec2 q;varying vec4 c;varying float vz,seed;varying vec3 wp;
      float h(float n){return fract(sin(n*127.1)*43758.5453);}
      void main(){int id=gl_InstanceID;int e=id%8;float f=float(id);vec4 E=uEP[e],W=uEV[e];float life=3.2+h(f)*3.;float a=fract(uT/life+h(f+.5));seed=h(f+2.)*40.+floor(uT/life+h(f+.5));
        vec3 r=vec3(h(seed),h(seed+1.3),h(seed+2.7))-.5;vec3 p=E.xyz+r*vec3(.35,.05,.35)*(1.+W.w);p+=W.xyz*a*life*(.7+.6*h(seed+4.));p.xz+=vec2(sin(uT*.35+seed+a*3.),cos(uT*.28+seed*1.7+a*2.6))*.32*a;p.y+=r.y*.2*a;
        float s=mix(.16,1.05,pow(a,.65))*(.7+.6*h(seed+5.))*(.6+W.w*.5);float rot=seed*3.+uT*.12*(r.x>0.?1.:-1.);q=position.xy;vec2 o=mat2(cos(rot),-sin(rot),sin(rot),cos(rot))*position.xy*s;
        vec4 m=viewMatrix*vec4(p,1.);m.xy+=o;vz=-m.z;wp=p;c=vec4(1.,1.,1.,E.w*smoothstep(0.,.14,a)*pow(1.-a,1.4)*smoothstep(.35,1.4,vz));gl_Position=E.w>.002?projectionMatrix*m:vec4(2.,2.,2.,1.);}`, fragmentShader: /* glsl */`
      varying vec2 q;varying vec4 c;varying float vz,seed;varying vec3 wp;uniform sampler2D tDepth;uniform vec2 uRes,nf;uniform float uT,uLamp;
      float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){float r=length(q);if(r>1.)discard;vec2 k=q*1.6+seed*7.;float f=n(k+uT*.1)*.5+n(k*2.2-uT*.13)*.28+n(k*4.7+uT*.09)*.15+n(k*9.3)*.07;float a=smoothstep(.0,.62,(1.-r)*1.15+f-.62)*c.a;
        float z=texture2D(tDepth,gl_FragCoord.xy/uRes).x;float d=nf.x*nf.y/(nf.y-z*(nf.y-nf.x));a*=clamp((d-vz)*2.6,0.,1.);if(a<.002)discard;
        float back=exp(-abs(wp.z+4.)*.22);vec3 L=vec3(.10,.13,.17)+vec3(1.,.44,.18)*back*.85+vec3(.42,.78,.95)*.42*uLamp*exp(-abs(wp.x)*.4)*(.5+.5*q.y*.6+f*.4);gl_FragColor=vec4(L*(.55+f*.8)*a,a);}` }));
    m.frustumCulled = false; this.scene.add(m);
  }
  set(i, p, density, v = [0, .35, 0], w = 0) { this.u.uEP.value[i].set(p[0], p[1], p[2], density); this.u.uEV.value[i].set(v[0], v[1], v[2], w); }
}
