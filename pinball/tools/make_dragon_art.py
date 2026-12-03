"""Paints the Dragon Mountain v2 playfield entirely in code, from the table geometry in js/tables/dragon.js.
Volcanic stone, a glowing lava lake and channels, rock structures, slings, metal guides, insert lights
(arrows, rounds, M-A-G-E letters), the 'eye of the dragon' medallion and the apron title.
3D toys, ramps and holes are drawn by the game on top (js/showcase.js, js/world.js).
Run:  python3 pinball/tools/make_dragon_art.py
"""
import json, math, os, subprocess
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
K = 2                       # output = 2x the 768x1376 layout
W, H = 768 * K, 1376 * K
rng = np.random.default_rng(7)

DUMP = """import * as L from './js/layout.js'; L.useTable('dragon');
console.log(JSON.stringify({ walls: L.walls, flippers: L.flippers, holes: L.holes, ramps: L.ramps, lamps: L.LAMPS, pool: L.pool,
  bumpers: L.bumpers, drops: L.dropTargets, shields: L.shieldTargets, rollovers: L.rollovers, kick: L.kickbacks, slingL: L.SLING_L, slingR: L.SLING_R,
  posts: L.posts, field: L.FIELD, gate: L.castleGate, missions: L.MISSIONS }));"""
G = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', DUMP], cwd=ROOT))

def P(p):                   # layout px -> image px
    return (p[0] * K, p[1] * K)

def noise(scale, octaves=5, seed=0):
    r = np.random.default_rng(seed)
    out = np.zeros((H, W), np.float32); amp = 1.0; tot = 0
    for o in range(octaves):
        s = max(2, int(W / (scale / (2 ** o))))
        n = r.random((max(2, int(s * H / W)), s)).astype(np.float32)
        out += cv2.resize(n, (W, H), interpolation=cv2.INTER_CUBIC) * amp
        tot += amp; amp *= 0.5
    out /= tot
    return (out - out.min()) / (out.max() - out.min() + 1e-6)

def glow(img, mask, color, blur, strength):
    m = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), blur) * strength
    for c in range(3): img[..., c] = np.clip(img[..., c] + m * color[c], 0, 255)

def poly_mask(pts, closed=True):
    m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m)
    q = [P(p) for p in pts]
    if closed: d.polygon(q, fill=255)
    else: d.line(q, fill=255, width=6 * K)
    return np.asarray(m, np.float32) / 255

# ------------------------------------------------------------------ base: volcanic basalt with dragon scales
n1, n2, n3 = noise(260, 6, 1), noise(60, 4, 2), noise(18, 3, 3)
base = np.zeros((H, W, 3), np.float32)
tone = 0.55 * n1 + 0.3 * n2 + 0.15 * n3
for c, (lo, hi) in enumerate([(22, 74), (16, 50), (14, 40)]): base[..., c] = lo + (hi - lo) * tone
# faint dragon-scale pattern across the field
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
sc = 46 * K
row = np.floor(yy / (sc * 0.5)); ox = (row % 2) * sc * 0.5
cx = (np.floor((xx + ox) / sc) + 0.5) * sc - ox; cy = (row + 1) * sc * 0.5
d = np.hypot(xx - cx, (yy - cy) * 1.25) / (sc * 0.55)
scale_edge = np.clip(1 - np.abs(d - 0.92) * 12, 0, 1) * (yy < cy)
base -= scale_edge[..., None] * 9
base += np.clip(0.9 - d, 0, 1)[..., None] * (yy < cy)[..., None] * 3
# glowing hairline cracks
cr = noise(120, 4, 9)
crack = np.clip(1 - np.abs(((cr * 9) % 1) - 0.5) * 40, 0, 1) * (noise(300, 3, 11) > 0.55)
glow(base, crack, (255, 90, 20), 1.2 * K, 0.9)
glow(base, crack, (255, 60, 10), 6 * K, 0.35)

# ------------------------------------------------------------------ outside the field: dark cabinet frame with a copper edge
F = G['field']
field = np.zeros((H, W), np.float32)
cv2.rectangle(field, (int(F['left'] * K), int(40 * K)), (int(F['laneOut'] * K), int(1250 * K)), 1.0, -1)
frame = 1 - field
fr_col = np.stack([18 + 18 * n2, 12 + 10 * n2, 10 + 8 * n2], -1)
base = base * field[..., None] + fr_col * frame[..., None]
edge = np.zeros((H, W), np.float32)
cv2.rectangle(edge, (int(F['left'] * K) - 4, int(40 * K) - 4), (int(F['laneOut'] * K) + 4, int(1250 * K) + 4), 1.0, 3 * K)
glow(base, edge, (220, 120, 50), 1, 0.9)

# ------------------------------------------------------------------ lava lake and channels
pool = G['pool']
lake = np.zeros((H, W), np.float32)
cv2.ellipse(lake, (int(pool['x'] * K), int(pool['y'] * K)), (int(pool['rx'] * K * 0.92), int(pool['ry'] * K * 0.88)), 0, 0, 360, 1.0, -1)
lake = cv2.GaussianBlur(lake, (0, 0), 6 * K)
swirl = noise(70, 5, 21)
lava = np.stack([255 * np.ones_like(swirl), 70 + 150 * swirl ** 1.5, 10 + 60 * swirl ** 3], -1)
dark = np.stack([90 + 40 * swirl, 20 + 10 * swirl, 8 * np.ones_like(swirl)], -1)
crust = np.clip((noise(40, 4, 23) - 0.62) * 6, 0, 1)[..., None]
lake_col = lava * (1 - crust) + dark * crust
base = base * (1 - lake[..., None]) + lake_col * lake[..., None]
rim = np.zeros((H, W), np.float32)
cv2.ellipse(rim, (int(pool['x'] * K), int(pool['y'] * K)), (int(pool['rx'] * K * 0.95), int(pool['ry'] * K * 0.92)), 0, 0, 360, 1.0, 5 * K)
base -= cv2.GaussianBlur(rim, (0, 0), 3 * K)[..., None] * 60
glow(base, lake, (255, 110, 30), 30 * K, 0.6)

def channel(pts, width):
    m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m)
    q = [P(p) for p in pts]; d.line(q, fill=255, width=int(width * K), joint='curve')
    return cv2.GaussianBlur(np.asarray(m, np.float32) / 255, (0, 0), 2 * K)
for pts, w in [([[230, 400], [255, 450], [290, 480], [320, 500]], 9), ([[120, 430], [140, 480], [165, 540], [200, 590], [255, 560]], 7)]:
    ch = channel(pts, w)
    base = base * (1 - ch[..., None]) + lake_col * ch[..., None]
    glow(base, ch, (255, 90, 20), 10 * K, 0.5)

# ------------------------------------------------------------------ the dragon nest under the egg bumpers
nest_pts = [[292, 180], [330, 118], [430, 116], [478, 156], [468, 330], [400, 360], [340, 360], [288, 300]]
nm = cv2.GaussianBlur(poly_mask(nest_pts), (0, 0), 4 * K)
straw = noise(14, 3, 41)
twig = np.clip(1 - np.abs(((noise(22, 3, 43) * 14) % 1) - 0.5) * 9, 0, 1)
nest_col = np.stack([70 + 70 * straw, 45 + 45 * straw, 22 + 20 * straw], -1) - twig[..., None] * 35
base = base * (1 - nm[..., None] * 0.85) + nest_col * nm[..., None] * 0.85
glow(base, nm, (255, 140, 40), 24 * K, 0.18)

# ------------------------------------------------------------------ light zones under the main shots, lane plates
def spot(x, y, r, col, k):
    m = np.zeros((H, W), np.float32); cv2.circle(m, (int(x * K), int(y * K)), int(r * K), 1.0, -1); glow(base, m, col, r * K * 0.6, k)
spot(452, 760, 70, (255, 60, 30), 0.35)      # fire ramp
spot(325, 690, 60, (255, 140, 40), 0.3)      # lava ramp
spot(362, 470, 55, (190, 90, 255), 0.3)      # volcano mouth
spot(520, 500, 60, (255, 200, 70), 0.3)      # dragon lair
spot(626, 640, 45, (120, 220, 90), 0.25)     # orbit
spot(168, 800, 50, (255, 160, 60), 0.3)      # forge
for pts in ([[78, 880], [78, 1060]], [[138, 900], [205, 1080]], [[590, 900], [538, 1080]], [[632, 880], [632, 1060]]):
    m = Image.new('L', (W, H), 0); ImageDraw.Draw(m).line([P(p) for p in pts], fill=255, width=22 * K)
    lm = np.asarray(m, np.float32) / 255
    base = base * (1 - lm[..., None] * 0.5) + np.array([58, 48, 44], np.float32) * lm[..., None] * 0.5
# runic ring around the lava lake
ring = np.zeros((H, W), np.float32)
cv2.ellipse(ring, (int(pool['x'] * K), int(pool['y'] * K)), (int(pool['rx'] * K * 1.08), int(pool['ry'] * K * 1.06)), 0, 0, 360, 1.0, 3 * K)
glow(base, ring, (255, 160, 60), 1.5 * K, 0.9)

# ------------------------------------------------------------------ rock structures (volcano, lair, forge)
rocktex = noise(30, 5, 31)
for w in G['walls']:
    if not (w.get('closed') and w.get('kind') == 'rock'): continue
    m = poly_mask(w['points'])
    shade = cv2.GaussianBlur(m, (0, 0), 10 * K)
    col = np.stack([30 + 50 * rocktex, 22 + 34 * rocktex, 20 + 26 * rocktex], -1) * (0.6 + 0.4 * shade[..., None])
    base = base * (1 - m[..., None]) + col * m[..., None]
    outline = poly_mask(w['points'], closed=False)
    base -= cv2.GaussianBlur(outline, (0, 0), 4 * K)[..., None] * 25 * (1 - m[..., None])   # contact shadow outside
    glow(base, outline * m, (255, 120, 40), 1.5 * K, 0.35)                                  # lava-lit rim

img = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8))
dr = ImageDraw.Draw(img, 'RGBA')

# ------------------------------------------------------------------ lower playfield: slings, guides, funnel
def line(pts, col, width):
    dr.line([P(p) for p in pts], fill=col, width=int(width * K), joint='curve')
for s in (G['slingL'], G['slingR']):
    q = [P(p) for p in s]
    dr.polygon(q, fill=(150, 26, 18, 255))
    inner = [((q[0][0] + q[1][0] + q[2][0]) / 3 * 0.25 + p[0] * 0.75, (q[0][1] + q[1][1] + q[2][1]) / 3 * 0.25 + p[1] * 0.75) for p in q]
    dr.polygon(inner, fill=(210, 60, 30, 255))
    dr.line([q[0], q[2]], fill=(245, 240, 230, 255), width=5 * K)                       # rubber on the kicking face
    dr.line([q[0], q[1], q[2]], fill=(60, 14, 10, 255), width=2 * K)
for w in G['walls']:
    pts = w['points']
    if w.get('closed'): continue
    low = all(p[1] > 860 for p in pts)
    if low or (len(pts) == 2 and abs(pts[0][0] - pts[1][0]) < 2 and pts[0][1] > 400):   # guides, funnel, side walls
        line(pts, (20, 14, 12, 200), 7); line(pts, (200, 190, 175, 255), 3); line(pts, (255, 250, 240, 160), 1)

# metal plunger lane
x0, x1 = int(F['laneIn'] * K), int(F['laneOut'] * K)
dr.rectangle([x0 + 2, 300 * K, x1 - 2, 1240 * K], fill=(36, 30, 28, 255))
for x in (x0 + 6, x1 - 6): dr.line([(x, 300 * K), (x, 1240 * K)], fill=(150, 140, 130, 255), width=2 * K)

# ------------------------------------------------------------------ insert lights (lit by the game's lamps)
def insert_round(c, r, col, ring=(30, 18, 14, 255)):
    x, y = P(c); rr = r * K
    dr.ellipse([x - rr - 3 * K, y - rr - 3 * K, x + rr + 3 * K, y + rr + 3 * K], fill=ring)
    dr.ellipse([x - rr, y - rr, x + rr, y + rr], fill=col + (255,))
    dr.ellipse([x - rr * 0.55, y - rr * 0.7, x + rr * 0.1, y - rr * 0.1], fill=(255, 255, 255, 70))  # glossy highlight

def insert_arrow(c, toward, col):
    x, y = P(c); tx, ty = P(toward)
    a = math.atan2(ty - y, tx - x); L_ = 26 * K; Wd = 16 * K
    tip = (x + math.cos(a) * L_ * 0.6, y + math.sin(a) * L_ * 0.6)
    bl = (x - math.cos(a) * L_ * 0.4 + math.cos(a + math.pi / 2) * Wd, y - math.sin(a) * L_ * 0.4 + math.sin(a + math.pi / 2) * Wd)
    br = (x - math.cos(a) * L_ * 0.4 - math.cos(a + math.pi / 2) * Wd, y - math.sin(a) * L_ * 0.4 - math.sin(a + math.pi / 2) * Wd)
    notch = (x - math.cos(a) * L_ * 0.1, y - math.sin(a) * L_ * 0.1)
    dr.polygon([tip, bl, notch, br], fill=(25, 14, 10, 255))
    s = 0.78
    sh = lambda p: (x + (p[0] - x) * s, y + (p[1] - y) * s)
    dr.polygon([sh(tip), sh(bl), sh(notch), sh(br)], fill=col + (255,))

holes = {h['id']: h for h in G['holes']}
ramps = G['ramps']
targets = {'towerHole': holes['tower'], 'towerRamp': ramps['tower']['entry'], 'orbit': ramps['orbit']['entry'], 'castle': G['gate'],
           'crystal': ramps['crystal']['entry'], 'mine': holes['mine'], 'mystery': holes['mystery']}
arrow_col = {'towerHole': (200, 90, 255), 'towerRamp': (255, 150, 40), 'orbit': (120, 220, 90), 'castle': (255, 200, 60), 'crystal': (255, 70, 40), 'mine': (255, 170, 60), 'mystery': (190, 110, 255)}
A = G['lamps']
for k, c in A['arrows'].items():
    t = targets.get(k)
    if t: insert_arrow(c, (t['x'], t['y']), arrow_col.get(k, (255, 160, 60)))
for i, c in enumerate(A['dwarf']): insert_round(c, 7, (230, 140, 40))
for i, c in enumerate(A['lowerRow']): insert_round(c, 7, [(255, 210, 90), (255, 170, 60), (255, 130, 40), (255, 90, 30), (90, 200, 255)][i])
for c in A['towerLocks']: insert_round(c, 9, (150, 90, 255))
for c in A['castleGate']: insert_round(c, 6, (255, 200, 80))
for c in A['kick'].values(): insert_round(c, 10, (60, 200, 90))
font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf', 15 * K)
for ro in G['rollovers']:
    x, y = P((ro['x'], ro['y'])); rr = 13 * K
    dr.ellipse([x - rr, y - rr, x + rr, y + rr], fill=(28, 16, 12, 255), outline=(200, 140, 60, 255), width=2 * K)
    dr.text((x, y), ro['id'], font=font, fill=(255, 210, 120, 255), anchor='mm')
# dark plates under the 3D bumpers, shields, holes and the bonus ladder
for b in G['bumpers']:
    x, y = P((b['x'], b['y'])); rr = (b['r'] + 10) * K
    dr.ellipse([x - rr, y - rr, x + rr, y + rr], fill=(14, 8, 6, 230), outline=(200, 110, 40, 255), width=3 * K)
for s in G['shields']:
    x, y = P((s['x'], s['y'])); rr = (s['r'] + 6) * K
    dr.ellipse([x - rr, y - rr, x + rr, y + rr], fill=(20, 12, 10, 220), outline=(150, 150, 170, 255), width=2 * K)
for h in G['holes']:
    x, y = P((h['x'], h['y'])); rr = (h['r'] + 8) * K
    dr.ellipse([x - rr, y - rr, x + rr, y + rr], fill=(10, 6, 4, 200))
dr.rounded_rectangle([200 * K, 1284 * K, 560 * K, 1316 * K], radius=8 * K, fill=(16, 9, 7, 235), outline=(180, 110, 50, 255), width=2 * K)
# mission insert row (six inserts drawn by the game above the medallion)
dr.rounded_rectangle([258 * K, 818 * K, 487 * K, 858 * K], radius=12 * K, fill=(16, 9, 7, 220), outline=(180, 110, 50, 255), width=2 * K)

# ------------------------------------------------------------------ the eye of the dragon (centre medallion)
cx, cy, R = 372 * K, 945 * K, 92 * K
med = Image.new('RGBA', (W, H), (0, 0, 0, 0)); md = ImageDraw.Draw(med)
md.ellipse([cx - R, cy - R, cx + R, cy + R], fill=(24, 12, 9, 235), outline=(200, 130, 50, 255), width=5 * K)
md.ellipse([cx - R * 0.86, cy - R * 0.86, cx + R * 0.86, cy + R * 0.86], outline=(120, 70, 30, 255), width=2 * K)
runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ'
rf = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 11 * K)
for i, ch in enumerate(runes):
    a = i / len(runes) * math.tau
    md.text((cx + math.cos(a) * R * 0.93, cy + math.sin(a) * R * 0.93), ch, font=rf, fill=(220, 150, 70, 255), anchor='mm')
for i in range(14):                                                                   # flame petals
    a = i / 14 * math.tau
    p = [(cx + math.cos(a) * R * 0.38, cy + math.sin(a) * R * 0.38), (cx + math.cos(a + 0.18) * R * 0.62, cy + math.sin(a + 0.18) * R * 0.62),
         (cx + math.cos(a) * R * 0.8, cy + math.sin(a) * R * 0.8), (cx + math.cos(a - 0.18) * R * 0.62, cy + math.sin(a - 0.18) * R * 0.62)]
    md.polygon(p, fill=(200, 60, 20, 200))
ew, eh = R * 0.78, R * 0.42                                                            # the eye
eye = [(cx - ew + t * 2 * ew, cy - eh * math.sin(t * math.pi)) for t in np.linspace(0, 1, 30)] + \
      [(cx + ew - t * 2 * ew, cy + eh * math.sin(t * math.pi)) for t in np.linspace(0, 1, 30)]
md.polygon(eye, fill=(255, 150, 30, 255), outline=(40, 10, 5, 255))
for r_, col in [(0.36, (255, 200, 70)), (0.26, (255, 240, 150))]:
    md.ellipse([cx - R * r_, cy - R * r_ * 1.05, cx + R * r_, cy + R * r_ * 1.05], fill=col + (255,))
md.ellipse([cx - R * 0.07, cy - R * 0.36, cx + R * 0.07, cy + R * 0.36], fill=(10, 4, 2, 255))     # slit pupil
med = med.filter(ImageFilter.GaussianBlur(0.6))
img.alpha_composite(med) if img.mode == 'RGBA' else img.paste(med, (0, 0), med)
dr = ImageDraw.Draw(img, 'RGBA')

# ------------------------------------------------------------------ apron title
tf = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 26 * K)   # has Hebrew glyphs
title = 'הר הדרקון'                                                                    # Pillow (raqm) handles right-to-left itself
dr.text((372 * K + 2 * K, 1350 * K + 2 * K), title, font=tf, fill=(0, 0, 0, 200), anchor='mm')
dr.text((372 * K, 1350 * K), title, font=tf, fill=(255, 190, 90, 255), anchor='mm')

# ------------------------------------------------------------------ warm vignette and save
arr = np.asarray(img.convert('RGB'), np.float32)
vy, vx = np.mgrid[0:H, 0:W].astype(np.float32)
vig = 1 - 0.35 * (((vx - W / 2) / (W / 2)) ** 2 + ((vy - H * 0.45) / (H * 0.6)) ** 2)
arr *= np.clip(vig, 0.55, 1)[..., None]
out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
dst = os.path.join(ROOT, 'assets', 'tables', 'dragon')
out.save(os.path.join(dst, 'playfield.jpg'), quality=88, optimize=True)
th = out.copy(); th.thumbnail((240, 430)); th.save(os.path.join(dst, 'thumb.jpg'), quality=78, optimize=True)
print('ok', out.size)
