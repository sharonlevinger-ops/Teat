#!/usr/bin/env python3
"""Build the game as ONE self-contained HTML file (code, CSS and images inside).

That file opens directly inside the Claude app (a single-file artifact), like a card.
Usage:  python3 tools/build_single.py OUT.html      (needs `npx esbuild`, fetched on first run)

What differs from the web version (things the Claude viewer does not allow):
  * the table editor (a separate page) and "new table" are hidden
  * "challenge a friend" links and clip share/save are hidden (no query strings,
    no Web Share, no downloads in the viewer); everything else is the same game.
"""
import base64, os, re, shutil, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'pinball-single.html')
MIME = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg'}

tmp = tempfile.mkdtemp(prefix='pb-single-')
try:
    src = os.path.join(tmp, 'src')
    shutil.copytree(ROOT, src, ignore=shutil.ignore_patterns('.git', 'tools', 'node_modules'))
    # table images: served from an inline map instead of files
    assets = {}
    tables = os.path.join(src, 'tables')
    for d in os.listdir(tables):
        full = os.path.join(tables, d)
        if not os.path.isdir(full):
            continue
        for dp, _, files in os.walk(full):          # images, and the announcer clips in voice/ (v1.6.0)
            for f in sorted(files):
                ext = os.path.splitext(f)[1].lower()
                if ext in MIME:
                    rel = os.path.relpath(os.path.join(dp, f), full).replace(os.sep, '/')
                    b = open(os.path.join(dp, f), 'rb').read()
                    assets[f'{d}/{rel}'] = f'data:{MIME[ext]};base64,' + base64.b64encode(b).decode()
    n = 0
    for f in os.listdir(tables):
        if not f.endswith('.js'):
            continue
        p = os.path.join(tables, f); s = open(p, encoding='utf-8').read()
        s2, k = re.subn(r"new URL\('\./([\w-]+)/' \+ (\w+), import\.meta\.url\)\.href",
                        r"(globalThis.__PB_ASSETS?.['\1/' + \2] || new URL('./\1/' + \2, import.meta.url).href)", s)
        n += k
        if k:
            open(p, 'w', encoding='utf-8').write(s2)
    if not n:
        sys.exit('build_single: no table ASSET() helper found to patch')

    bundle = os.path.join(tmp, 'bundle.js')
    subprocess.run(['npx', '--yes', 'esbuild@0.28.2', os.path.join(src, 'main.js'), '--bundle', '--format=esm',
                    '--target=es2022', '--minify', '--legal-comments=none', '--outfile=' + bundle], check=True)
    js = open(bundle, encoding='utf-8').read().replace('</script', '<\\/script')
    css = open(os.path.join(src, 'css', 'pinball.css'), encoding='utf-8').read()
    html = open(os.path.join(src, 'index.html'), encoding='utf-8').read()
    icon = 'data:image/svg+xml;base64,' + base64.b64encode(open(os.path.join(src, 'icons', 'icon.svg'), 'rb').read()).decode()

    def sub(pattern, repl):
        global html
        new, k = re.subn(pattern, lambda m: repl, html)
        if k != 1:
            sys.exit(f'build_single: expected one match for {pattern!r}, found {k}')
        html = new
    single_css = ('\n/* single-file build: features the Claude viewer cannot run */\n'
                  '#btnEditor, #btnNewTable, #btnChallenge, #btnClip, #btnClipOver, #btnReportShare { display: none !important; }\n')
    sub(r'<link rel="stylesheet" href="css/pinball\.css">', '<style>\n' + css + single_css + '</style>')
    sub(r'<link rel="manifest" href="manifest\.json">\n', '')
    sub(r'<link rel="apple-touch-icon" href="icons/apple-touch-icon\.png">\n', '')
    sub(r'<link rel="icon" href="icons/icon\.svg" type="image/svg\+xml">', f'<link rel="icon" href="{icon}" type="image/svg+xml">')
    sub(r'<script type="module" src="main\.js"></script>',
        '<script>globalThis.__PB_ASSETS = ' + __import__('json').dumps(assets) + ';</script>\n'
        '<script type="module">\n' + js + '\n</script>')
    html = html.replace('<meta name="app-version"', '<meta name="app-build" content="single">\n<meta name="app-version"', 1)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, 'w', encoding='utf-8').write(html)
    print(f'{out}  {os.path.getsize(out) // 1024} KB, {len(assets)} images, {n} asset helper(s) patched')
finally:
    shutil.rmtree(tmp, ignore_errors=True)
