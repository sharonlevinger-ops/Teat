"""Adds (or replaces) this table in the arcade page. usage: add_to_arcade.py <arcade.html> <out.html>"""
import base64, json, os, re, sys
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
s = open(sys.argv[1], encoding='utf-8').read()
game = json.dumps(open(root + '/dist/arcade-game.html', encoding='utf-8').read(), ensure_ascii=False).replace('<', '\\u003c')
tag = f'<script type="application/json" id="game-timemachine">{game}</script>'
if 'id="game-timemachine"' in s:
    s = re.sub(r'<script type="application/json" id="game-timemachine">.*?</script>', lambda _: tag, s, flags=re.S)
else:
    a = s.index('<script type="application/json" id="game-manor">'); b = s.index('</script>', a) + 9
    s = s[:b] + '\n' + tag + s[b:]
    art = 'data:image/jpeg;base64,' + base64.b64encode(open(root + '/assets/card.jpg', 'rb').read()).decode()
    end = "best: () => Number(read('arcade.hm:pb-hi-haunted-manor')) || 0 },"
    assert s.count(end) == 1
    s = s.replace(end, end + f"\n    {{ id: 'timemachine', name: 'Time Machine', tag: 'מסע בזמן, מגדל שעון וספינת אוויר', art: '{art}', glow: '#ffb45c',\n      best: () => Number(read('arcade.tm:pb-hi-time-machine')) || 0 }},")
    assert s.count('arcade 1.9.0') == 2
    s = s.replace('arcade 1.9.0', 'arcade 1.10.0')
    old = 'and Haunted Manor, a haunted house with a midnight clock.'
    assert s.count(old) == 1
    s = s.replace(old, 'Haunted Manor, a haunted house with a midnight clock, and Time Machine, a steampunk journey through four eras.')
# version and search text of this release
s = re.sub(r'arcade 1\.10\.0', 'arcade 1.11.0', s); s = s.replace('a steampunk journey through four eras', 'a steampunk journey through five eras')
assert s.count('arcade 1.11.0') == 2 and s.count('through five eras') >= 1
open(sys.argv[2], 'w', encoding='utf-8').write(s); n = len(s.encode()); print(n, 'bytes,', round(n / 16777216 * 100), '% of the limit'); assert n < 16777216
