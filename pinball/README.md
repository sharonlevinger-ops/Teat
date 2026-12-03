# Pinball (Dragon & Castle) – MVP

Portrait pinball for iPhone Safari, no build step. Open `pinball/index.html` from any static host.

## Structure
- `js/engine/` – table-agnostic engine
  - `physics.js` – ball vs segments / circles / rotating flippers, one-way gates, kickers
  - `game.js` – ball lifecycle, plunger, sensors (lanes, ramps, saucers, orbits), drop targets, scoring, multiplier, ball save, nudge/tilt, high score
  - `renderer.js` – canvas renderer with cached art layers, camera modes (classic / 3D / follow)
  - `input.js` – multi-touch flippers (left/right half), swipe-up nudge, keyboard + mouse
  - `audio.js`, `storage.js`, `geometry.js`
- `js/tables/dragon-castle.js` – geometry, rules and theme of the first table
- `js/tables/dragon-castle-art.js` – procedural art for that table

## Adding a table
Create `js/tables/<name>.js` exporting the same shape (walls, flippers, bumpers, ramps, …, `rules`, `theme`),
register it in `TABLES` in `js/main.js`, and open `index.html?table=<id>`.

## Controls
Left/right half of the screen = flippers (multi-touch). Hold LAUNCH (or the right side) and release to plunge.
Quick upward swipe = nudge; too many = TILT. Desktop: Z / M (or arrows), Space to launch, A / L to nudge.
