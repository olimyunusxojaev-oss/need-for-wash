"""Бесшовные PBR-наборы (цвет / нормаль / AO+шероховатость+металл) с настоящей картой высот. python tools/make_textures.py <out> <имя>"""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
out, which = sys.argv[1], sys.argv[2]
N = 2048 if which == 'floor' else 1024
rng = np.random.default_rng({'floor': 21, 'concrete': 5, 'tiles': 8, 'metal': 13}[which])
fx = np.fft.fftfreq(N)[:, None] * N; fy = np.fft.fftfreq(N)[None] * N; R = np.hypot(fx, fy); R[0, 0] = 1
def noise(beta=1.8, lo=1, hi=1e9, sx=1, sy=1):
    f = np.fft.fft2(rng.standard_normal((N, N))); r = np.hypot(fx * sx, fy * sy); r[0, 0] = 1
    a = np.real(np.fft.ifft2(f * r ** -beta * (R >= lo) * (R <= hi))); a -= a.mean(); return a / a.std()
n01 = lambda a: np.clip(a / 5 + .5, 0, 1)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
G = lambda a, s: nd.gaussian_filter(a, s, mode='wrap')
yy, xx = np.mgrid[0:N, 0:N] / N
def cracks(cells, width, warp):
    p = rng.random((cells, 2)); p = np.concatenate([p + (i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)])
    from scipy.spatial import cKDTree
    q = np.stack([yy + noise(2.2, 2) * warp, xx + noise(2.2, 2) * warp], -1).reshape(-1, 2)
    d, _ = cKDTree(p).query(q, 2, workers=2); return 1 - ss(0, width, (d[:, 1] - d[:, 0]).reshape(N, N))
def save(name, col, h, rough, metal, strength):
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength; dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    ao = np.clip(1 + (h - G(h, 6)) * 5 + (h - G(h, 24)) * 3, .25, 1)
    im = lambda a, s, q: Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(os.path.join(out, f'{name}_{s}.webp'), quality=q, method=4)
    im(col, 'c', 86); im(n * .5 + .5, 'n', 92); im(np.stack([ao, np.clip(rough, .02, 1), np.broadcast_to(metal, h.shape)], -1), 'orm', 88)
mix = lambda a, b, t: a * (1 - t[..., None]) + b * t[..., None]
C = lambda *c: np.array(c, float) / 255
if which == 'floor':
    big, mid, fine = noise(2.4, 1, 24), noise(1.6, 8, 200), noise(.6, 120)
    cr = np.maximum(cracks(9, .007, .012), cracks(34, .0035, .01) * ss(.2, 1.2, noise(2.2, 1, 12)))
    joint = np.maximum(1 - ss(.0015, .0035, np.abs(((xx * 2 + .25) % 1) - .5) / 2), 1 - ss(.0015, .0035, np.abs(((yy * 2 + .25) % 1) - .5) / 2))
    pits = ss(1.7, 2.6, noise(.9, 40, 320))
    h = .5 + big * .035 + mid * .018 + fine * .010 - cr * .12 - joint * .16 - pits * .05
    pud = ss(.25, 1.0, -big * .9 + noise(2.0, 3, 60) * .25 + joint * .5)
    agg = ss(.6, 1.8, noise(.5, 90, 420))
    col = mix(np.ones((N, N, 3)) * C(116, 112, 106), C(74, 71, 68), n01(mid)) * (1 + big * .07 + fine * .055)[..., None]
    col = mix(col, C(150, 146, 138), agg * .28); col = mix(col, C(26, 24, 23), np.maximum(cr * .85, joint * .8))
    oil = ss(1.1, 2.3, noise(2.3, 2, 40)); col = mix(col, C(34, 31, 30), oil * .65); col = col * (1 - pud * .52)[..., None]
    rough = (.80 + fine * .05 - oil * .28) * (1 - pud) + .045 * pud
    level = np.percentile(h, 40); h = h * (1 - pud * .93) + level * pud * .93
    save('floor', col, h, rough, 0., 26)
elif which == 'concrete':
    big, mid, fine = noise(2.3, 1, 20), noise(1.5, 8, 160), noise(.5, 90)
    holes = ss(2.0, 2.8, noise(1.1, 20, 160)); cr = cracks(6, .006, .02) * ss(-.2, .8, noise(2.2, 1, 8))
    board = 1 - ss(.001, .004, np.abs(((yy * 5) % 1) - .5) / 5)
    streak = ss(.4, 2., noise(1.6, 2, 300, sx=7, sy=.6)) if False else ss(.3, 1.9, nd.gaussian_filter1d(noise(1.4, 6, 300), 90, axis=0, mode='wrap') * 6)
    h = .5 + big * .03 + mid * .022 + fine * .010 - holes * .10 - cr * .10 - board * .05
    col = mix(np.ones((N, N, 3)) * C(142, 137, 128), C(104, 100, 95), n01(mid)) * (1 + big * .08 + fine * .04)[..., None]
    col = mix(col, C(62, 55, 48), np.maximum(streak * .55, cr * .8)); col = mix(col, C(50, 47, 44), holes * .7)
    save('concrete', col, h, .88 + fine * .04 - streak * .12, 0., 22)
elif which == 'tiles':
    n, k = 8, 16; u = xx * n; row = np.floor(yy * k); u = u + (row % 2) * .5; fu, fv = u % 1, (yy * k) % 1
    e = np.minimum(np.minimum(fu, 1 - fu) / n, np.minimum(fv, 1 - fv) / k); tile = ss(.0022, .0075, e)
    idr = rng.random((k, n)); idt = idr[row.astype(int), (np.floor(u) % n).astype(int)]; chip = ss(.955, .96, idt) * ss(-.2, .3, noise(1.8, 6, 80))
    tilt = (idt - .5) * .05 * (fu - .5) + (np.roll(idr, 3, 0)[row.astype(int), (np.floor(u) % n).astype(int)] - .5) * .05 * (fv - .5)
    fine, grime = noise(.7, 60), ss(.3, 2.2, noise(2.0, 2, 90))
    h = tile * .32 + tilt + fine * .003 + noise(2.2, 4, 30) * .006 - chip * .2
    col = mix(np.ones((N, N, 3)) * C(66, 62, 57) * (1 + fine * .08)[..., None], C(203, 209, 205), tile) * (1 - (1 - idt) * .10 * tile)[..., None]
    col = mix(col, C(122, 104, 82), grime * .5 + (1 - tile) * .2); col = mix(col, C(120, 84, 62), chip)
    save('tiles', col, h, (.10 + grime * .42 + idt * .06) * tile + .92 * (1 - tile) + chip * .5, 0., 20)
elif which == 'metal':
    w = np.cos(xx * 2 * np.pi * 14); prof = np.tanh(w * 2.2) / np.tanh(2.2) * .5 + .5
    big, mid, fine = noise(2.2, 1, 24), noise(1.5, 8, 220), noise(.5, 90)
    drip = nd.gaussian_filter1d(noise(1.3, 8, 400), 60, axis=0, mode='wrap'); drip /= drip.std()
    rust = ss(.35, 1.5, big * .7 + mid * .35 + drip * .55)
    h = prof * .55 + mid * .008 + rust * (fine * .02 + mid * .02) - ss(1.9, 2.4, noise(2.2, 4, 30)) * .03
    col = mix(np.ones((N, N, 3)) * C(52, 92, 104) * (1 + mid * .06)[..., None], C(124, 62, 30), rust); col = mix(col, C(58, 30, 20), rust * n01(fine * 1.6) * .8)
    save('metal', col * (.72 + .28 * prof)[..., None], h, .42 + rust * .45 + fine * .03, .75 * (1 - rust), 13)
print(which, 'ok')
