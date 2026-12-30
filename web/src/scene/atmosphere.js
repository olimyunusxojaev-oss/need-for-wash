import * as THREE from 'three';
import { SUN, BACK_Z } from './garage.js';

const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
export function blit(r, mat, target) { quad.material = mat; r.setRenderTarget(target); r.render(qs, qc); }
const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

/** Небо: однократное рассеяние Рэлея и Ми вдоль луча сквозь атмосферу планеты */
export function bakeSky(renderer) {
  const rt = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, depthBuffer: false });
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { sun: { value: new THREE.Vector3(SUN.x, .055, SUN.z).normalize() } }, vertexShader: VS, fragmentShader: /* glsl */`
  varying vec2 vUv; uniform vec3 sun; const float Re=6360e3,Ra=6420e3,Hr=7994.,Hm=1200.; const vec3 bR=vec3(5.8e-6,13.5e-6,33.1e-6); const vec3 bO=vec3(.65e-6,1.88e-6,.085e-6); const float bM=9e-6;
  float hit(vec3 o,vec3 d){float b=dot(o,d),c=dot(o,o)-Ra*Ra;return -b+sqrt(b*b-c);}
  void main(){float ph=(vUv.x-.5)*6.2831853,th=(vUv.y-.5)*3.1415927;vec3 d=vec3(cos(th)*cos(ph),sin(th),cos(th)*sin(ph));d.y=max(d.y,.003);d=normalize(d);
   vec3 o=vec3(0.,Re+150.,0.);float L=hit(o,d),ds=L/20.;float mu=dot(d,sun),pR=.0596831*(1.+mu*mu),g=.78,pM=.1193662*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
   float oR=0.,oM=0.;vec3 sR=vec3(0.),sM=vec3(0.);
   for(int i=0;i<20;i++){vec3 p=o+d*(float(i)+.5)*ds;float h=length(p)-Re;float hr=exp(-h/Hr)*ds,hm=exp(-h/Hm)*ds;oR+=hr;oM+=hm;float l=hit(p,sun)/8.,lR=0.,lM=0.;for(int j=0;j<8;j++){float hh=max(length(p+sun*(float(j)+.5)*l)-Re,0.);lR+=exp(-hh/Hr)*l;lM+=exp(-hh/Hm)*l;}
    vec3 a=exp(-(bR+bO)*(oR+lR)-bM*1.1*(oM+lM));sR+=a*hr;sM+=a*hm;}
   gl_FragColor=vec4(24.*(sR*bR*pR+sM*bM*pM),1.);}` });
  blit(renderer, m, rt); renderer.setRenderTarget(null); m.dispose(); return rt.texture;
}
export const SKY_GLSL = /* glsl */`uniform sampler2D tSky; vec3 skyAt(vec3 d){return texture2D(tSky,vec2(atan(d.z,d.x)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.1415927+.5)).rgb;}`;
/** Ночное небо: фотография сумерек плюс рассчитанное рассеяние у горизонта */
export function nightDome(tex, tSky) {
  tex.wrapS = THREE.MirroredRepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { tSky: { value: tSky }, tN: { value: tex } }, vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: SKY_GLSL + `
    varying vec3 vD;uniform sampler2D tN;void main(){vec3 d=normalize(vD);float a=atan(d.x,-d.z)/2.7576+.44,e=asin(clamp(d.y,0.,1.))/.7854;vec3 c=texture2D(tN,vec2(a,min(e,.98))).rgb;c=mix(c,c*c*1.5,.35)*.62;c+=skyAt(normalize(vec3(d.x,max(d.y,.02),d.z)))*.09*exp(-max(d.y,0.)*7.);gl_FragColor=vec4(c,1.);}` })); m.frustumCulled = false; m.renderOrder = -5; return m;
}
export function skyDome(tSky, uTime) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { tSky: { value: tSky }, uTime, sun: { value: new THREE.Vector3(SUN.x, .055, SUN.z).normalize() } }, vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: SKY_GLSL + /* glsl */`
    varying vec3 vD;uniform vec3 sun;uniform float uTime;float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){vec3 d=normalize(vD);vec3 c=skyAt(d);float up=max(d.y,.02);vec2 q=d.xz/(up+.12)*vec2(.7,2.1)+uTime*.004;float f=n(q)*.5+n(q*2.3+4.)*.28+n(q*5.1)*.14+n(q*11.)*.08;float cl=smoothstep(.46,.8,f)*smoothstep(.0,.16,d.y);float s=pow(max(dot(d,sun),0.),6.);
     c=mix(c,c*.55+vec3(1.,.36,.16)*(.10+s*.9),cl*.75);gl_FragColor=vec4(c,1.);}` })); m.frustumCulled = false; m.renderOrder = -5; return m;
}

/** Рассеяние в помещении: луч камеры идёт сквозь влажный воздух, на каждом шаге считаем солнце из проёма и конусы ламп */
export function makeScatter(tSky) {
  return new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, defines: { STEPS: 16 },
    uniforms: { tDepth: { value: null }, uIPV: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uSun: { value: SUN }, uTime: { value: 0 }, uDen: { value: 1 }, uLamp: { value: 1 }, uHead: { value: 0 }, uMist: { value: 0 }, uFrame: { value: 0 }, tSky: { value: tSky }, uCarX: { value: new THREE.Vector3() } },
    vertexShader: VS, fragmentShader: SKY_GLSL + /* glsl */`
    varying vec2 vUv;uniform sampler2D tDepth;uniform mat4 uIPV;uniform vec3 uCam,uSun;uniform float uTime,uDen,uLamp,uHead,uMist,uFrame;uniform vec3 uCarX;
    float h(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
    float band(float x,float a,float b,float s){return smoothstep(a-s,a+s,x)*(1.-smoothstep(b-s,b+s,x));}
    float sunVis(vec3 p){if(p.z<${BACK_Z.toFixed(1)})return 1.;float t=(${BACK_Z.toFixed(1)}-p.z)/uSun.z;vec3 q=p+uSun*t;float s=.02+t*.012;float o=band(q.x,-1.7,2.1,s)+band(q.x,2.6,6.15,s)+band(q.x,-5.15,-2.2,s)*(1.-smoothstep(1.85-s,1.85+s,q.y));o*=1.-smoothstep(3.4-s,3.4+s,q.y);
      vec3 r=vec3(1./1.02,1./.95,1./2.45),a=(p-vec3(0.,.42,0.))*r,d=uSun*r;float b=dot(a,d),dd=dot(d,d),m=sqrt(max(dot(a,a)-b*b/dd,0.));return o*mix(1.,smoothstep(.85,1.1,m),step(0.,b*-1.));}
    vec3 cone(vec3 p,vec3 lp,vec3 ld,float ca,float cb,vec3 c){vec3 v=p-lp;float d2=dot(v,v);float k=smoothstep(ca,cb,dot(v,ld)/sqrt(d2));return c*k/(d2+.35);}
    float hg(float m,float g){return .0795775*(1.-g*g)/pow(1.+g*g-2.*g*m,1.5);}
    void main(){float z=texture2D(tDepth,vUv).x;vec4 w=uIPV*vec4(vUv*2.-1.,z*2.-1.,1.);vec3 wp=w.xyz/w.w,rd=wp-uCam;float dist=length(rd);rd/=dist;if(z>=1.)dist=400.;
      bool yard=uCam.z<${BACK_Z.toFixed(1)};float inside=yard?dist:(rd.z<0.)?min(dist,(${BACK_Z.toFixed(1)}-uCam.z)/rd.z):dist;float L=clamp(inside,0.,20.),ds=L/float(STEPS);float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+uFrame*5.588,vec2(.06711056,.00583715))));
      float mu=dot(rd,uSun),pSun=hg(mu,.62)*.8+hg(mu,-.1)*.2;float T=1.;vec3 S=vec3(0.);float cy=cos(uCarX.z),sy=sin(uCarX.z);
      for(int i=0;i<STEPS;i++){vec3 p=uCam+rd*(float(i)+j)*ds;float n=vn(p*vec3(.9,1.5,.9)+vec3(uTime*.12,-uTime*.10,uTime*.17))*.65+vn(p*2.7-vec3(uTime*.2,uTime*.05,0.))*.35;
        float den=uDen*(.011+.022*exp(-p.y*1.9)+uMist*.16*exp(-max(p.y-.3,0.)*1.1))*mix(.35,1.65,n);
        vec3 Li=vec3(1.,.78,.56)*4.6*(p.z<${BACK_Z.toFixed(1)}?.05:sunVis(p))*pSun;
        Li+=cone(p,vec3(0.,3.6,.8),vec3(0.,-1.,0.),.38,.86,vec3(.50,.86,1.)*3.4)*uLamp;
        Li+=(cone(p,vec3(-4.45,3.0,1.0),vec3(0.,-1.,0.),.3,.8,vec3(1.,.48,.16)*3.)+cone(p,vec3(-4.55,3.0,-4.7),vec3(0.,-1.,0.),.3,.8,vec3(1.,.48,.16)*3.))*uLamp;
        if(uHead>.01){for(int k=-1;k<=1;k+=2){vec3 lp=vec3(.62*float(k),.58,2.2),ld=normalize(vec3(.05*float(k),-.05,1.));lp.xz=mat2(cy,-sy,sy,cy)*lp.xz+uCarX.xy;ld.xz=mat2(cy,-sy,sy,cy)*ld.xz;Li+=cone(p,lp,ld,.93,.985,vec3(.75,.9,1.)*4.5)*uHead;}}
        Li+=vec3(.012,.02,.03);float a=exp(-den*ds);S+=T*Li*(1.-a);T*=a;}
      if(dist>inside+.01){float d=min(dist-inside,90.);vec3 bR=vec3(5.8,13.5,33.1)*1.1e-4;vec3 ext=exp(-(bR+vec3(.0030))*d);float e=(ext.r+ext.g+ext.b)/3.;vec3 hz=skyAt(normalize(vec3(rd.x,max(rd.y,.0)+.035,rd.z)))*.016+vec3(.010,.018,.028);S+=T*hz*(1.-ext);T*=e;}
      gl_FragColor=vec4(S,T);}` });
}

export const compositeMat = () => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tC: { value: null }, tD: { value: null }, tF: { value: null }, tS: { value: null }, uPx: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2() } }, vertexShader: VS, fragmentShader: /* glsl */`
  varying vec2 vUv;uniform sampler2D tC,tD,tF,tS;uniform vec2 uPx,nf;float lin(float z){return nf.x*nf.y/(nf.y-z*(nf.y-nf.x));}
  void main(){float d=lin(texture2D(tD,vUv).x);vec4 f=vec4(0.),s=vec4(0.);float w=0.;for(int i=-1;i<=1;i++)for(int k=-1;k<=1;k++){vec2 o=vec2(i,k)*uPx;float dd=lin(texture2D(tD,vUv+o).x);float q=1./(.02+abs(dd-d)/d)*(i==0&&k==0?1.5:1.);f+=texture2D(tF,vUv+o)*q;s+=texture2D(tS,vUv+o)*q;w+=q;}f/=w;s/=w;
   vec3 c=min(texture2D(tC,vUv).rgb,vec3(40.));c=c*f.a+f.rgb;c=c*(1.-s.a)+s.rgb;gl_FragColor=vec4(c,1.);}` });

/** Финал: движение, плёночная кривая, цвет, виньетка, зерно */
export const gradeShader = { uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uMove: { value: 0 }, uFade: { value: 0 }, uAsp: { value: 1 }, uExp: { value: 1 }, uFlash: { value: 0 } }, vertexShader: VS, fragmentShader: /* glsl */`
  varying vec2 vUv;uniform sampler2D tDiffuse;uniform float uT,uMove,uFade,uAsp,uExp,uFlash;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+uT)*43758.5453);}
  vec3 aces(vec3 x){const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=a*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);return clamp(b*x,0.,1.);}
  void main(){vec2 c=vUv-.5;float r=length(c*vec2(uAsp,1.));vec3 col=vec3(0.);float j=h(vUv);if(uMove>.004){for(int i=0;i<8;i++){float k=(float(i)+j)/8.;vec2 u=.5+c*(1.-uMove*k*.22);col+=vec3(texture2D(tDiffuse,u+c*uMove*.012).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-c*uMove*.012).b);}col/=8.;}else{float a=.0016*r;col=vec3(texture2D(tDiffuse,vUv+c*a).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-c*a).b);}
   col*=uExp;{float bl=max(col.b-max(col.r,col.g),0.);col.r=max(col.r-bl*.42,0.);col.g+=bl*.12;float mg=max(min(col.r,col.b)-col.g,0.);col.r-=mg*.45;col.b-=mg*.35;col.g+=mg*.35;}col=aces(col*1.72);float l=dot(col,vec3(.2126,.7152,.0722));col=mix(vec3(l),col,.9);col=mix(col,col*vec3(.86,1.02,1.06)+vec3(.0,.006,.008),1.-smoothstep(0.,.38,l));col=mix(col,col*vec3(1.03,1.,.95),smoothstep(.4,1.,l));col=pow(max(col,0.),vec3(1.17));
   col*=1.-smoothstep(.42,1.15,r)*.55;col=mix(col*12.92,1.055*pow(max(col,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,col));col+=(h(vUv+.37)-.5)*.028;col=mix(col,vec3(.86,.97,1.),uFlash);gl_FragColor=vec4(col*(1.-uFade),1.);}` };
