#!/usr/bin/env python3
"""Turn the owner's reference picture into the table's art files.
  1. paint out what must move in the game: 3 painted balls, both flippers
  2. straighten the cabinet (a trapezoid in the picture) to a 720 x 1220 rectangle
  3. move the pots and the ships up (raise_ship.py)
  4. cut the flippers out as sprites
Usage: python3 tools/art/make_art.py   (needs numpy, opencv-python-headless)"""
import os, numpy as np, cv2
from raise_ship import raise_ship
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'tables', 'treasure-island')
W, H, K = 720, 1220, 1.5
src = cv2.imread(os.path.join(HERE, 'reference.png'))
SH = src.shape[0]
left = lambda y: 105 + (38 - 105) * y / SH
right = lambda y: 757 + (845 - 757) * y / SH
# vertical scale follows the horizontal one, so shapes keep their proportions everywhere
ys = np.linspace(0, SH, 4001); inv = 1 / (right(ys) - left(ys))
cum = np.concatenate([[0], np.cumsum((inv[1:] + inv[:-1]) / 2)]); cum = cum / cum[-1] * H
to_src_y = lambda v: np.interp(v, cum, ys)
to_table_y = lambda y: np.interp(y, ys, cum)
def to_table(x, y): return ((x - left(y)) / (right(y) - left(y)) * W, float(to_table_y(y)))

def warp(img, k, x0=0, y0=0, x1=W, y1=H):
    v = np.arange(int(round((y1 - y0) * k))) / k + y0 + .5 / k
    u = np.arange(int(round((x1 - x0) * k))) / k + x0 + .5 / k
    sy = to_src_y(v); l, r = left(sy), right(sy)
    mx = (l[:, None] + (r - l)[:, None] * u[None] / W - .5).astype(np.float32)
    my = np.repeat((sy - .5)[:, None], len(u), 1).astype(np.float32)
    return cv2.remap(img, mx, my, cv2.INTER_LANCZOS4 if img.ndim == 3 else cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)

def exemplar(img, mask, box, forbid=None, p=5):
    """Criminisi-style patch fill: copies real texture from `box` into the hole."""
    x0, y0, x1, y1 = box
    im = img[y0:y1, x0:x1].astype(np.float32).copy(); hole = mask[y0:y1, x0:x1] > 0
    valid = cv2.erode((~(hole | (forbid[y0:y1, x0:x1] > 0 if forbid is not None else hole))).astype(np.uint8), np.ones((2*p+1, 2*p+1)), borderValue=0) > 0
    orig = im.copy(); conf = (~hole).astype(np.float32); h, w = hole.shape
    while hole.any():
        edge = hole & (cv2.erode(hole.astype(np.uint8), np.ones((3, 3)), borderValue=1) == 0)
        g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY); g[hole] = np.nan
        gx = np.nan_to_num(np.gradient(g, axis=1)); gy = np.nan_to_num(np.gradient(g, axis=0))
        n = cv2.GaussianBlur(hole.astype(np.float32), (7, 7), 0); nx, ny = np.gradient(n, axis=1), np.gradient(n, axis=0)
        best, at = -1, None
        for y, x in zip(*np.where(edge)):
            a, b, c, d = max(0, y-p), min(h, y+p+1), max(0, x-p), min(w, x+p+1)
            C = conf[a:b, c:d].mean(); G = np.hypot(gx, gy)[a:b, c:d] if False else None
            i = max(0, y-2); j = max(0, x-2)
            D = np.abs(-gy[i:y+3, j:x+3] * nx[y, x] + gx[i:y+3, j:x+3] * ny[y, x]).max() + 2
            if C * C * D > best: best, at = C * C * D, (y, x)
        y, x = at; y = min(max(y, p), h-p-1); x = min(max(x, p), w-p-1)
        T = im[y-p:y+p+1, x-p:x+p+1].copy(); hm = hole[y-p:y+p+1, x-p:x+p+1]; M = (~hm).astype(np.float32)
        r = cv2.matchTemplate(orig, T * M[..., None], cv2.TM_SQDIFF, mask=np.dstack([M]*3))
        r[~valid[p:h-p, p:w-p]] = 1e18
        _, _, (bx, by), _ = cv2.minMaxLoc(r)
        S = orig[by:by+2*p+1, bx:bx+2*p+1]
        im[y-p:y+p+1, x-p:x+p+1][hm] = S[hm]; conf[y-p:y+p+1, x-p:x+p+1][hm] = conf[y-p:y+p+1, x-p:x+p+1].mean()
        hole[y-p:y+p+1, x-p:x+p+1] = False
    out = img.copy(); out[y0:y1, x0:x1] = np.clip(im, 0, 255).astype(np.uint8)
    m = cv2.GaussianBlur(cv2.dilate(mask, np.ones((3, 3))).astype(np.float32) / 255, (5, 5), 0)[..., None]
    return (img * (1 - m) + out * m).astype(np.uint8)

def water_only(img):
    """1 where the picture is NOT open sea: those pixels are never copied into the holes."""
    b, g, r = [c.astype(np.int16) for c in cv2.split(cv2.GaussianBlur(img, (3, 3), 0))]
    return cv2.dilate(((b < r + 12) | (b < 45)).astype(np.uint8) * 255, np.ones((2, 2)))

def capsule(shape, p, q, r0, r1):
    yy, xx = np.mgrid[:shape[0], :shape[1]].astype(np.float32); d = np.subtract(q, p); L2 = float(d @ d)
    t = np.clip(((xx - p[0]) * d[0] + (yy - p[1]) * d[1]) / L2, 0, 1)
    return np.hypot(xx - p[0] - t * d[0], yy - p[1] - t * d[1]) - (r0 + (r1 - r0) * t)

def remove_hole(pf):
    """The black drain hole under the flippers becomes open sea (owner's request). Playfield pixels."""
    x0, y0, x1, y1 = 400, 1560, 600, 1700
    im = pf[y0:y1, x0:x1].astype(np.float32); yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    d = np.hypot(xx - 500, yy - 1638)
    # colour: flows in from the sea around the hole (only real sea pixels count, not brass or compass)
    known = (water_only(pf)[y0:y1, x0:x1] == 0) & (d > 50) & (np.hypot(xx - 500, yy - 1548) > 50)
    known[0] = known[:, 0] = known[:, -1] = True
    im0 = cv2.GaussianBlur(im * known[..., None], (0, 0), 3) / (cv2.GaussianBlur(known.astype(np.float32), (0, 0), 3)[..., None] + 1e-3)
    u = np.where(known[..., None], im0, im0[known].mean(0))
    for _ in range(3000): u = np.where(known[..., None], im0, cv2.blur(u, (3, 3)))
    # ripples: the fine detail of the open sea left of the compass, laid over that colour
    tex = np.zeros_like(im); wsum = np.full(im.shape[:2] + (1,), 1e-3, np.float32)
    for sx, sy, tx, ty in [(368, 1534, 45, 28), (552, 1546, 100, 40), (384, 1540, 60, 72), (552, 1540, 92, 82)]:      # 74 x 46 cut-outs, soft at the edges
        sea = pf[sy:sy + 46, sx:sx + 74].astype(np.float32); rip = np.clip(sea - cv2.GaussianBlur(sea, (0, 0), 6), -20, 28)
        w = np.outer(np.hanning(48)[1:-1], np.hanning(76)[1:-1]).astype(np.float32)[..., None] ** .5
        tex[ty:ty + 46, tx:tx + 74] += rip * w; wsum[ty:ty + 46, tx:tx + 74] += w * w
    tex /= np.sqrt(np.maximum(wsum, 1))
    a = np.clip((53 - d) / 6, 0, 1)[..., None]
    out = pf.copy(); out[y0:y1, x0:x1] = np.clip(im * (1 - a) + (u + tex * .8) * a, 0, 255).astype(np.uint8)
    return out

# picture coordinates: flipper pivot, tip centre, radii
FL = {'flipL': ((284, 960), (360, 1005)), 'flipR': ((534, 960), (458, 1005))}
clean = src.copy(); sh = src.shape
fm = np.zeros(sh[:2], np.uint8)
for a, b in FL.values(): fm[capsule(sh, a, b, 19, 15) < 0] = 255
balls = np.zeros(sh[:2], np.uint8)
for x, y, r in [(323, 703, 18), (586, 712, 17)]: cv2.circle(balls, (x, y), r, 255, -1)
cv2.circle(balls, (776, 1002), 20, 255, -1)

if __name__ == '__main__':
    sea = np.maximum(water_only(src), fm); xs = np.mgrid[:sh[0], :sh[1]][1]
    clean = exemplar(clean, np.where(xs < 420, fm, 0).astype(np.uint8), (245, 900, 400, 1035), sea, 3)
    clean = exemplar(clean, np.where(xs >= 420, fm, 0).astype(np.uint8), (430, 900, 580, 1035), sea, 3)
    for box in [(290, 665, 380, 750), (550, 680, 625, 750)]:
        m = np.zeros_like(balls); m[box[1]:box[3], box[0]:box[2]] = balls[box[1]:box[3], box[0]:box[2]]
        clean = exemplar(clean, m, box)
    # the ball in the shooter lane: stretch the lane just above it downwards
    for y in range(980, 1022):
        s = 978 - (y - 980) // 3
        clean[y, 757:797] = np.where((balls[y, 757:797] > 0)[:, None], src[s, 757:797], clean[y, 757:797])
    pf = warp(clean, K)
    pf = np.clip(pf * 1.35 - cv2.GaussianBlur(pf, (0, 0), 1.6).astype(np.float32) * .35, 0, 255).astype(np.uint8)
    pf = raise_ship(pf, exemplar, water_only)      # the owner's change: pots and ships higher up, more room above the flippers
    pf = remove_hole(pf)
    os.makedirs(OUT, exist_ok=True)
    cv2.imwrite(os.path.join(OUT, 'playfield.jpg'), pf, [cv2.IMWRITE_JPEG_QUALITY, 88])
    for id, (a, b) in FL.items():
        d = capsule(sh, a, b, 15.5, 11.5); al = np.clip(.5 - d, 0, 1).astype(np.float32)
        px, py = to_table(*a); tx, ty = to_table(*b)
        x0, x1, y0, y1 = int(min(px, tx) - 24), int(max(px, tx) + 24), int(min(py, ty) - 24), int(max(py, ty) + 24)
        rgb = warp(src, 2, x0, y0, x1, y1); A = warp(al, 2, x0, y0, x1, y1)
        cv2.imwrite(os.path.join(OUT, id + '.png'), np.dstack([rgb, (np.clip(A, 0, 1) * 255).astype(np.uint8)]))
        print(id, 'art', dict(x0=x0, y0=y0, px=round(px, 1), py=round(py, 1)), 'tip', round(tx, 1), round(ty, 1))

    # HUD frame: the apron's planks inside a brass border
    wood = cv2.resize(src[1046:1150, 70:225], (704, 180), interpolation=cv2.INTER_CUBIC)
    wood = (wood * .75).astype(np.uint8)
    for i in range(12):
        c = (60 + 90 * np.sin((i + .5) / 12 * np.pi)); col = (c * .42, c * .86, c * 1.12)
        cv2.rectangle(wood, (4 + i, 4 + i), (699 - i, 175 - i), col, 1)
    for x in (20, 352, 683):
        for y in (12, 167):
            cv2.circle(wood, (x, y + 1), 5, (20, 30, 40), -1); cv2.circle(wood, (x, y), 4, (90, 170, 215), -1); cv2.circle(wood, (x - 1, y - 1), 1, (200, 240, 255), -1)
    cv2.rectangle(wood, (33, 27), (671, 163), (45, 95, 130), 3); cv2.rectangle(wood, (36, 30), (668, 160), (5, 6, 8), -1)
    cv2.imwrite(os.path.join(OUT, 'hud-frame.jpg'), wood, [cv2.IMWRITE_JPEG_QUALITY, 90])
    # icons: the left skull
    ic = cv2.resize(warp(clean, 3, 45, 58, 205, 218), (512, 512), interpolation=cv2.INTER_AREA)
    I = os.path.join(HERE, '..', '..', 'icons')
    for n, z in (('icon-512', 512), ('icon-192', 192), ('apple-touch-icon', 180)): cv2.imwrite(os.path.join(I, n + '.png'), cv2.resize(ic, (z, z), interpolation=cv2.INTER_AREA))
