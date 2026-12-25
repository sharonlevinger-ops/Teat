#!/usr/bin/env python3
"""Turn the owner's reference picture into the table's art files.
  1. straighten the cabinet (a trapezoid in the picture) to a 720 x 1220 rectangle
  2. cut the flippers out as sprites
  3. paint out what must move in the game: two painted balls and both flippers
  4. move the front fire bowl to the left: the dragon's cave needs an open lane
  5. rewrite the garbled lettering, put out the lamps the player has not earned yet
     (their lit look is kept in lamps.png and drawn by the game)
Usage: python3 tools/art/make_art.py   (needs numpy, opencv-python-headless, pillow)"""
import os, numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'tables', 'golden-hoard')
FONT = os.path.join(HERE, 'fonts', 'cinzel-700.ttf')
W, H, K = 720, 1220, 1.5
src = cv2.imread(os.path.join(HERE, 'reference.png'))
SH, Y0 = src.shape[0], 28
left = lambda y: 162 - .1225 * y
right = lambda y: 703 + .117 * y
# vertical scale follows the horizontal one, so shapes keep their proportions everywhere
ys = np.linspace(Y0, SH, 4001); inv = 1 / (right(ys) - left(ys))
cum = np.concatenate([[0], np.cumsum((inv[1:] + inv[:-1]) / 2)]); cum = cum / cum[-1] * H

def warp(k, x0=0, y0=0, x1=W, y1=H):
    v = np.arange(int(round((y1 - y0) * k))) / k + y0; u = np.arange(int(round((x1 - x0) * k))) / k + x0
    sy = np.interp(v, cum, ys); l, r = left(sy), right(sy)
    mx = (l[:, None] + (r - l)[:, None] * u[None] / W).astype(np.float32)
    return cv2.remap(src, mx, np.repeat(sy[:, None], len(u), 1).astype(np.float32), cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)

def grid(k, x0, y0, x1, y1):
    yy, xx = np.mgrid[:int(round((y1 - y0) * k)), :int(round((x1 - x0) * k))].astype(np.float32)
    return xx / k + x0, yy / k + y0

def capsule(xx, yy, p, q, r0, r1):
    d = np.subtract(q, p); t = np.clip(((xx - p[0]) * d[0] + (yy - p[1]) * d[1]) / float(d @ d), 0, 1)
    return np.hypot(xx - p[0] - t * d[0], yy - p[1] - t * d[1]) - (r0 + (r1 - r0) * t)

# table coordinates: flipper pivot, tip centre. The rubber's side hangs 15 units below its top face
FL = {'flipL': ((221, 1039), (291, 1079)), 'flipR': ((456, 1039), (386, 1079))}
def flip_dist(xx, yy, id, grow=0):
    a, b = FL[id]
    return np.min([capsule(xx, yy, (a[0], a[1] + o), (b[0], b[1] + o), 16 + grow, 10.5 + grow) for o in np.linspace(-1, 13, 8)], 0)

def clone(pf, mask, reach, step=3):
    """Fill the hole with the nearby piece of picture whose surroundings fit best (rails go on as rails)."""
    y, x = np.where(mask); pad = 14; a, b, c, d = y.min() - pad, y.max() + pad, x.min() - pad, x.max() + pad
    hole = mask[a:b, c:d]; ring = (cv2.dilate(hole.astype(np.uint8), np.ones((19, 19))) > 0) & ~hole; T = pf[a:b, c:d].astype(np.float32); best = (1e18, 0, 0)
    for dy in range(-reach, reach + 1, step):
        for dx in range(-reach, reach + 1, step):
            if a + dy < 0 or c + dx < 0 or b + dy > pf.shape[0] or d + dx > pf.shape[1]: continue
            if mask[a + dy:b + dy, c + dx:d + dx][hole].any(): continue
            e = ((pf[a + dy:b + dy, c + dx:d + dx].astype(np.float32) - T)[ring] ** 2).mean()
            if e < best[0]: best = (e, dy, dx)
    _, dy, dx = best; S = pf[a + dy:b + dy, c + dx:d + dx]
    m = cv2.GaussianBlur(cv2.dilate(hole.astype(np.uint8), np.ones((3, 3))).astype(np.float32), (7, 7), 0)[..., None]
    pf[a:b, c:d] = np.clip(T * (1 - m) + S * m, 0, 255).astype(np.uint8)
    return best

def coins(pf, mask, seed, rmin=5.2, rmax=8.6, light=1.0):
    """A pile of painted gold coins over the masked area (table look: dark rim, warm face, bright edge)."""
    rng = np.random.default_rng(seed); m = mask.astype(np.uint8); ys_, xs_ = np.where(m); q = 2
    lay = np.zeros((pf.shape[0] * q, pf.shape[1] * q, 3), np.float32); al = np.zeros(lay.shape[:2], np.float32)
    lay[:] = (10, 34, 58); d = cv2.distanceTransform(m, cv2.DIST_L2, 5); n = int(len(xs_) / 34)
    pick = rng.integers(0, len(xs_), n); order = np.argsort(ys_[pick] + rng.normal(0, 22, n))
    base = cv2.resize(m, (lay.shape[1], lay.shape[0]), interpolation=cv2.INTER_LINEAR); al[:] = base * (cv2.resize(d, (lay.shape[1], lay.shape[0])) > 4)
    for i in pick[order]:
        x, y = int(xs_[i] * q), int(ys_[i] * q); r = rng.uniform(rmin, rmax) * K * q * .62; ry = r * rng.uniform(.62, .8); an = rng.uniform(-25, 25); k = rng.uniform(.72, 1.12) * light
        ax = (int(r), int(ry)); L = cv2.LINE_AA
        cv2.ellipse(lay, (x, y + 3), (ax[0] + 2, ax[1] + 2), an, 0, 360, (6, 26, 48), -1, L); cv2.ellipse(al, (x, y + 3), (ax[0] + 2, ax[1] + 2), an, 0, 360, 1., -1, L)
        cv2.ellipse(lay, (x, y), ax, an, 0, 360, (28 * k, 112 * k, 178 * k), -1, L)
        cv2.ellipse(lay, (x, y - 1), (int(r * .84), int(ry * .82)), an, 0, 360, (52 * k, 172 * k, 236 * k), -1, L)
        cv2.ellipse(lay, (x, y), (int(r * .6), int(ry * .56)), an, 0, 360, (34 * k, 136 * k, 206 * k), 2, L)
        cv2.ellipse(lay, (x, y - 1), (int(r * .84), int(ry * .82)), an, 195, 285, (150 * k, 232 * k, 255 * k), 2, L)
    size = (pf.shape[1], pf.shape[0]); lay = cv2.resize(lay, size, interpolation=cv2.INTER_AREA); al = np.clip(cv2.resize(al, size, interpolation=cv2.INTER_AREA), 0, 1)[..., None]
    pf[:] = np.clip(pf * (1 - al) + cv2.GaussianBlur(lay, (0, 0), .7) * al, 0, 255).astype(np.uint8)

def text(pf, s, x, y, size, col, ang=0, stroke=2, sc=(20, 10, 4), arc=0, sx=1.0):
    """Lettering centred on (x, y) in table units; ang in degrees; arc = radius of a curved line (letters hang below)."""
    q = 4; f = ImageFont.truetype(FONT, int(size * K * q)); L = int(max(260, len(s) * size * 1.4) * K * q); im = Image.new('RGBA', (L, L), (0, 0, 0, 0))
    if arc:
        ws = [f.getlength(c) for c in s]; tot = sum(ws); R = arc * K * q; pos = -tot / 2
        for c, w in zip(s, ws):
            th = (pos + w / 2) / R; pos += w; ch = Image.new('RGBA', (L, L), (0, 0, 0, 0))
            ImageDraw.Draw(ch).text((L / 2, L / 2), c, font=f, fill=col + (255,), anchor='mm', stroke_width=int(stroke * K * q / 2), stroke_fill=sc + (255,))
            ch = ch.rotate(np.degrees(th), resample=Image.BICUBIC); im.alpha_composite(ch.transform((L, L), Image.AFFINE, (1, 0, -R * np.sin(th), 0, 1, R * (1 - np.cos(th)))))
    else:
        bb = f.getbbox(s, anchor='mm'); ImageDraw.Draw(im).text((L / 2 - (bb[0] + bb[2]) / 2, L / 2 - (bb[1] + bb[3]) / 2), s, font=f, fill=col + (255,), anchor='mm', stroke_width=int(stroke * K * q / 2), stroke_fill=sc + (255,))
    if sx != 1: im = im.resize((int(L * sx), L), Image.LANCZOS)
    im = im.rotate(-ang, resample=Image.BICUBIC); im = im.resize((im.width // q, im.height // q), Image.LANCZOS)
    P = Image.fromarray(cv2.cvtColor(pf, cv2.COLOR_BGR2RGB)); P.paste(im, (int(round(x * K - im.width / 2)), int(round(y * K - im.height / 2))), im); pf[:] = cv2.cvtColor(np.array(P), cv2.COLOR_RGB2BGR)

def plate(pf, x, y, rx, ry, ang, col, a=1.0):
    """Cover old lettering inside an insert with its own colour (soft edge, a little lighter in the middle)."""
    xx, yy = grid(K, 0, 0, W, H); c, s = np.cos(np.radians(ang)), np.sin(np.radians(ang))
    u, v = ((xx - x) * c + (yy - y) * s) / rx, (-(xx - x) * s + (yy - y) * c) / ry; d = np.hypot(u, v) if rx > 0 else 0
    m = np.clip((1 - d) * 6, 0, 1)[..., None] * a; shade = (1.12 - .3 * d ** 2)[..., None]
    pf[:] = np.clip(pf * (1 - m) + np.array(col[::-1], np.float32) * shade * m, 0, 255).astype(np.uint8)

def erase(pf, x, y, rx, ry, ang, r=6):
    """Rub lettering out of a textured ground: only the letters' own pixels are replaced."""
    m = np.zeros(pf.shape[:2], np.uint8); cv2.ellipse(m, ((x * K, y * K), (2 * rx * K, 2 * ry * K), ang), 255, -1)
    pf[:] = cv2.inpaint(pf, m, r, cv2.INPAINT_TELEA)

# lamps that start dark: name, centre, radii. The lit look goes to lamps.png in this order (cells of 60 x 60 units)
RUNES = [(338, 752), (396, 764), (438, 799), (459, 848), (438, 895), (398, 933), (340, 946), (283, 933), (241, 897), (227, 848), (242, 799), (284, 764)]
SHIELDS = [(293, 1019, 'S'), (340, 1031, 'S'), (386, 1019, 'S')]
CELL = 60

if __name__ == '__main__':
    pf = warp(K); os.makedirs(OUT, exist_ok=True)
    xx, yy = grid(K, 0, 0, W, H)
    # ---- flippers: sprites, then out of the picture ----
    for id, (a, b) in FL.items():
        x0, x1, y0, y1 = min(a[0], b[0]) - 24, max(a[0], b[0]) + 24, a[1] - 24, b[1] + 36
        X, Y = grid(3, x0, y0, x1, y1); al = np.clip(.5 - flip_dist(X, Y, id) * 3, 0, 1)
        cv2.imwrite(os.path.join(OUT, id + '.png'), np.dstack([warp(3, x0, y0, x1, y1), (al * 255).astype(np.uint8)])); print(id, x0, y0)
    fm = np.minimum(flip_dist(xx, yy, 'flipL', 5), flip_dist(xx, yy, 'flipR', 5)) < 0
    apron = (yy > 1108) | (np.abs(xx - 338.5) > 150) & (yy > 1105 - (np.abs(xx - 338.5) - 125) * .62)
    shields = (np.abs(xx - 339.5) < 70) & (yy < 1064) & (yy > 980)
    pf[:] = cv2.inpaint(pf, fm.astype(np.uint8) * 255, 5, cv2.INPAINT_TELEA)
    u = np.abs(xx - 338.5); pile = (yy > 1031 + np.clip(112 - u, 0, 99) * .42 + 5 * np.sin(xx / 9) + 3 * np.sin(xx / 4.1)) & (u < 136) & (u > 30)
    pile = (pile | cv2.erode(fm.astype(np.uint8), np.ones((9, 9))).astype(bool)) & ~apron & ~(np.hypot(xx - 339, yy - 1091) < 41) & ~shields & (yy < 1104)
    coins(pf, pile, 7, light=.86)
    # ---- painted balls on the wires ----
    for x, y, r in [(88, 386, 20), (579, 331, 20)]: print('ball', clone(pf, np.hypot(xx - x, yy - y) < r, 75))
    # ---- the front fire bowl moves 70 to the left ----
    body = np.minimum(np.hypot((xx - 405) / 48, (yy - 508) / 34) - 1, np.maximum(np.hypot((xx - 405) / 52, (yy - 474) / 36) - 1, (462 - yy) / 40))
    fire = np.maximum(np.hypot((xx - 406) / 36, (yy - 460) / 40) - 1, (421 - yy) / 40)
    R = cv2.GaussianBlur(pf, (3, 3), 0).astype(np.float32); flame = np.clip((R[..., 2] - 150) / 60, 0, 1) * np.clip((R[..., 1] - 45) / 40, 0, 1) * np.clip(-fire * 12, 0, 1)
    a = np.maximum(np.clip(-body * 14, 0, 1), flame).astype(np.float32); D = int(70 * K); cut = pf.copy()
    hole = (np.minimum(body, fire) < .05) & (yy > 424)
    # bare ground: dark red boards above, the hoard spilling down below
    pf[:] = cv2.inpaint(pf, hole.astype(np.uint8) * 255, 4, cv2.INPAINT_TELEA)
    rng = np.random.default_rng(5); grain = cv2.GaussianBlur(rng.normal(0, 1, pf.shape[:2]).astype(np.float32), (0, 0), sigmaX=.9, sigmaY=16) * 34
    w = cv2.GaussianBlur(hole.astype(np.float32), (9, 9), 0)[..., None]; board = np.array((22, 20, 62), np.float32) * (1 - .5 * (np.abs((xx - 372) % 19 - 9.5) > 8.7))[..., None] + grain[..., None] * (.35, .4, 1)
    pf[:] = np.clip(pf * (1 - w) + board * w, 0, 255).astype(np.uint8)
    pile = (yy > 470 + 9 * np.sin(xx / 13) + 4 * np.sin(xx / 5)) & (np.hypot((xx - 413) / 60, (yy - 512) / 46) < 1 + .07 * np.sin(xx / 4) * np.sin(yy / 5)) & (yy < 543) & (hole | (yy > 478)); coins(pf, pile & (np.hypot(xx - 361, yy - 552) > 22) & (np.hypot(xx - 446, yy - 556) > 22) & (np.hypot(xx - 403, yy - 562) > 22), 11, 4.2, 6.6, .9)
    m = np.zeros_like(a); m[:, :-D] = a[:, D:]; sh = np.zeros_like(pf); sh[:, :-D] = cut[:, D:]; pf = (pf * (1 - m[..., None]) + sh * m[..., None]).astype(np.uint8)
    # a touch of sharpening after the enlargement
    pf = np.clip(pf * 1.35 - cv2.GaussianBlur(pf, (0, 0), 1.6).astype(np.float32) * .35, 0, 255).astype(np.uint8)
    # ---- lettering ----
    GOLD, INK, CREAM = (255, 214, 120), (34, 18, 8), (255, 240, 205)
    erase(pf, 180, 532, 39, 6.5, -20); text(pf, "DRAGON'S EGG", 180, 532, 10.5, GOLD, -20)
    plate(pf, 268, 538, 15, 11, 0, (112, 72, 46)); text(pf, 'TOWER', 269, 539, 7.2, CREAM, 8, 1.4)
    plate(pf, 285, 571, 12.5, 9, 0, (150, 105, 66)); text(pf, 'COMBO', 285, 571, 6.4, INK, 0, 0)
    plate(pf, 237, 641, 19.5, 14, 0, (214, 160, 88)); text(pf, 'LOCK', 237, 637, 10, INK, 0, 0); text(pf, 'IS LIT', 237, 647, 7, INK, 0, 0)
    plate(pf, 256, 716, 17, 13, 0, (190, 62, 34)); text(pf, 'COMBO', 256, 716, 9, CREAM, 0, 1.4)
    erase(pf, 250, 735, 25, 7, 14); text(pf, 'FIREBALL', 252, 738, 11, GOLD, 8, 2.4, arc=110)
    erase(pf, 396, 725, 23, 10, 0); text(pf, 'STEAL', 396, 719, 10, GOLD, 0, 2.2); text(pf, 'THE HOARD', 396, 730, 9, GOLD, 0, 2.2)
    for (x, y), s in zip([(361.5, 552), (403.5, 562), (446.5, 556)], ('I', 'II', 'III')): plate(pf, x, y, 14, 10, 0, (226, 184, 118)); text(pf, s, x, y, 14, INK, 0, 0)
    plate(pf, 491, 637, 14, 11, 14, (112, 72, 46)); text(pf, 'LAVA', 491, 638, 7.6, CREAM, 14, 1.4)
    plate(pf, 471, 672, 12, 9, 0, (150, 105, 66)); text(pf, 'COMBO', 471, 672, 6.4, INK, 0, 0)
    plate(pf, 498, 744.5, 15.5, 8.5, 36, (112, 66, 36)); text(pf, 'LOCK', 498, 744.5, 7.4, CREAM, 36, 1.2)
    plate(pf, 293, 1007.5, 13, 5.5, 0, (246, 214, 120)); text(pf, 'QUEST', 293, 1007.5, 8.6, INK, 0, 0)
    # multiplier coins in the wheel
    for (x, y), s in zip([(340, 903), (371, 894), (398, 880), (416, 862)], ('2X', '3X', '4X', '5X')):
        cv2.circle(pf, (int(x * K), int(y * K)), int(11 * K), (30, 60, 84), -1, cv2.LINE_AA); cv2.circle(pf, (int(x * K), int(y * K)), int(9.2 * K), (22, 26, 30), -1, cv2.LINE_AA); text(pf, s, x, y, 9, (196, 170, 120), 0, 0)
    # ---- lamps ----
    cells = []
    def lamp(x, y, dist, k, sat):
        global pf
        a = np.clip(-dist * 12, 0, 1).astype(np.float32); X0, Y0_ = int(round((x - CELL / 2) * K)), int(round((y - CELL / 2) * K)); n = int(CELL * K); s = np.s_[Y0_:Y0_ + n, X0:X0 + n]
        cells.append(np.dstack([pf[s], (a[s] * 255).astype(np.uint8)])); g = pf.mean(2, keepdims=True); dark = (g + (pf - g) * sat) * k
        pf = np.clip(pf * (1 - a[..., None]) + dark * a[..., None], 0, 255).astype(np.uint8)
    for x, y in RUNES: lamp(x, y, np.hypot((xx - x) / 19.5, (yy - y) / 17) - 1, .34, .45)
    for x, y, _ in SHIELDS:                          # shield outline: straight shoulders, pointed foot
        u, v = np.abs(xx - x), yy - y; lamp(x, y, np.maximum((u - 15.5) / 15, (u - 15.5 * np.sqrt(np.clip(1 - np.clip((v + 6) / 32, 0, 1) ** 2, 0, 1))) / 15) + np.clip((-v - 20) / 8, 0, 1) * 2, .36, .5)
    cv2.imwrite(os.path.join(OUT, 'lamps.png'), np.hstack(cells))
    cv2.imwrite(os.path.join(OUT, 'playfield.jpg'), pf, [cv2.IMWRITE_JPEG_QUALITY, 88])
    # ---- HUD frame: the iron apron with its rivets ----
    iron = cv2.resize(src[1052:1130, 62:285], (704, 180), interpolation=cv2.INTER_CUBIC); iron = cv2.GaussianBlur(iron, (0, 0), 6); rng = np.random.default_rng(3)
    iron = np.clip(iron * .8 + cv2.GaussianBlur(rng.normal(0, 26, (180, 704)).astype(np.float32), (0, 0), 1.2)[..., None], 0, 255).astype(np.uint8)
    for i in range(10): c = 40 + 80 * np.sin((i + .5) / 10 * np.pi); cv2.rectangle(iron, (3 + i, 3 + i), (700 - i, 176 - i), (c * .98, c, c * 1.04), 1)
    for x in (22, 187, 352, 517, 682):
        for y in (15, 165): cv2.circle(iron, (x, y + 1), 6, (12, 14, 16), -1, cv2.LINE_AA); cv2.circle(iron, (x, y), 5, (128, 134, 140), -1, cv2.LINE_AA); cv2.circle(iron, (x - 1, y - 1), 2, (225, 230, 235), -1, cv2.LINE_AA)
    cv2.rectangle(iron, (33, 27), (671, 163), (30, 96, 190), 3); cv2.rectangle(iron, (36, 30), (668, 160), (5, 5, 8), -1)
    cv2.imwrite(os.path.join(OUT, 'hud-frame.jpg'), iron, [cv2.IMWRITE_JPEG_QUALITY, 90])
    # ---- icons: the dragon ----
    ic = cv2.resize(warp(3, 330, 62, 520, 252), (512, 512), interpolation=cv2.INTER_AREA); I = os.path.join(HERE, '..', '..', 'icons')
    for n, z in (('icon-512', 512), ('icon-192', 192), ('apple-touch-icon', 180)): cv2.imwrite(os.path.join(I, n + '.png'), cv2.resize(ic, (z, z), interpolation=cv2.INTER_AREA))
