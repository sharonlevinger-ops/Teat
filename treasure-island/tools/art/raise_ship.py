"""Take away the pot in the middle, put the other two beside the ship's targets, move the big ship (with its wheel, targets and barrel) and the small ship
up the playfield, and repaint what they uncover. Used by make_art.py; works on the 1080 x 1830 picture.
Polygons are in a zoomed view of it: x = 240 + px / 2, y = 60 + py / 2."""
import numpy as np, cv2
from multiprocessing import Pool
POTS, POT_K = [(276, 516, 1), (424, 512, -1)], .95      # new pots: collider centre (table units), 1 / -1 = mirrored; size
D, SD = 84, 33                      # picture pixels: 56 table units, and 22 for the small ship
W, H = 1080, 1830
K3, K5, K7 = (np.ones((k, k), np.uint8) for k in (3, 5, 7))
z = lambda pts: np.array([[240 + x / 2, 60 + y / 2] for x, y in pts], np.int32)
on = lambda c: np.where(c, 255, 0).astype(np.uint8)
def poly(*L):
    m = np.zeros((H, W), np.uint8)
    for q in L: cv2.fillPoly(m, [z(q)], 255)
    return m
def cap(m, a, b, r):
    p, q = z([a, b]); cv2.line(m, tuple(map(int, p)), tuple(map(int, q)), 255, r)
def shift(a, d): return np.roll(a, -d, 0)
def put(dst, src, m, d, f=3):
    a = cv2.GaussianBlur(cv2.erode(shift(m, d), K3).astype(np.float32) / 255, (f, f), 0)[..., None]
    return (dst * (1 - a) + shift(src, d) * a).astype(np.uint8)

def pot(img, src, x, y, side):
    """One pot of gold with its ring and loose coins, cut from the picture's middle pot (nothing covers that one)."""
    m = np.zeros((H, W), np.float32); e = lambda a, b, rx, ry: cv2.ellipse(m, (int(a * 1.5), int(b * 1.5)), (int(rx * 1.5), int(ry * 1.5)), 0, 0, 360, 1, -1)
    e(383, 640, 38, 33); e(383, 664, 34, 27)
    for a, b in [(367, 710), (402, 710), (408, 693), (334, 691)]: e(a, b, 13, 12)
    m = cv2.GaussianBlur(m, (5, 5), 0); k = POT_K * side
    A = np.float32([[k, 0, x * 1.5 - 383 * 1.5 * k], [0, POT_K, y * 1.5 - 664 * 1.5 * POT_K]])
    w = cv2.warpAffine(src, A, (W, H), flags=cv2.INTER_LINEAR); a = cv2.warpAffine(m, A, (W, H))[..., None]
    sh = cv2.GaussianBlur(np.roll(a[..., 0], 6, 0), (0, 0), 7)[..., None] * .5
    return (img * (1 - sh) * (1 - a) + w * a).astype(np.uint8)

def fill(job):
    P, m, box, forbid, p, exemplar = job
    x0, y0, x1, y1 = box; mm = np.zeros_like(m); mm[y0:y1, x0:x1] = m[y0:y1, x0:x1]
    return mm, exemplar(P.copy(), mm, box, forbid, p) if mm.any() else P

def raise_ship(P, exemplar, water_only):
    # ---- what moves ----
    hull=[(78,890),(100,800),(155,743),(310,780),(430,825),(480,870),(560,900),(760,950),(830,952),(945,1008),(960,1060),(945,1105),(1265,1028),(1275,1046),(1100,1090),(1098,1130),(1070,1190),(1035,1200),(975,1260),(920,1312),(800,1325),(640,1318),(480,1292),(330,1238),(220,1180),(185,1095),(95,1065),(78,965)]
    ship=poly(hull,
     [(270,530),(286,530),(292,600),(360,620),(378,598),(377,645),(248,882),(230,875),(292,760),(284,645),(255,642),(260,595),(272,595)],[(280,640),(298,640),(330,800),(330,945),(288,945),(293,800)],
     [(498,518),(514,518),(517,595),(550,605),(550,640),(535,690),(520,692),(520,750),(538,770),(530,800),(530,900),(495,900),(495,690),(470,640),(466,605),(495,595)],
     [(572,575),(584,580),(582,625),(480,800),(455,800),(530,675)],[(588,725),(604,725),(592,800),(478,1002),(458,990),(530,860)],[(465,785),(502,800),(505,900),(430,950)],
     [(790,622),(804,622),(808,718),(836,730),(834,770),(815,800),(812,955),(765,960),(772,815),(752,780),(750,730),(786,718)],[(848,768),(853,772),(850,825),(762,1012),(740,1005),(812,850)],[(770,815),(745,960),(700,945)])
    wheel=poly([(622,760),(670,760),(690,850),(725,895),(645,915),(580,890),(605,840)])
    cv2.circle(wheel,tuple(map(int,z([(645,693)])[0])),45,255,-1)
    for a,b in [((645,572),(645,620)),((530,695),(570,695)),((715,693),(768,690)),((700,745),(730,778)),((575,625),(595,645))]: cap(wheel,a,b,8)
    tent=poly([(363,622),(425,618),(442,680),(418,712),(442,745),(428,770),(468,800),(468,835),(420,828),(368,775),(358,730),(385,690),(363,660)])
    wash=poly([(150,1080),(300,1200),(1000,1180),(1045,1200),(1000,1310),(960,1400),(860,1385),(828,1385),(830,1450),(400,1370),(395,1340),(310,1318),(305,1235),(200,1260),(165,1200)])
    bank=poly([(410,1275),(830,1362),(828,1465),(805,1465),(722,1530),(640,1520),(370,1465),(392,1370)])
    potg = np.zeros((H, W), np.uint8)
    for x, y, a, b in [(300, 592, 39, 34), (301, 612, 45, 36), (420, 553, 38, 33), (422, 574, 43, 32), (383, 640, 38, 33), (384, 664, 44, 36)]:
        cv2.ellipse(potg, (int(x * 1.5), int(y * 1.5)), (int(a * 1.5), int(b * 1.5)), 0, 0, 360, 255, -1)
    for x, y in [(282, 648), (298, 667), (320, 648), (329, 637), (334, 691), (367, 710), (402, 710), (408, 693), (438, 616), (424, 632), (372, 591), (474, 578)]:
        cv2.ellipse(potg, (int(x * 1.5), int(y * 1.5)), (20, 18), 0, 0, 360, 255, -1)
    cv2.rectangle(potg, (478, 822), (564, 872), 255, -1)
    small=poly([(300,345),(330,252),(362,255),(445,275),(450,300),(425,335),(440,352),(480,345),(500,375),(540,385),(620,370),(625,338),(700,350),(866,316),(872,326),(752,378),(715,440),(690,490),(640,516),(500,522),(400,508),(330,455),(298,400)],
     [(458,88),(468,86),(488,160),(516,170),(512,205),(503,212),(560,400),(540,415),(495,215),(465,200),(458,170),(476,165)],[(580,138),(588,145),(580,190),(520,290),(450,352),(430,345),(500,235)])
    barrel = poly([(850, 1385), (880, 1368), (935, 1370), (955, 1395), (948, 1520), (905, 1545), (860, 1520)])
    yy, xx = np.mgrid[:H, :W]
    obj = cv2.dilate(np.maximum.reduce([ship, wheel, tent, bank]), K5)
    old = np.maximum(obj, cv2.dilate(wash, K7))
    cover = cv2.erode(shift(np.maximum.reduce([ship, wheel, tent, wash, bank]), D), K5)     # painted over again anyway
    potnew = cv2.erode(shift(barrel, D), K5)
    free = (cover == 0) & (potnew == 0)
    # ---- what they uncover, by what belongs there ----
    keep = cv2.erode(shift(small, SD), K3); sm = (cv2.dilate(small, np.ones((11, 11))) > 0) & (keep == 0) & free
    sky = on(sm & (yy < 215) & (xx < 560)); sea1 = on(sm & (sky == 0))
    chest = poly([(176, 1250), (302, 1238), (320, 1330), (322, 1440), (355, 1470), (355, 1600), (200, 1600), (170, 1400)])
    deck = poly([(176, 1050), (188, 1252), (176, 1400), (355, 1470), (690, 1560), (962, 1560), (972, 1395), (1022, 1310), (1050, 1215), (1010, 1140), (900, 1050)])
    pots_old = cv2.dilate(potg, K7)
    # the deck around the old pots, with their rings and shadows
    cv2.fillPoly(pots_old, [np.int32([(365, 862), (424, 795), (660, 780), (692, 850), (690, 905), (668, 960), (655, 1062), (540, 1072), (480, 1056), (395, 1050), (365, 1000)])], 255)
    clear = np.zeros((H, W), np.uint8)       # clean planks: the paint for all of it
    for q in [(355, 858, 388, 1000), (640, 902, 712, 980), (640, 980, 672, 1060), (400, 1012, 480, 1052)]: clear[q[1]:q[3], q[0]:q[2]] = 255
    clear[cv2.dilate(potg, K7) > 0] = 0; pots_old[clear > 0] = 0
    post = poly([(955, 1385), (1030, 1300), (1030, 1600), (955, 1600)])
    wood = on((((deck > 0) & (chest == 0) & (post == 0) & ((yy < 790) | (barrel > 0) | (obj > 0))) | (pots_old > 0)) & free)
    rest = (old > 0) & free & (wood == 0) & (chest == 0) & (sm == 0) & (post == 0)
    edge = poly([(128, 1060), (182, 1040), (190, 1236), (158, 1236)])      # the strip of sea beside the left ramp
    left = on((rest & (xx < 334) & (yy >= 440)) | ((edge > 0) & free & (wood == 0)))
    bow = on(rest & (xx >= 700) & (xx < 822) & (yy >= 560))
    spar = on(rest & (xx >= 822) & (yy >= 560))
    mast = on(rest & (xx >= 610) & (yy < 560))
    sea = on(rest & (left == 0) & (bow == 0) & (spar == 0) & (mast == 0))
    todo = np.maximum.reduce([sky, sea1, wood, left, bow, spar, mast, sea])
    # ---- where the paint for each comes from ----
    f_wood = on(clear == 0)
    f_sky = on((poly([(385, 20), (452, 20), (450, 165), (420, 235), (365, 120)], [(525, 30), (600, 30), (632, 120), (560, 145)]) == 0) | (todo > 0))
    f_sea = np.maximum.reduce([water_only(P), cv2.dilate(np.maximum.reduce([ship, wheel, tent, small]), K7), todo])
    f_loc = np.maximum.reduce([cv2.dilate(obj, K3), cv2.dilate(small, K7), todo, wash])
    f_left = np.maximum(on(poly([(0, 760), (92, 830), (72, 900), (72, 1020), (95, 1075), (120, 1090), (150, 1200), (120, 1200), (0, 960)]) == 0), f_loc)
    f_bow = np.maximum(on(poly([(1105, 1140), (1165, 1125), (1125, 1250), (1078, 1330), (1030, 1390), (1010, 1370)]) == 0), f_loc)
    jobs = [(sky, (385, 60, 600, 230), f_sky, 3), (sea1, (385, 60, 690, 340), f_loc, 5), (sea, (300, 300, 720, 600), f_sea, 5),
            (left, (238, 430, 345, 730), f_left, 5), (bow, (690, 540, 830, 770), f_bow, 5), (spar, (740, 540, 905, 660), f_loc, 4),
            (mast, (605, 330, 760, 600), f_loc, 5), (wood, (310, 560, 765, 1130), f_wood, 10)]
    out = P.copy()
    with Pool(4) as pool:
        for m, r in pool.imap_unordered(fill, [(P,) + j + (exemplar,) for j in jobs]): out[m > 0] = r[m > 0]
    # planks run up the table: smoothing along them hides the patch seams and keeps the plank lines
    a = cv2.GaussianBlur(wood.astype(np.float32) / 255, (5, 5), 0)[..., None]
    soft = cv2.blur(out, (1, 15)).astype(np.float32); soft += np.random.default_rng(7).normal(0, 4, (H, W, 1))
    # contact shadow of the water, the ship and the targets on the deck
    sh = cv2.GaussianBlur(shift(np.maximum(wash, bank), D).astype(np.float32) / 255, (0, 0), 9)[..., None]
    out = np.clip(out * (1 - a) + (.75 * soft + .25 * out) * (1 - .55 * sh) * a, 0, 255).astype(np.uint8)
    # ---- and everything in its new place ----
    out = put(out, P, small, SD); out = put(out, P, wash, D, 9)
    for m in (tent, wheel, ship, bank, barrel): out = put(out, P, m, D)
    for x, y, side in POTS: out = pot(out, P, x, y, side)
    return out
