"""One-off: turns the previous single-table build into src/shell.html + src/engine.js with @@placeholders@@.
usage: make_shell.py <head.html> <engine module without assets>"""
import re, sys, colorsys, os
here = os.path.dirname(os.path.abspath(__file__)); src = os.path.join(here, '..', 'src')
h = open(sys.argv[1]).read(); m = open(sys.argv[2]).read()

def warm(r, g, b):
    H, L, S = colorsys.rgb_to_hls(r/255, g/255, b/255); d = H*360
    if S < .06: return r, g, b
    if 80 <= d <= 170: d, S = 37, min(1, S*1.0)          # green glow -> gaslight amber
    elif 225 <= d <= 330: d, S = 27, min(1, S*(.95 if L < .35 else .8))   # violet panels -> walnut / brass
    else: return r, g, b
    return tuple(round(v*255) for v in colorsys.hls_to_rgb(d/360, L, S))
a, z = h.index(':root {'), h.index('</style>')
css = h[a:z]
css = re.sub(r'#([0-9a-fA-F]{6})\b', lambda k: '#%02x%02x%02x' % warm(*(int(k[1][i:i+2], 16) for i in (0, 2, 4))), css)
css = re.sub(r'rgba\((\d+),(\d+),(\d+),', lambda k: 'rgba(%d,%d,%d,' % warm(*map(int, k.groups())), css)
css = css.replace('Haunted Manor UI palette', 'Time Machine UI palette')
css = re.sub(r'\.logo:not\(\.small\) \{[^}]*\}', ".logo:not(.small) { font: 900 46px/0.98 Cinzel, Georgia, serif; letter-spacing: 1px; color: #ffe6b0; text-shadow: 0 0 2px #000, 0 2px 0 #7a4713, 0 4px 0 #2a1405, 0 0 24px rgba(255,170,70,.7); }", css)
h = h[:a] + css + h[z:]
h = re.sub(r'@font-face \{[^}]*\}', '@font-face { font-family: Cinzel; font-weight: 900; src: url(@@FONT@@) format("woff2"); }', h)
h = h.replace('content="Haunted Manor"', 'content="Time Machine"').replace('content="#07040c"', 'content="#0a0603"').replace('<title>Haunted Manor Pinball</title>', '<title>Time Machine Pinball</title>')
h = re.sub(r'(name="app-version" content=")[^"]*', r'\g<1>@@VERSION@@', h)
h = re.sub(r'(name="claude:search" content=")[^"]*', r'\g<1>@@SEARCH@@', h)
h = re.sub(r'<link rel="icon" href="[^"]*"', '<link rel="icon" href="@@ICON@@"', h)
h = re.sub(r'(<script>)\(function\(\)\{"use strict";\nvar A=\{\},P="[^"]*",X=\[\[.*?\]\];', r'\1(function(){"use strict";\nvar A={},P=@@PREFIX@@,X=@@EXITS@@;', h, flags=re.S)
h = re.sub(r'<script>globalThis\.__PB_ASSETS = .*?</script>', '<script>globalThis.__PB_ASSETS = @@ASSETS@@</script>', h, flags=re.S)
s, e = m.index('Mt=(()=>{'), m.index('})(),Le=e=>')
m = m[:s] + 'Mt=@@TABLE@@' + m[e+4:]
s, e = m.index('fa=[['), m.index(',Ye=class'); m = m[:s] + 'fa=@@MELODY@@,ma=@@BASS@@' + m[e:]
m = m.replace('case"spook":', '@@SFX@@case"spook":', 1).replace('(D===2||D===6)&&', '@@TICK@@(D===2||D===6)&&', 1)
m = m.replace('var Jt="1.1.1"', 'var Jt="@@VERSION@@"').replace('color:"#9dff8a"', 'color:"#ffc46b"')
open(src+'/shell.html', 'w').write(h); open(src+'/engine.js', 'w').write(m)
print(len(h), len(m), sorted(set(re.findall('@@[A-Z]+@@', h+m))))
