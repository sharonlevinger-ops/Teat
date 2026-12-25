#!/usr/bin/env python3
"""Put this game into the Pinball Arcade page, or replace the copy that is already there.

Usage:  python3 tools/build_single.py game.html
        python3 -I tools/add_to_arcade.py ARCADE.html game.html OUT.html ARCADE_VERSION
The other games inside the page are not touched. Needs cv2 for the card picture.
"""
import base64, json, os, re, sys
import cv2

arcade, game, out, version = sys.argv[1:5]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ID, NS = 'hoard', 'arcade.gh:'
s, g = open(arcade, encoding='utf-8').read(), open(game, encoding='utf-8').read()

def once(text, old, new):
    if text.count(old) != 1:
        sys.exit(f'add_to_arcade: expected one {old[:60]!r}, found {text.count(old)}')
    return text.replace(old, new)

# the wrapper Neon Skyline uses (same engine): own storage names, and a button back to the table select
sky = json.loads(re.search(r'<script type="application/json" id="game-skyline">(.*?)</script>', s, re.S)[1])
a = sky.index('<script>(function(){"use strict";'); wrapper = sky[a:sky.index('</script>', a) + 9]
wrapper = once(wrapper, 'P="arcade.ns:"', f'P="{NS}"')
i = g.index('<script>'); g = g[:i] + wrapper + '\n' + g[i:]
block = f'<script type="application/json" id="game-{ID}">' + json.dumps(g).replace('<', '\\u003c') + '</script>\n'

img = cv2.imread(os.path.join(ROOT, 'tables', 'golden-hoard', 'playfield.jpg'))
img = cv2.resize(img, (500, round(500 * img.shape[0] / img.shape[1])), interpolation=cv2.INTER_AREA)
art = base64.b64encode(cv2.imencode('.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, 84])[1]).decode()
card = (f"    {{ id: '{ID}', name: 'Golden Hoard', tag: 'מטמון, קרב דרקון ומצור על הטירה', art: 'data:image/jpeg;base64,{art}', glow: '#ffcf4a',\n"
        f"      best: () => Number(read('{NS}pb-hi-golden-hoard')) || 0 }},\n")

s = re.sub(rf'<script type="application/json" id="game-{ID}">.*?</script>\n', '', s, flags=re.S)
s = re.sub(rf"    \{{ id: '{ID}', .*?\|\| 0 \}},\n", '', s, flags=re.S)
k = s.rindex('<script>'); head, code = s[:k], s[k:]
j = code.index('  ];\n  const LAST_KEY'); code = code[:j] + card + code[j:]
code = code.replace('// ארבעת השולחנות:', '// השולחנות:')
head = re.sub(r'arcade \d+\.\d+\.\d+', 'arcade ' + version, head)
if 'claude:search' not in head[:3000]:
    head = once(head, '<title>Pinball Arcade</title>\n', '<title>Pinball Arcade</title>\n<meta name="claude:search" content="A pinball arcade for phones: swipe between table cards and play one with touch flippers. Tables: Dragon Castle, Time Garden, Neon Grid, Neon Skyline and Golden Hoard, a dragon guarding a treasure. Each table has its own rules, music and best score kept on the device. Hebrew menus on a dark night-sky select screen.">\n')
open(out, 'w', encoding='utf-8').write(head + block + code)
print(out, os.path.getsize(out) // 1024, 'KB')
