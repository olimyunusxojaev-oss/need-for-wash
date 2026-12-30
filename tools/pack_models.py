# Собирает из исходников Poly Haven (CC0) две библиотеки: garage.glb и yard.glb. Геометрия квантуется, текстуры в webp
import json,sys,os,io,struct,re
import numpy as np
from PIL import Image
SRC,OUT=sys.argv[1],sys.argv[2]
CT={5121:np.uint8,5123:np.uint16,5125:np.uint32,5126:np.float32}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
class G:
    def __init__(s,n):
        s.n=n; s.d=os.path.join(SRC,n); s.g=json.load(open(os.path.join(s.d,n+'.gltf'))); s.b=[open(os.path.join(s.d,b['uri']),'rb').read() for b in s.g['buffers']]; s.w={}
        def walk(i,M):
            x=s.g['nodes'][i]; W=M@s.mat(x); s.w[i]=W
            for c in x.get('children',[]): walk(c,W)
        for r in s.g['scenes'][s.g.get('scene',0)]['nodes']: walk(r,np.eye(4))
    @staticmethod
    def mat(x):
        if 'matrix' in x: return np.array(x['matrix'],float).reshape(4,4).T
        t=x.get('translation',[0,0,0]); q=x.get('rotation',[0,0,0,1]); k=x.get('scale',[1,1,1]); a,b,c,d=q
        R=np.array([[1-2*(b*b+c*c),2*(a*b-c*d),2*(a*c+b*d)],[2*(a*b+c*d),1-2*(a*a+c*c),2*(b*c-a*d)],[2*(a*c-b*d),2*(b*c+a*d),1-2*(a*a+b*b)]]); M=np.eye(4); M[:3,:3]=R*np.array(k); M[:3,3]=t; return M
    def acc(s,i):
        a=s.g['accessors'][i]; v=s.g['bufferViews'][a['bufferView']]; t=CT[a['componentType']]; n=NC[a['type']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); st=v.get('byteStride',0); sz=np.dtype(t).itemsize*n
        if st and st!=sz: return np.stack([np.frombuffer(s.b[v['buffer']],t,n,o+k*st) for k in range(a['count'])])
        return np.frombuffer(s.b[v['buffer']],t,a['count']*n,o).reshape(-1,n)
    def parts(s,sel,M=np.eye(4),local=False,ren=None):
        for i,x in enumerate(s.g['nodes']):
            if 'mesh' not in x or not sel(x): continue
            W=s.w[i].copy()
            if local: W[:3,3]-=np.array(local)
            W=M@W; N=np.linalg.inv(W[:3,:3]).T
            for p in s.g['meshes'][x['mesh']]['primitives']:
                A=p['attributes']; P=s.acc(A['POSITION']).astype(float)@W[:3,:3].T+W[:3,3]; n=s.acc(A['NORMAL']).astype(float)@N.T; n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
                yield (s.n,ren(p.get('material',0)) if ren else p.get('material',0),P,n,s.acc(A['TEXCOORD_0']).astype(float) if 'TEXCOORD_0' in A else np.zeros((len(P),2)),s.acc(p['indices']).ravel().astype(np.int64))
def T(x=0,y=0,z=0,ry=0,rx=0,rz=0,s=1):
    a,b,c=[np.radians(v) for v in (rx,ry,rz)]; Rx=np.array([[1,0,0],[0,np.cos(a),-np.sin(a)],[0,np.sin(a),np.cos(a)]]); Ry=np.array([[np.cos(b),0,np.sin(b)],[0,1,0],[-np.sin(b),0,np.cos(b)]]); Rz=np.array([[np.cos(c),-np.sin(c),0],[np.sin(c),np.cos(c),0],[0,0,1]]); M=np.eye(4); M[:3,:3]=Ry@Rx@Rz*s; M[:3,3]=[x,y,z]; return M
class Pack:
    def __init__(s): s.j={'asset':{'version':'2.0','generator':'pack.py','copyright':'Models: Poly Haven, CC0'},'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'accessors':[],'bufferViews':[],'materials':[],'textures':[],'images':[],'samplers':[{'magFilter':9729,'minFilter':9987,'wrapS':10497,'wrapT':10497}],'extensionsUsed':['KHR_mesh_quantization','EXT_texture_webp'],'extensionsRequired':['KHR_mesh_quantization','EXT_texture_webp']}; s.bin=bytearray(); s.im={}; s.mt={}; s.tri={}
    def view(s,b,t=None):
        while len(s.bin)%4: s.bin+=b'\0'
        v={'buffer':0,'byteOffset':len(s.bin),'byteLength':len(b)}; v.update({'target':t} if t else {}); s.bin+=b; s.j['bufferViews'].append(v); return len(s.j['bufferViews'])-1
    def tex(s,m,info,size,q):
        im=m.g['images'][m.g['textures'][info['index']]['source']]['uri']; k=(m.n,im)
        if k not in s.im:
            i=Image.open(os.path.join(m.d,im)); i=i.convert('RGBA' if 'A' in i.getbands() else 'RGB'); i.thumbnail((size,size),Image.LANCZOS); f=io.BytesIO(); i.save(f,'WEBP',quality=q,method=4); s.j['images'].append({'bufferView':s.view(f.getvalue()),'mimeType':'image/webp'}); s.j['textures'].append({'sampler':0,'extensions':{'EXT_texture_webp':{'source':len(s.j['images'])-1}}}); s.im[k]=len(s.j['textures'])-1
        return {'index':s.im[k]}
    def mat(s,m,i,size):
        k=(m.n,i)
        if k in s.mt: return s.mt[k]
        idx=int(str(i).split(':')[0]); o=m.g['materials'][idx]; p=o.get('pbrMetallicRoughness',{}); r={'name':o['name']+(':'+str(i).split(':')[1] if ':' in str(i) else ''),'pbrMetallicRoughness':{}}; q=r['pbrMetallicRoughness']
        for f in ('baseColorFactor','metallicFactor','roughnessFactor'):
            if f in p: q[f]=p[f]
        if 'baseColorTexture' in p: q['baseColorTexture']=s.tex(m,p['baseColorTexture'],size,78)
        if 'metallicRoughnessTexture' in p: q['metallicRoughnessTexture']=s.tex(m,p['metallicRoughnessTexture'],size//2,72); r['occlusionTexture']=dict(q['metallicRoughnessTexture'])
        if 'normalTexture' in o: r['normalTexture']=s.tex(m,o['normalTexture'],size,74)
        if 'emissiveFactor' in o: r['emissiveFactor']=o['emissiveFactor']
        for f in ('alphaMode','alphaCutoff','doubleSided'):
            if f in o: r[f]=o[f]
        s.j['materials'].append(r); s.mt[k]=len(s.j['materials'])-1; return s.mt[k]
    def add(s,name,parts,models,size):
        by={}
        for n,m,P,N,U,I in parts: by.setdefault((n,m),[]).append((P,N,U,I))
        if not by: raise SystemExit('пусто '+name)
        allP=np.concatenate([a[0] for l in by.values() for a in l]); mn,mx=allP.min(0),allP.max(0); c=(mn+mx)/2; k=float((mx-mn).max()/2) or 1; prims=[]; tri=0
        for (n,m),l in by.items():
            o=0; Ps=[];Ns=[];Us=[];Is=[]
            for P,N,U,I in l: Ps.append(P);Ns.append(N);Us.append(U);Is.append(I+o);o+=len(P)
            P,N,U,I=np.concatenate(Ps),np.concatenate(Ns),np.concatenate(Us),np.concatenate(Is)
            if name in EPS: P,N,U,I=thin(P,N,U,I,EPS[name])
            P=np.round((P-c)/k*32767).clip(-32767,32767).astype(np.int16); N=np.round(N*127).astype(np.int8); U=U.astype(np.float32); tri+=len(I)//3
            key=np.concatenate([P.view(np.uint8).reshape(len(P),-1),N.view(np.uint8).reshape(len(N),-1),U.view(np.uint8).reshape(len(U),-1)],1); _,ix,inv=np.unique(key.view(np.dtype((np.void,key.shape[1]))).ravel(),return_index=True,return_inverse=True); P,N,U,I=P[ix],N[ix],U[ix],inv.ravel()[I]
            def ac(b,ct,t,cnt,tg,**e): s.j['accessors'].append({'bufferView':s.view(b,tg),'componentType':ct,'type':t,'count':cnt,**e}); return len(s.j['accessors'])-1
            z=len(P); A={}
            for nm,D,ct,dt in (('POSITION',P,5122,np.int16),('NORMAL',N,5120,np.int8)):
                pad=np.zeros((z,4),dt); pad[:,:3]=D; v=s.view(pad.tobytes(),34962); s.j['bufferViews'][v]['byteStride']=pad.itemsize*4; e={'min':D.min(0).tolist(),'max':D.max(0).tolist()} if nm=='POSITION' else {}; s.j['accessors'].append({'bufferView':v,'componentType':ct,'normalized':True,'type':'VEC3','count':z,**e}); A[nm]=len(s.j['accessors'])-1
                if e: s.j['accessors'][-1]['min']=[int(x) for x in D.min(0)]; s.j['accessors'][-1]['max']=[int(x) for x in D.max(0)]
            A['TEXCOORD_0']=ac(U.tobytes(),5126,'VEC2',z,34962); big=z>65535; ii=ac(I.astype(np.uint32 if big else np.uint16).tobytes(),5125 if big else 5123,'SCALAR',len(I),34963); prims.append({'attributes':A,'indices':ii,'material':s.mat(models[n],m,size)})
        s.j['meshes'].append({'name':name,'primitives':prims}); s.j['nodes'].append({'name':name,'mesh':len(s.j['meshes'])-1,'translation':c.tolist(),'scale':[k]*3}); s.j['scenes'][0]['nodes'].append(len(s.j['nodes'])-1); s.tri[name]=(tri,(mx-mn).round(2).tolist(),mn.round(2).tolist())
    def save(s,f):
        while len(s.bin)%4: s.bin+=b'\0'
        s.j['buffers']=[{'byteLength':len(s.bin)}]; j=json.dumps(s.j,separators=(',',':')).encode(); j+=b' '*(-len(j)%4); open(f,'wb').write(struct.pack('<III',0x46546C67,2,12+8+len(j)+8+len(s.bin))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(s.bin),0x004E4942)+bytes(s.bin)); print(os.path.basename(f),round(os.path.getsize(f)/1e6,2),'МБ, треугольников',sum(t[0] for t in s.tri.values()),'материалов',len(s.j['materials']))
        for n,t in s.tri.items(): print('  ',n,*t)
# Прореживание: вершины в одной ячейке сетки сливаются в одну точку, швы развёртки остаются без щелей
EPS={'plastic_crate_03':.006,'metal_jerrycan':.006,'tool_cart':.006,'power_box_01':.005,'portable_generator':.007,'ladder_sectioned_01':.008,'cardboard_box_01':.014,'pipe_wrench':.005,'rusted_wheel_rim_01':.007,'metal_tool_chest':.005,'metal_toolbox':.005,'korean_fire_extinguisher_01':.007,'hanging_industrial_lamp':.012,'multi_cleaner_bottle':.005,'multi_cleaner_5_litre':.005,'lubricant_spray':.004,'all_purpose_cleaner':.006,'street_lamp_01':.02,'concrete_road_barrier_02':.03,'aircon':.012,'pole':.03,'modular_fire_escape':.02,'covered_car':.03,'utility_box_02':.012,'trash_rust':.015,'metal_trash_can':.012,'factory':.022,'flats':.022,'fence':.012}
def thin(P,N,U,I,e):
    c=np.round(P/e).astype(np.int64); _,inv=np.unique(c,axis=0,return_inverse=True); inv=inv.ravel(); n=inv.max()+1; cnt=np.bincount(inv,minlength=n)[:,None]
    A=np.stack([np.bincount(inv,P[:,k],n) for k in range(3)],1)/cnt; T=inv[I].reshape(-1,3); ok=(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,0]!=T[:,2]); I=I.reshape(-1,3)[ok]
    key=np.concatenate([inv[:,None],np.round(N*2.2).astype(np.int64),np.round(U*160).astype(np.int64)],1); _,ix,k2=np.unique(key,axis=0,return_index=True,return_inverse=True); return A[inv][ix],N[ix],U[ix],k2.ravel()[I].ravel()
rx=lambda r: (lambda x: re.search(r,x['name']))
# ---------- гараж
g=Pack()
for n,size,sel in [('metal_tool_chest',1024,'.'),('tool_cart',1024,'.'),('worn_metal_rack',1024,'.'),('old_tyre',1024,'.'),('Barrel_01',1024,'.'),('barrel_03',1024,'.'),('metal_jerrycan',512,'.'),('metal_toolbox',512,'.'),('oil_tin',512,'.'),('lubricant_spray',256,'.'),('multi_cleaner_5_litre',512,'.'),('multi_cleaner_bottle',256,'.'),('all_purpose_cleaner',256,'.'),('plastic_container',512,'.'),('korean_fire_extinguisher_01',512,'.'),('power_box_01',1024,'.'),('hanging_industrial_lamp',512,'.'),('mounted_fluorescent_lights',512,'_f$'),('cardboard_box_01',512,'.'),('plastic_crate_03',512,'.'),('bench_vice_01',512,'.'),('Drill_01',512,'.'),('pipe_wrench',256,'.'),('ladder_sectioned_01',512,'.'),('metal_office_desk',1024,'.'),('portable_generator',1024,'.'),('rusted_wheel_rim_01',512,'.'),('metal_trash_can',512,'^metal_trash_can(_handle.*|_lid)?$')]:
    m=G(n); off=False
    if n=='mounted_fluorescent_lights': off=[x['translation'] for x in m.g['nodes'] if x['name'].endswith('_f')][0]
    if n=='metal_trash_can': off=[x['translation'] for x in m.g['nodes'] if x['name']=='metal_trash_can'][0]
    g.add(n,list(m.parts(rx(sel),local=off)),{n:m},size)
m=G('spray_paint_bottles')
for k in ('','_dirty'): g.add('spray'+k,list(m.parts(rx('bottles%s$'%k))),{m.n:m},256)
m=G('modular_airduct_circular_01')
def one(m,name,M=np.eye(4)): t=[x for x in m.g['nodes'] if x['name']==name][0]; return list(m.parts(lambda x:x is t,M,local=t.get('translation',[0,0,0])))
g.add('duct',one(m,'modular_airduct_circular_triple')+one(m,'modular_airduct_circular_brace',T(z=.7)),{m.n:m},512); g.add('duct_fan',one(m,'modular_airduct_circular_fan'),{m.n:m},512)
g.save(os.path.join(OUT,'garage.glb'))
# ---------- двор
y=Pack()
def building(m,floors,glass,lit,x0=0):
    out=[]; N=[x for x in m.g['nodes'] if 'mesh' in x]; seed=np.random.RandomState(4)
    def cell(wall,cx,cy):
        w=[x for x in N if x['name']==wall]; assert w,wall
        t=np.array(w[0].get('translation',[0,0,0]),float); on=wall in lit and seed.rand()<lit[wall]
        out.extend(m.parts(lambda x:np.abs(np.array(x.get('translation',[0,0,0]))-t).max()<.06,T(cx,cy,0),local=t.tolist(),ren=(lambda i:'%d:lit'%i if on and i==glass else i)))
    for cy,row in floors:
        cx=x0
        for name,w in row: cx+=w; cell(name,cx,cy)
    return out
f=G('modular_factory_facade'); W='wall_window_'
bay=[W+'tall_large_0%d',W+'centered_medium_0%d',W+'tall_large_0%d',W+'centered_double_0%d']
def row(k): 
    r=[]
    for b in range(3): r+=[(W+'tall_large_0%d'%{1:1,2:2,3:4}[k],3),(W+'tall_large_0%d'%{1:1,2:2,3:4}[k],3),(W+'centered_medium_0%d'%k,3)]
    return r
low=[('wall_door_garage_double_01',9),('wall_standard_standard_01',3),('wall_door_garage_centered_01',6),('wall_door_recessed_small_01',3),('wall_door_garage_centered_01',6)]
fl=[(0,low),(3,row(1)),(6,row(2)),(9,row(3)),(12,[('crown_standard_standard_01',3)]*9),(2.93,[('cornice02_standard_standard_01',3)]*9),(8.93,[('cornice03_standard_standard_01',3)]*9)]
lit={W+'centered_medium_01':.7,W+'centered_medium_02':.35,W+'tall_large_01':.22,W+'tall_large_02':.22}
gl=[i for i,x in enumerate(f.g['materials']) if x.get('alphaMode')=='BLEND'][0]
y.add('factory',building(f,fl,gl,lit),{f.n:f},1024)
a=G('modular_urban_apartments_facade'); ga=[i for i,x in enumerate(a.g['materials']) if x.get('alphaMode')=='BLEND'][0]
r0=[('wall_standard_standard_01',3),('wall_door_centered_small_01',3),('wall_door_centered_large_01',3),('wall_door_centered_small_02',3),('wall_standard_standard_01',3)]
r=lambda k:[(W+'centered_large_0%d'%k,3),(W+'centered_small_0%d'%k,3),(W+'centered_double_0%d'%k,3),(W+'centered_small_0%d'%k,3),(W+'centered_large_0%d'%k,3)]
y.add('flats',building(a,[(0,r0),(3,r(1)),(6,r(2)),(9,r(3)),(12,[('crown_standard_standard_01',3)]*5),(2.9,[('cornice_standard_standard_01',3)]*5)],ga,{W+'centered_large_01':.8,W+'centered_double_01':.6,W+'centered_small_02':.5,W+'centered_large_02':.5,W+'centered_double_02':.4}),{a.n:a},1024)
c=G('modular_chainlink_fence'); y.add('fence',one(c,'modular_chainlink_fence_double',T(1.95))+one(c,'modular_chainlink_post_middle'),{c.n:c},1024)
for n,size in [('concrete_road_barrier_02',1024),('covered_car',1024),('utility_box_02',512),('street_lamp_01',512),('modular_fire_escape',512)]:
    m=G(n); y.add(n,list(m.parts(lambda x:True)),{n:m},size)
m=G('metal_trash_can'); o=[x['translation'] for x in m.g['nodes'] if x['name']=='metal_trash_can_rust'][0]; y.add('trash_rust',list(m.parts(rx('^metal_trash_can_rust'),local=o)),{m.n:m},512)
m=G('exterior_aircon_unit'); o=[x['translation'] for x in m.g['nodes'] if x['name'].endswith('rusted')][0]; y.add('aircon',list(m.parts(rx('rusted'),local=o)),{m.n:m},512)
m=G('rollershutter_door'); y.add('rollershutter',one(m,'rollershutter_door'),{m.n:m},1024)
m=G('modular_electricity_poles'); P=[(x['name'],[round(v,2) for v in x.get('translation',[0,0,0])]) for x in m.g['nodes'] if re.search('pole|post|wood',x['name'])]; print('столбы',P[:24])
big=[x for x in m.g['nodes'] if 'mesh' in x]; h=lambda x:[m.g['accessors'][p['attributes']['POSITION']] for p in m.g['meshes'][x['mesh']]['primitives']]; tall=sorted(big,key=lambda x:-(max(q['max'][1] for q in h(x))-min(q['min'][1] for q in h(x))))[:8]; print([(x['name'],x.get('translation'),h(x)[0]['min'],h(x)[0]['max']) for x in tall])
pole=[p for p in tall][0]; hp=max(q['max'][1] for q in h(pole)); y.add('pole',one(m,pole['name'])+one(m,'connection_large_01',T(y=hp-.75))+one(m,'connection_small_01',T(y=hp-1.75)),{m.n:m},512)
y.save(os.path.join(OUT,'yard.glb'))
