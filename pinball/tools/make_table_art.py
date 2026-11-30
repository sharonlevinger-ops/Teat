"""Builds a new table's playfield texture from its concept art (assets/tables/<id>/concept.jpg):
removes the drawn flippers (3D flippers are placed over them) and upscales 2x.
Flipper positions come from the table's layout (js/tables/<id>.js) via a small node dump.
Run:  python3 pinball/tools/make_table_art.py ice dragon ocean
"""
import cv2, numpy as np, os, sys, json, math, subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
DUMP = """import * as L from './js/layout.js'; L.useTable(process.argv[1]);
console.log(JSON.stringify({ flippers: L.flippers }));"""

# 'caps': drawn flippers measured on the art, (pivot, tip, pivot radius, tip radius) incl. the black outline
OPTS = {'ocean': {'geom': False, 'color': False, 'method': 'swatch', 'swatch': [(378, 1058, 408, 1088), (345, 1064, 375, 1094), (375, 1058, 405, 1088)],
                  'caps': [((263, 1066), (335, 1109), 21, 14), ((488, 1066), (412, 1106), 23, 16)]}}  # sand is smooth: interpolate instead of copying patches

def run(tid):
    o = OPTS.get(tid, {}); g = o.get('grow', 5)
    src = cv2.imread(os.path.join(ROOT, 'assets', 'tables', tid, 'concept.jpg'))
    H, W = src.shape[:2]
    lay = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', DUMP, tid], cwd=ROOT))
    mask = np.zeros((H, W), np.uint8)
    for f in (lay['flippers'] if o.get('geom', True) else []):
        x0, y0 = f['x'], f['y']
        x1, y1 = x0 + math.cos(f['rest']) * f['len'], y0 + math.sin(f['rest']) * f['len']
        p, q = (int(round(x0)), int(round(y0))), (int(round(x1)), int(round(y1)))
        cv2.line(mask, p, q, 255, thickness=2 * (f['r0'] + g))
        cv2.circle(mask, p, f['r0'] + g + 1, 255, -1); cv2.circle(mask, q, f['r1'] + g + 2, 255, -1)
    for (p0, p1, r0, r1) in o.get('caps', []):
        cv2.line(mask, p0, p1, 255, thickness=int((r0 + r1)))
        cv2.circle(mask, p0, r0, 255, -1); cv2.circle(mask, p1, r1, 255, -1)
    # the drawn flipper itself: bright body + its dark outline, found by colour near each flipper
    hsv = cv2.cvtColor(src, cv2.COLOR_BGR2HSV)
    for f in (lay['flippers'] if o.get('color', True) else []):
        bx0, by0 = int(f['x'] - 40), int(f['y'] - 45)
        bx1, by1 = int(f['x'] + math.cos(f['rest']) * f['len'] + 40), int(f['y'] + math.sin(f['rest']) * f['len'] + 45)
        X0, X1 = sorted((bx0, bx1)); Y0, Y1 = sorted((by0, by1))
        roi = hsv[Y0:Y1, X0:X1]
        body = ((roi[..., 2] > 185) & (roi[..., 1] < 60)).astype(np.uint8) * 255
        body = cv2.morphologyEx(body, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        nb, lb, st, _ = cv2.connectedComponentsWithStats(body, 8)
        if nb > 1:
            big_i = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
            if st[big_i, cv2.CC_STAT_AREA] > 120:
                blob = cv2.dilate((lb == big_i).astype(np.uint8) * 255, np.ones((3, 3), np.uint8), iterations=o.get('outline', 6))
                mask[Y0:Y1, X0:X1] = np.maximum(mask[Y0:Y1, X0:X1], blob)
    clean = src.copy()
    n, labels, stats, _ = cv2.connectedComponentsWithStats((mask > 0).astype(np.uint8), 8)
    for k in range(1, n):
        x, y, w, h, _ = stats[k]
        M = 40
        X0, Y0, X1, Y1 = max(0, x - M), max(0, y - M), min(W, x + w + M), min(H, y + h + M)
        sub = src[Y0:Y1, X0:X1].copy(); hole = labels[Y0:Y1, X0:X1] == k
        out = sub.copy()
        cv2.xphoto.inpaint(sub, (~hole).astype(np.uint8) * 255, out, cv2.xphoto.INPAINT_FSR_BEST if o.get('method') == 'fsr' else cv2.xphoto.INPAINT_SHIFTMAP)
        if o.get('method') == 'fsr':
            out = np.clip(out + np.random.default_rng(k).normal(0, 6, out.shape), 0, 255).astype(np.uint8)  # sand grain
        sub[hole] = out[hole]; clean[Y0:Y1, X0:X1] = sub
    if o.get('method') == 'swatch':
        # scatter soft-edged patches of a clean floor swatch, colour-matched to the local surroundings
        sws = o['swatch'] if isinstance(o['swatch'], list) else [o['swatch']]
        sws = [src[b:d, a:c].astype(np.float32) for (a, b, c, d) in sws]
        rng = np.random.default_rng(4); P = 14
        win = np.outer(np.hanning(P), np.hanning(P)).astype(np.float32)[..., None] + 1e-3
        acc = np.zeros((H + P, W + P, 3), np.float32); ws = np.zeros((H + P, W + P, 1), np.float32)
        ys, xs = np.where(mask > 0)
        for yy in range(max(0, ys.min() - P), min(H, ys.max() + P), P // 2):
            for xx in range(max(0, xs.min() - P), min(W, xs.max() + P), P // 2):
                sw = sws[rng.integers(0, len(sws))]
                oy = rng.integers(0, sw.shape[0] - P + 1); ox = rng.integers(0, sw.shape[1] - P + 1)
                patch = sw[oy:oy + P, ox:ox + P]
                if rng.random() < 0.5: patch = patch[:, ::-1]
                if rng.random() < 0.5: patch = patch[::-1]
                acc[yy:yy + P, xx:xx + P] += patch * win; ws[yy:yy + P, xx:xx + P] += win
        tex = (acc / np.maximum(ws, 1e-3))[P // 2:P // 2 + H, P // 2:P // 2 + W]
        hv = cv2.cvtColor(src, cv2.COLOR_BGR2HSV)
        wgt = ((mask == 0) & (hv[..., 2] > 115) & (hv[..., 1] > 45) & (hv[..., 1] < 170)).astype(np.float32)
        mean = cv2.GaussianBlur(src.astype(np.float32) * wgt[..., None], (0, 0), 10) / np.maximum(cv2.GaussianBlur(wgt, (0, 0), 10)[..., None], 1e-3)
        detail = tex - cv2.GaussianBlur(tex, (0, 0), 3)
        detail = detail.mean(axis=2, keepdims=True)              # luminance-only speckle: no coloured blotches
        grain = cv2.GaussianBlur(np.random.default_rng(9).normal(0, 1, (H, W)).astype(np.float32), (0, 0), 0.7)[..., None] * 4
        fill = np.clip(mean + detail * 0.9 + grain, 0, 255)
        clean = np.where(mask[..., None] > 0, fill, clean).astype(np.uint8)
    soft = cv2.GaussianBlur((mask > 0).astype(np.float32), (0, 0), 1.5)[..., None]
    clean = np.clip(clean * soft + src * (1 - soft), 0, 255).astype(np.uint8)
    big = cv2.resize(clean, (W * 2, H * 2), interpolation=cv2.INTER_LANCZOS4)
    big = cv2.addWeighted(big, 1.3, cv2.GaussianBlur(big, (0, 0), 1.2), -0.3, 0)
    cv2.imwrite(os.path.join(ROOT, 'assets', 'tables', tid, 'playfield.jpg'), big, [cv2.IMWRITE_JPEG_QUALITY, 88])
    print('ok', tid)

for t in sys.argv[1:] or ['ice', 'dragon', 'ocean']: run(t)
