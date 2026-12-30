"""OBJ (ZModeler) -> GLB: колёса отдельными узлами, без студийных декораций, с очищенной ливреей.
Запуск: python tools/build_model.py <папка с OBJ> <папка public/assets>"""
import sys, os, io, json, struct
import numpy as np
from PIL import Image, ImageFilter, ImageDraw, ImageFont
from scipy import ndimage as nd

src, out = sys.argv[1], sys.argv[2]
obj = [f for f in os.listdir(src) if f.lower().endswith('.obj')][0]
V, VT, VN, faces, mat = [], [], [], {}, None
for l in open(os.path.join(src, obj), encoding='latin1'):
    p = l.split()
    if not p: continue
    if p[0] == 'v': V.append([float(x) for x in p[1:4]])
    elif p[0] == 'vt': VT.append([float(x) for x in p[1:3]])
    elif p[0] == 'vn': VN.append([float(x) for x in p[1:4]])
    elif p[0] == 'usemtl': mat = p[1]
    elif p[0] == 'f':
        c = [tuple(int(i) - 1 if i else -1 for i in (x + '//').split('/')[:3]) for x in p[1:]]
        for i in range(1, len(c) - 1): faces.setdefault(mat, []).append((c[0], c[i], c[i + 1]))
V, VT, VN = (np.array(a, np.float32) for a in (V, VT, VN))
VT[:, 1] = 1 - VT[:, 1]

SKIP = {'carshadow', 'Bkgr', 'Flogo1', 'Flogo2', 'floor'}
WHEEL = {'bmw_RIM_chrome', 'bmw_RIM_plastic', 'bmw_RIM', 'bmw_TIRE', 'bmw_TIRE2'}
AXLE = {'F': 1.56, 'R': -1.39}

def livery(path):
    """Текстура кузова содержит нарисованные блики. Оставляем только рисунок: серебро, синий, белая окантовка."""
    im = Image.open(path).convert('RGB').resize((2048, 2048), Image.LANCZOS)
    a = np.asarray(im, np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    blue = nd.gaussian_filter(b - r, 1.2) > 26
    blue = nd.binary_closing(blue, iterations=5) | blue
    blue = nd.binary_fill_holes(blue)
    lab, n = nd.label(blue)
    size = nd.sum(blue, lab, range(1, n + 1))
    blue = np.isin(lab, 1 + np.nonzero(size > 1500)[0])
    soft = np.clip(nd.gaussian_filter(blue.astype(np.float32), 1.6), 0, 1)
    d_out = nd.distance_transform_edt(~blue)
    edge = np.clip(1 - np.abs(d_out - 4) / 3.5, 0, 1) * (~blue)
    bright = nd.maximum_filter(np.minimum(np.minimum(r, g), b), 9) > 150
    edge = nd.gaussian_filter(edge * bright, .7)
    base = np.ones_like(a) * np.array([168, 171, 174], np.float32)
    col = base * (1 - soft[..., None]) + np.array([9, 34, 150], np.float32) * soft[..., None]
    col = col * (1 - edge[..., None]) + np.array([240, 243, 246], np.float32) * edge[..., None]
    return Image.fromarray(col.clip(0, 255).astype(np.uint8)), Image.fromarray((soft * 255).astype(np.uint8))

def plate():
    im = Image.new('RGB', (1024, 512), (236, 238, 236)); d = ImageDraw.Draw(im)
    f = lambda s: ImageFont.truetype('C:/Windows/Fonts/bahnschrift.ttf', s)
    d.rounded_rectangle((16, 16, 1007, 495), 44, outline=(24, 26, 30), width=12)
    t = Image.new('L', (1400, 400), 0); ImageDraw.Draw(t).text((700, 200), 'NFS MW', font=f(330), fill=255, anchor='mm'); t = t.crop(t.getbbox()).resize((850, 300), Image.LANCZOS)
    im.paste((255, 255, 255), (84, 103), t); im.paste((150, 152, 150), (92, 111), t); im.paste((20, 23, 28), (87, 106), t)
    for x in (140, 884):
        for y in (50, 462): d.ellipse((x - 13, y - 13, x + 13, y + 13), fill=(120, 122, 122), outline=(60, 62, 62), width=3)
    return im

def group(fs, pivot=(0, 0, 0)):
    idx, keys, pos, nor, uv = [], {}, [], [], []
    for t in fs:
        for k in t:
            if k not in keys:
                keys[k] = len(pos); pos.append(V[k[0]] - np.array(pivot, np.float32))
                uv.append(VT[k[1]] if k[1] >= 0 else (0, 0)); nor.append(VN[k[2]] if k[2] >= 0 else (0, 1, 0))
            idx.append(keys[k])
    n = np.array(nor, np.float32); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
    return np.array(pos, np.float32), n, np.array(uv, np.float32), np.array(idx, np.uint32)

blob = bytearray(); G = dict(asset={'version': '2.0', 'generator': 'boks21', 'copyright': 'BMW M3 GTR E46 model by Alex.Ka'}, scene=0,
    scenes=[{'nodes': [0]}], nodes=[{'name': 'car', 'children': []}], meshes=[], materials=[], textures=[], images=[], samplers=[{'wrapS': 10497, 'wrapT': 10497, 'minFilter': 9987, 'magFilter': 9729}], accessors=[], bufferViews=[], buffers=[])
def view(b, target=None):
    while len(blob) % 4: blob.append(0)
    v = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(b)}
    if target: v['target'] = target
    blob.extend(b); G['bufferViews'].append(v); return len(G['bufferViews']) - 1
def acc(a, typ, target):
    x = {'bufferView': view(a.tobytes(), target), 'componentType': 5125 if a.dtype == np.uint32 else 5126, 'count': len(a), 'type': typ}
    if typ == 'VEC3': x['min'] = a.min(0).tolist(); x['max'] = a.max(0).tolist()
    G['accessors'].append(x); return len(G['accessors']) - 1
def tex(im, fmt='JPEG'):
    b = io.BytesIO(); im.save(b, fmt, **({'quality': 90} if fmt == 'JPEG' else {'optimize': True}))
    G['images'].append({'bufferView': view(b.getvalue()), 'mimeType': 'image/' + fmt.lower()})
    G['textures'].append({'source': len(G['images']) - 1, 'sampler': 0}); return len(G['textures']) - 1

mtl, cur = {}, None
for l in open(os.path.join(src, obj[:-3] + 'mtl'), encoding='latin1'):
    if l.startswith('newmtl'): cur = l.split()[1]; mtl[cur] = None
    elif l.startswith('map_Kd') and not mtl[cur]: mtl[cur] = l[7:].strip()
files = {f.lower(): f for f in os.listdir(src)}; tcache = {}
skin, mask = livery(os.path.join(src, files['bmw skin.jpg']))
mask.save(os.path.join(out, 'livery_mask.png'), optimize=True)
def material(m):
    x = {'name': m, 'pbrMetallicRoughness': {}, 'doubleSided': True}
    f = mtl.get(m)
    if f and f.lower() in files:
        k = f.lower()
        if k not in tcache:
            if k == 'bmw skin.jpg': tcache[k] = tex(skin)
            elif k == 'bmw plate.jpg': tcache[k] = tex(plate())
            else:
                im = Image.open(os.path.join(src, files[k]))
                alpha = k.endswith('.png')
                im = im.convert('RGBA' if alpha else 'RGB')
                if max(im.size) <= 256: im = im.resize((im.width * 2, im.height * 2), Image.LANCZOS)
                tcache[k] = tex(im, 'PNG' if alpha else 'JPEG')
        x['pbrMetallicRoughness']['baseColorTexture'] = {'index': tcache[k]}
    G['materials'].append(x); return len(G['materials']) - 1
def node(name, fs, m, parent=0, pivot=(0, 0, 0)):
    p, n, u, i = group(fs, pivot)
    G['meshes'].append({'name': name, 'primitives': [{'attributes': {'POSITION': acc(p, 'VEC3', 34962), 'NORMAL': acc(n, 'VEC3', 34962), 'TEXCOORD_0': acc(u, 'VEC2', 34962)}, 'indices': acc(i, 'SCALAR', 34963), 'material': m}]})
    G['nodes'].append({'name': name, 'mesh': len(G['meshes']) - 1}); G['nodes'][parent].setdefault('children', []).append(len(G['nodes']) - 1)

def islands(fs):
    """Связанные куски сетки: вершины сшиваются по координатам"""
    key, par = {}, []
    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    def vid(k):
        q = tuple(np.round(V[k[0]] * 500).astype(int))
        if q not in key: key[q] = len(par); par.append(len(par))
        return key[q]
    ids = [[vid(k) for k in t] for t in fs]
    for a, b, c in ids: par[find(b)] = find(a); par[find(c)] = find(a)
    out = {}
    for t, i in zip(fs, ids): out.setdefault(find(i[0]), []).append(t)
    return list(out.values())

def cabin(fs):
    """Старое кресло и шланг убираем (кресла сделаны заново в web/src/scene/seats.js), огнетушитель переезжает к ногам пассажира."""
    keep = []
    for isl in islands(fs):
        ids = sorted({k[0] for t in isl for k in t}); lo, hi = V[ids].min(0), V[ids].max(0)
        if len(isl) > 150 and lo[0] > .1 and hi[2] < .34: continue
        if len(isl) > 60 and lo[1] > .35 and hi[0] > .8 and lo[0] > -.3: continue
        if lo[0] > -.5 and hi[0] < -.25 and hi[1] < .43 and lo[2] > -.15 and hi[2] < .43: V[ids, 2] += .52
        keep += isl
    return keep

wheels = {}
for s, x in (('L', .86), ('R', -.86)):
    for a, z in AXLE.items():
        G['nodes'].append({'name': f'wheel_{a}{s}', 'translation': [x, .34, z], 'children': []}); wheels[a + s] = len(G['nodes']) - 1
        G['nodes'][0]['children'].append(wheels[a + s])
for m, fs in faces.items():
    if m in SKIP: continue
    if m == 'bmw_INTERIOR_mate': fs = cabin(fs)
    mi = material(m)
    if m in WHEEL:
        parts = {}
        for t in fs:
            c = V[[k[0] for k in t]].mean(0); parts.setdefault(('F' if c[2] > 0 else 'R') + ('L' if c[0] > 0 else 'R'), []).append(t)
        for k, f in parts.items():
            node(f'{m}_{k}', f, mi, wheels[k], (.86 if k[1] == 'L' else -.86, .34, AXLE[k[0]]))
    else: node(m, fs, mi)
while len(blob) % 4: blob.append(0)
G['buffers'] = [{'byteLength': len(blob)}]
j = json.dumps(G, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
with open(os.path.join(out, 'car.glb'), 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(blob)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(blob), 0x004E4942) + blob)
print('car.glb', os.path.getsize(os.path.join(out, 'car.glb')) // 1024, 'KB', len(G['meshes']), 'meshes')
