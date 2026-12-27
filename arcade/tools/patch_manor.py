"""Fixes for Haunted Manor, applied to its built page inside the arcade.

Its source is not in this repository, so the fixes are exact text replacements in the minified bundle of 1.1.0.
Every text must be found exactly once; anything else stops the build, so a rebuilt Haunted Manor is never half patched.
"""
import sys

OLD, NEW = '1.1.0', '1.1.1'
FIXES = [
    # the graph crashed when every game so far ended with 0 points, and the game over screen never opened
    ('n=t.findIndex(p=>p.s===s);return`<svg', 'n=Math.max(0,t.findIndex(p=>p.s===s));return`<svg'),
    # a resumed ball keeps its points and progress, and counts as used only once it was launched
    ('score:this.score,ballScore0:e?this.score:this.ballScore0??this.score,ballNo:', 'score:this.score,ballNo:'),
    ('resumed:!e&&this.resumedBall===this.ballNo,...!e&&this.ballBegin||this.progressState()', 'resumed:!e&&this.resumedBall===this.ballNo&&!this.saveArmed,...this.progressState()'),
    ('Number.isFinite(e.ballScore0)?e.ballScore0:e.score', 'Number.isFinite(e.score)?e.score:0'),
    ('(e.ballScore0??e.score)', '(e.score)'),
    ('this.ballSaveUntil=this.time+(s.ballSaveSecs??10))', 'this.ballSaveUntil=this.time+(s.ballSaveSecs??10),this.onBallLive?.())'),
    ('function ea(e,t){', 'b.onBallLive=()=>ea(performance.now(),!0);function ea(e,t){'),
    # endless games: with both flippers up the gap was 30.4, the ball is 30 wide. 94 = the gap of Golden Hoard (38)
    ('{len:98,r0:14', '{len:94,r0:14'),
    # and the extra ball save time added up to more than half of the game
    ('save:20,cooldown', 'save:8,cooldown'),
    ('intro:2,save:10', 'intro:2,save:4'),
    ('crypt:{points:5e5,save:10}', 'crypt:{points:5e5,save:6}'),
    ('ballSave:15,mbSave:15', 'ballSave:15,mbSave:8'),
    ('<meta name="app-version" content="' + OLD + '">', '<meta name="app-version" content="' + NEW + '">'),
    ('="' + OLD + '",Oe=class', '="' + NEW + '",Oe=class'),
]


def patch(html):
    if f'<meta name="app-version" content="{NEW}">' in html:
        return html
    for old, new in FIXES:
        if html.count(old) != 1:
            sys.exit(f'patch_manor: expected one {old!r}, found {html.count(old)}')
        html = html.replace(old, new)
    return html
