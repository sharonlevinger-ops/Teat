# Time Machine – pinball table

Steampunk table for the shared pinball engine (canvas, single HTML file, touch and keyboard).

- `src/table.js` – the table: `CFG` (all tunables), geometry, rules, drawing, texts
- `src/music.js` – the synth and one song per era (`musicSong` in the table picks it)
- `src/engine.js`, `src/shell.html` – shared engine and menus, with `@@placeholders@@`
- `build.py` – writes `dist/time-machine.html` (standalone) and `dist/arcade-game.html`
- `tools/add_to_arcade.py <arcade.html> <out.html>` – adds or replaces the table in the arcade page
- `tests/zone.cjs` – how long a ball stays in the bumper area (with and without the anti-stick rules)
- `tests/shots.cjs`, `tests/play.cjs`, `tests/rules.cjs`, `tests/looks.cjs`, `tests/arcade.cjs` – reach, whole games, rules, screenshots, arcade

- `tests/qa.cjs [name ...]` – release checks: frame rate, tunnelling, memory, saved data, screens, contrast, input, exploits, music
- `tests/gears.cjs <outdir>` – close-ups of the moving gears

Moving gears and hands are cut from the playfield picture at start (`GEARS`, tuned in `CFG.motion`).

The bumper area is tuned in `CFG.zone`: after `free` seconds kicks weaken, after `hard` seconds the ball is carried out.
