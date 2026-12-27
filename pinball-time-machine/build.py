#!/usr/bin/env python3
"""Builds dist/time-machine.html (standalone) and dist/arcade-game.html (for the arcade shell)."""
import base64, json, os, re, urllib.parse
root = os.path.dirname(os.path.abspath(__file__)); rd = lambda p: open(os.path.join(root, p), encoding='utf-8').read()
VERSION = '1.0.0'
uri = lambda p, t: f'data:{t};base64,' + base64.b64encode(open(os.path.join(root, p), 'rb').read()).decode()
clips = list(json.loads(rd('tools/voice.json')))
lamps = json.loads(rd('assets/lamps.json')); lamps['lamps'] = [[n, round(x, 1), round(y, 1)] for n, x, y in lamps['lamps']]
table = rd('src/table.js').rstrip()
fill = lambda s, k, v: re.sub(r'/\*@' + k + r'@\*/.*?/\*@END@\*/', lambda _: json.dumps(v, separators=(',', ':')), s, flags=re.S)
table = fill(fill(table, 'LAMPS', lamps), 'CLIPS', clips)
table = table[table.index('(() =>'):]
assets = {'time-machine/playfield.jpg': uri('assets/playfield.jpg', 'image/jpeg'), 'time-machine/lamps.webp': uri('assets/lamps.webp', 'image/webp'), 'time-machine/hud-frame.jpg': uri('assets/hud-frame.jpg', 'image/jpeg')}
assets.update({f'time-machine/voice/{c}.mp3': uri(f'assets/voice/{c}.mp3', 'audio/mpeg') for c in clips})
# 8 bars of clockwork waltz-march in A harmonic minor (midi notes, 0 = rest)
melody = [[69,0,72,76,0,75,76,0],[81,0,76,72,0,71,69,0],[77,0,74,77,81,0,77,74],[76,0,71,68,0,71,76,0],
          [81,83,84,0,83,81,76,0],[77,0,81,0,79,77,76,74],[76,0,80,0,83,80,76,71],[72,71,69,0,64,0,69,0]]
bass = [[33,3],[33,3],[38,3],[28,4],[33,3],[29,4],[28,4],[33,3]]
gear = "".join(f"<rect x='29' y='4' width='6' height='12' rx='2' transform='rotate({k*45} 32 32)'/>" for k in range(8))
icon = f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='14' fill='#2a1405'/><g fill='#f0b85a'>{gear}<circle cx='32' cy='32' r='20'/></g><circle cx='32' cy='32' r='15' fill='#2a1405'/><path d='M32 21v11l8 5' stroke='#ffe6b0' stroke-width='4' fill='none' stroke-linecap='round'/></svg>"
search = ("A vertical touch pinball game for iPhone. Time Machine, The Clockwork Chronometer: a steampunk table with a time portal ramp, a clock tower ramp, a phonograph, a steam boiler, an airship and three gear bumpers. "
          "Travel to four eras, wind the big clock to twelve for double scoring, lock balls for Chrono Multiball and reach PARADOX. Skill shot, LED display, recorded voice, missions and local high scores.")
base = {'VERSION': VERSION, 'SEARCH': search, 'ICON': 'data:image/svg+xml,' + urllib.parse.quote(icon), 'FONT': uri('assets/cinzel-900.woff2', 'font/woff2'),
        'ASSETS': json.dumps(assets), 'TABLE': table, 'MELODY': json.dumps(melody), 'BASS': json.dumps(bass),
        'SFX': re.sub(r'^//.*\n', '', rd('src/sound.js')), 'TICK': 'd(.02,D%2?.03:.055,D%2?5200:3900,"bandpass"),'}
exits = '[["#btnStart", "🕹 בחירת משחק אחר", ""], ["#btnRestart", "🕹 בחירת משחק אחר", ""], ["#btnAgain", "🕹 בחירת משחק אחר", ""]]'
page = rd('src/shell.html').rstrip() + '\n<script type="module">\n' + rd('src/engine.js') + '\n</script>\n</body>\n</html>\n'
os.makedirs(os.path.join(root, 'dist'), exist_ok=True)
for name, over in {'time-machine.html': {'PREFIX': '""', 'EXITS': '[]'}, 'arcade-game.html': {'PREFIX': '"arcade.tm:"', 'EXITS': exits}}.items():
    v = {**base, **over}
    out = re.sub('@@([A-Z]+)@@', lambda k: v[k[1]], page)
    open(os.path.join(root, 'dist', name), 'w', encoding='utf-8').write(out)
    print(name, len(out.encode()))
