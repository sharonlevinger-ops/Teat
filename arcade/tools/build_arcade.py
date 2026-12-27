#!/usr/bin/env python3
"""Pinball Arcade: ארבעת השולחנות בקובץ HTML אחד, עם מסך בחירה.

כל משחק נשאר כמו שהוא: הקוד שלו נארז (esbuild) בלי שינוי, ורץ בתוך iframe משלו.
מבחוץ מוזרק רק "shim" קטן לפני קוד המשחק:
  * קבצי assets (תמונות, mp3) מוגשים מתוך הקובץ במקום מהרשת (fetch ו-Image.src).
  * localStorage של Dragon Castle ושל Neon Grid מקבל קידומת משלו, כי שניהם
    משתמשים באותם מפתחות (pinball.sound, pinball.camera ...) ולא יתנגשו.
  * window.claude של הדף הראשי מועבר פנימה (שמירת קליפ ב-Time Garden).

Usage:  python3 arcade/tools/build_arcade.py OUT.html
Time Garden נבנה מ-pinball/ עם tools/build_single.py; Dragon Castle ו-Neon Grid
נלקחים כמו שהם מ-arcade/games/.
"""
import base64, json, os, re, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ARCADE = os.path.dirname(HERE)
REPO = os.path.dirname(ARCADE)
VERSION = '1.4.0'
out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'pinball-arcade.html')
MIME = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml'}


def b64(path):
    return base64.b64encode(open(path, 'rb').read()).decode()


def shim(assets, prefix, exits):
    """Runs before the game's own code. assets: {path: [mime, base64]}; prefix: localStorage namespace or '';
    exits: [[selector, label, class]] - an "other games" button is added right after each matching menu button."""
    return ('<script>(function(){"use strict";\n'
            'var A=' + json.dumps(assets) + ',P=' + json.dumps(prefix) + ',X=' + json.dumps(exits, ensure_ascii=False) + ';\n'
            + SHIM_JS + '})();</script>\n')


# "other games" button: in the game's own menus (start, pause, game over), right after an existing button
EXIT_DN = [[f'[data-act="{a}"]', '🕹 בחירת משחק אחר', ''] for a in ('start', 'restart', 'again')]
EXIT_TG = [['#btnStart', '🕹 בחירת משחק אחר', ''], ['#btnRestart', '🕹 בחירת משחק אחר', ''], ['#btnAgain', '🕹 בחירת משחק אחר', '']]


SHIM_JS = r'''
function key(u){u=String(u);if(u.indexOf('./')===0)u=u.slice(2);return Object.prototype.hasOwnProperty.call(A,u)?u:null;}
var bytes={};
function getBytes(k){if(!bytes[k]){var s=atob(A[k][1]),b=new Uint8Array(s.length);for(var i=0;i<s.length;i++)b[i]=s.charCodeAt(i);bytes[k]=b;}return bytes[k];}
// fetch: asset paths are answered from the inline map (no network)
var f0=window.fetch&&window.fetch.bind(window);
window.fetch=function(input,init){var k=typeof input==='string'?key(input):null;
  if(k)return Promise.resolve(new Response(getBytes(k).slice(),{status:200,headers:{'Content-Type':A[k][0]}}));
  return f0?f0(input,init):Promise.reject(new TypeError('fetch unavailable'));};
// <img>.src: asset paths become data: URLs
var d=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
if(d&&d.set)Object.defineProperty(HTMLImageElement.prototype,'src',{configurable:true,enumerable:d.enumerable,get:d.get,
  set:function(v){var k=key(v);d.set.call(this,k?'data:'+A[k][0]+';base64,'+A[k][1]:v);}});
// window.claude of the hosting page (downloads capability)
try{if(!window.claude&&window.parent!==window&&window.parent.claude)window.claude=window.parent.claude;}catch(e){}
// localStorage namespace, so two games with the same keys keep their own values
if(P){var real=null;try{real=window.localStorage;}catch(e){real=null;}
  if(real){var ns={
    getItem:function(k){return real.getItem(P+k);},
    setItem:function(k,v){real.setItem(P+k,String(v));},
    removeItem:function(k){real.removeItem(P+k);},
    keys:function(){var r=[];for(var i=0;i<real.length;i++){var k=real.key(i);if(k&&k.indexOf(P)===0)r.push(k.slice(P.length));}return r;},
    key:function(i){return this.keys()[i]===undefined?null:this.keys()[i];},
    clear:function(){var self=this;this.keys().forEach(function(k){self.removeItem(k);});}};
    Object.defineProperty(ns,'length',{get:function(){return ns.keys().length;}});
    try{Object.defineProperty(window,'localStorage',{configurable:true,get:function(){return ns;}});}catch(e){}}}
// "other games" button in the game's own menus; the arcade page answers the message by going back to the table select
function scan(){X.forEach(function(r){document.querySelectorAll(r[0]).forEach(function(a){
  var n=a.nextElementSibling;if(n&&n.classList.contains('arcade-exit'))return;
  var b=document.createElement('button');b.type='button';b.className=(r[2]?r[2]+' ':'')+'arcade-exit';b.textContent=r[1];
  b.addEventListener('click',function(e){e.stopPropagation();try{window.parent.postMessage({arcade:'exit'},'*');}catch(err){}});
  a.insertAdjacentElement('afterend',b);});});}
if(X.length&&window.parent!==window)document.addEventListener('DOMContentLoaded',function(){scan();
  new MutationObserver(scan).observe(document.body,{childList:true,subtree:true});});
'''


def esbuild(entry, outfile):
    subprocess.run(['npx', '--yes', 'esbuild@0.28.2', entry, '--bundle', '--format=esm', '--target=es2022',
                    '--minify', '--legal-comments=none', '--outfile=' + outfile], check=True)
    return open(outfile, encoding='utf-8').read().replace('</script', '<\\/script')


def game_html(folder, prefix, tmp, exits):
    """One multi-file game (index.html + css/ + js/ + assets/) as one HTML string, code unchanged."""
    root = os.path.join(ARCADE, 'games', folder)
    html = open(os.path.join(root, 'index.html'), encoding='utf-8').read()
    assets = {}
    for dp, _, files in os.walk(os.path.join(root, 'assets')):
        for f in sorted(files):
            ext = os.path.splitext(f)[1].lower()
            if ext in MIME:
                p = os.path.join(dp, f)
                assets[os.path.relpath(p, root).replace(os.sep, '/')] = [MIME[ext], b64(p)]

    def css_tag(m):
        return '<style>\n' + open(os.path.join(root, m.group(1)), encoding='utf-8').read() + '\n</style>'
    html, k = re.subn(r'<link rel="stylesheet" href="(css/[\w.-]+\.css)">', css_tag, html)
    if not k:
        sys.exit(f'{folder}: no stylesheet link found')
    js = esbuild(os.path.join(root, 'js', 'main.js'), os.path.join(tmp, folder + '.js'))
    tag = '<script type="module" src="js/main.js"></script>'
    if html.count(tag) != 1:
        sys.exit(f'{folder}: expected one main.js script tag')
    html = html.replace(tag, shim(assets, prefix, exits) + '<script type="module">\n' + js + '\n</script>')
    return html, len(assets)


def time_garden(tmp):
    p = os.path.join(tmp, 'tg.html')
    subprocess.run([sys.executable, os.path.join(REPO, 'pinball', 'tools', 'build_single.py'), p], check=True)
    html = open(p, encoding='utf-8').read()
    i = html.find('<script')
    if i < 0:
        sys.exit('time garden: no script found')
    return html[:i] + shim({}, '', EXIT_TG) + html[i:]


def neon_skyline(tmp):
    # built from neon-skyline/ (same engine family as Time Garden); its own localStorage namespace,
    # because both games use the same shell keys (pb-table, pb-streak, pb-challenge ...)
    p = os.path.join(tmp, 'ns.html')
    subprocess.run([sys.executable, os.path.join(REPO, 'neon-skyline', 'tools', 'build_single.py'), p], check=True)
    html = open(p, encoding='utf-8').read()
    i = html.find('<script')
    if i < 0:
        sys.exit('neon skyline: no script found')
    return html[:i] + shim({}, 'arcade.ns:', EXIT_TG) + html[i:]


def golden_hoard(tmp):
    # golden-hoard/: same engine family and the same wrapper as Neon Skyline
    p = os.path.join(tmp, 'gh.html')
    subprocess.run([sys.executable, os.path.join(REPO, 'golden-hoard', 'tools', 'build_single.py'), p], check=True)
    html = open(p, encoding='utf-8').read()
    i = html.find('<script>')
    if i < 0:
        sys.exit('golden hoard: no script found')
    return html[:i] + shim({}, 'arcade.gh:', EXIT_TG) + html[i:]


def embed(s):
    # a JSON string inside <script type="application/json">: no "<" at all, so nothing can close the tag
    return json.dumps(s).replace('<', '\\u003c')


def main():
    with tempfile.TemporaryDirectory(prefix='arcade-') as tmp:
        games = {}
        games['garden'] = time_garden(tmp)
        games['dragon'], nd = game_html('dragon-castle', 'arcade.dc:', tmp, EXIT_DN)
        games['neon'], nn = game_html('neon-grid', 'arcade.ng:', tmp, EXIT_DN)
        games['skyline'] = neon_skyline(tmp)
        tg_ver = re.search(r'<meta name="app-version" content="([^"]+)"', games['garden'])
        launcher = open(os.path.join(ARCADE, 'launcher.html'), encoding='utf-8').read()
        cards = {n: 'data:image/jpeg;base64,' + b64(os.path.join(ARCADE, 'cards', n + '.jpg')) for n in ('dragon', 'garden', 'neon', 'skyline')}
        for n, uri in cards.items():
            launcher = launcher.replace(f'cards/{n}.jpg', uri)
        payload = ''.join(f'<script type="application/json" id="game-{n}">{embed(h)}</script>\n' for n, h in games.items())
        if launcher.count('<!--GAMES-->') != 1:
            sys.exit('launcher: missing <!--GAMES--> marker')
        launcher = launcher.replace('<!--GAMES-->', payload).replace('{{VERSION}}', VERSION)
        open(out, 'w', encoding='utf-8').write(launcher)
        print(f'{out}  {os.path.getsize(out) // 1024} KB  (Time Garden {tg_ver.group(1) if tg_ver else "?"}, '
              f'Dragon {nd} assets, Neon {nn} assets)')


if __name__ == '__main__':
    main()
