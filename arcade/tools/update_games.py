#!/usr/bin/env python3
"""Rebuild some of the games inside an existing arcade page, and leave everything else byte for byte.

The published arcade also holds a game that is built elsewhere (Haunted Manor), so it is updated in place
instead of being built from scratch with build_arcade.py. Haunted Manor itself only gets the fixes of patch_manor.py.

Usage:  python3 arcade/tools/update_games.py LIVE.html OUT.html NEW_VERSION
"""
import json, re, sys, tempfile
import build_arcade as B
import patch_manor

src, out, version = sys.argv[1:4]
page = open(src, encoding='utf-8', newline='').read()

with tempfile.TemporaryDirectory(prefix='arcade-') as tmp:
    games = {
        'garden': B.time_garden(tmp),
        'dragon': B.game_html('dragon-castle', 'arcade.dc:', tmp, B.EXIT_DN)[0],
        'neon': B.game_html('neon-grid', 'arcade.ng:', tmp, B.EXIT_DN)[0],
        'skyline': B.neon_skyline(tmp),
        'hoard': B.golden_hoard(tmp),
    }
m = re.search(r'<script type="application/json" id="game-manor">(.*?)</script>', page, re.S)
games['manor'] = patch_manor.patch(json.loads(m[1]))
for name, html in games.items():
    tag = f'<script type="application/json" id="game-{name}">'
    if page.count(tag) != 1:
        sys.exit(f'{name}: expected one payload')
    i = page.index(tag) + len(tag)
    page = page[:i] + B.embed(html) + page[page.index('</script>', i):]

old = re.search(r'<meta name="app-version" content="arcade ([^"]+)">', page).group(1)
if page.count('arcade ' + old) != 2:
    sys.exit('version: expected it in the meta tag and on the select screen')
page = page.replace('arcade ' + old, 'arcade ' + version)
open(out, 'w', encoding='utf-8', newline='').write(page)
print(f'{out}: {old} -> {version}, {len(page.encode()) // 1024} KB')
