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

## Tests
`node tests/run-all.mjs` (every suite; `--qa` adds the AI games) · `node tests/engine.mjs` (physics, flippers & input, reset, state machine; all tables) · `node tests/physics.mjs` (ramp/flipper/plunger regressions) · `node tests/rules.mjs` (rules/engine, deterministic) · `node tests/ui.cjs` (Playwright, real page) ·
`node tests/qa.mjs` (40 AI games: stuck/escape/tunnel detection) · `node tests/ramps.mjs` (ramp ride metrics).

## Controls
Left/right half of the screen = flippers (multi-touch). Hold LAUNCH (or the right side) and release to plunge.
Quick upward swipe = nudge; too many = TILT. Desktop: Z / M (or arrows), Space to launch, A / L to nudge.

## Dragon & Castle rules (`js/tables/dragon-castle-rules.js`)

- **Quest:** Storm the Gates (ramp shots) → the castle raises its **drawbridge** (a DRAWBRIDGE shot stops in the
  gate and lowers it; a castle shot meanwhile knocks on it and rolls back) → Castle Lock ×2 (each locked ball
  rolls down the plank into the **dungeon well**) → **Castle Siege Multiball** (the well erupts with 3 balls) →
  Slay the Dragon (health bar; every shot does damage) → next level. Every second dragon slain starts
  **Dragon's Hoard** (30 s wizard mode, 2 balls, every shot 25,000 × level).
- **Multiball:** Jackpot at the castle (grows by 5,000), every 3rd Jackpot lights the **Super Jackpot**
  on a Dragon Loop. Other shots score double.
- **Combos:** major shots within 4 s chain (2,500 × combo).
- **End-of-ball bonus:** ramps, loops, castle, bumpers, jackpots and dragon damage × multiplier.
- **Extra ball:** lit at the castle after slaying the dragon or 5 Dragon Loops.
- **Daily challenges:** three per day from `challenges`, tracked in localStorage.
- Engine support: ramp `stops` (pause, conditional `when`, `reverse`), ride-only ramps (`rideRamp`), multiball (`addBall`, `serveBall`, `lockBall`), `awardExtraBall`, quest status line
  via `table.status`, voice callouts (`message(text, { say })`) and generative music intensity.
