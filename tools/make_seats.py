"""Текстуры сидений: цвет, нормали и шероховатость рисуются кодом. Запуск: python tools/make_seats.py <папка public/assets>
Развёртка: по горизонтали поперёк кресла (0..1), по вертикали от переднего края подушки до верха подголовника."""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
out, W, H = sys.argv[1], 1024, 2048
rng = np.random.default_rng(46)
y, x = np.mgrid[0:H, 0:W].astype(np.float32); u, v = x / W, y / H

def noise(sx, sy=None): return nd.zoom(rng.random((H // (sy or sx) + 3, W // sx + 3), dtype=np.float32), (sy or sx, sx), order=3)[:H, :W]
def ss(a, b, t): t = np.clip((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def seam(d, h, w=3.2):
    """Шов: канавка и валики ткани по бокам. d в пикселях"""
    return h - np.exp(-(d / w) ** 2) * .9 + np.exp(-((np.abs(d) - 9) / 6) ** 2) * .28
def stitch(d, along, off=8, step=17):
    """Строчка: наклонные стежки на расстоянии off от шва"""
    t = (along / step) % 1; return np.exp(-((np.abs(d) - off) / 1.7) ** 4) * ss(.12, .24, t) * (1 - ss(.72, .84, t))

def seat(kind):
    # граница вставки: шире на подушке, уже у плеч
    edge = .285 - .035 * np.cos((v - .2) * 7) if kind == 'front' else np.full_like(u, .10)
    c = np.abs(u - .5) if kind == 'front' else np.abs(((u * 2) % 1) - .5) * 1.0
    half = (.5 - edge) if kind == 'front' else np.full_like(u, .375)
    ins = c < half; d = (c - half) * W * (1 if kind == 'front' else .5)
    # тканая вставка: диагональное плетение
    a = np.sin((x + y) * np.pi / 4.0) * np.sin((x - y) * np.pi / 4.0); weave = a * .16 + (noise(3) - .5) * .12
    # подушечки вставки: поперечные валики
    rows = 22; q = (v * rows) % 1; bolst = np.abs(np.sin(q * np.pi)) ** .42; rowd = (np.minimum(q, 1 - q)) * H / rows
    # замша по бокам: мелкий ворс и крупные разводы
    nap = (noise(2) - .5) * .16 + (noise(5) - .5) * .12; brush = noise(90, 60) * .6 + noise(34, 40) * .4
    h = np.where(ins, bolst * 1.5 + weave, 1.45 + nap)
    h = np.where(ins, seam(rowd, h, 2.6), h); h = seam(d, h)
    col = np.where(ins[..., None], np.array([26, 27, 29], np.float32), np.array([122, 16, 14], np.float32))
    col = col * np.where(ins, 1 + weave * 1.5, .84 + brush * .3 + nap * .8)[..., None]
    st = stitch(d, y); extra = np.zeros_like(u)
    if kind == 'front':
        # дополнительный шов по боковой поддержке и отстрочка у подголовника
        d2 = (np.abs(u - .5) - .40) * W; out2 = np.abs(u - .5) > .33; h = np.where(out2, seam(d2, h), h); st = np.maximum(st, stitch(d2, y) * out2)
        for yy in (.45, .815): d3 = (v - yy) * H; h = seam(d3, h, 4); st = np.maximum(st, stitch(d3, x))
    else: h = seam((u - .5) * W, h, 4); d4 = (v - .5) * H; h = seam(d4, h, 5)
    # потёртости там, где садятся
    wear = np.clip(noise(120, 90) - .45, 0, 1) * 1.1
    col = col * (1 + wear * .22)[..., None]; col = col * (1 - st[..., None]) + np.array([214, 205, 190], np.float32) * st[..., None]; h = h + st * .55
    ao = np.clip(1 - (nd.gaussian_filter(h, 9) - h) * .55, .35, 1.08); col = col * ao[..., None]
    g = nd.gaussian_filter(h, .8); nx, ny = -nd.sobel(g, 1) * .34, nd.sobel(g, 0) * .34; n = np.dstack([nx, ny, np.ones_like(nx)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    rough = np.where(ins, .86, .9 - brush * .08) - wear * .1 - st * .25
    save(col, f'seat_{kind}_c'); save(n * 127.5 + 127.5, f'seat_{kind}_n'); save(np.dstack([ao * 235, rough * 255, np.zeros_like(rough)]), f'seat_{kind}_orm', 1024)

def belt():
    """Ремень: плотное плетение ёлочкой и край"""
    w, hh = 128, 512; yy, xx = np.mgrid[0:hh, 0:w].astype(np.float32); z = np.abs(((xx / 16) % 1) - .5) * 16; h = np.sin((yy + z) * np.pi / 3) * .5; e = np.minimum(xx, w - 1 - xx); h = h + np.exp(-((e - 7) / 3) ** 2) * 1.2
    col = np.ones((hh, w, 3), np.float32) * np.array([30, 31, 34], np.float32) * (1 + h * .2)[..., None]
    n = np.dstack([-nd.sobel(h, 1, mode='wrap') * .2, nd.sobel(h, 0, mode='wrap') * .2, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True); save(col, 'belt_c'); save(n * 127.5 + 127.5, 'belt_n')

def shell():
    """Карбон: саржа 2x2"""
    s = 512; yy, xx = np.mgrid[0:s, 0:s]; cx, cy = xx // 16, yy // 16; over = ((cx + cy) % 4) < 2; fx, fy = (xx % 16) / 16, (yy % 16) / 16; h = np.where(over, np.sin(fy * np.pi), np.sin(fx * np.pi)); fib = np.where(over, np.sin(yy * 2.4), np.sin(xx * 2.4)) * .08
    col = np.dstack([np.where(over, 34, 17) * (.6 + h * .5 + fib)] * 3) * np.array([1, 1.02, 1.06]); save(col.astype(np.float32), 'shell_c')

def save(a, name, size=None):
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    if size: im = im.resize((size // 2, size), Image.LANCZOS)
    p = os.path.join(out, name + '.webp'); im.save(p, quality=86, method=6); print(name, os.path.getsize(p) // 1024, 'KB')

seat('front'); seat('rear'); belt(); shell()
