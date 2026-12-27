// Developer switches. Keep DEBUG false in every release.
// DEBUG = true draws a debug overlay on the table: ramp mouths (lip line, axis and
// entry cone), ball velocity vectors, FPS, game state and the last ramp entry
// (angle to the mouth's axis, accepted or rejected).
export const DEBUG = false;

// Game feel ("juice") settings, v1.5.3. Every effect has its own on/off switch and
// intensity, so it can be tuned without touching the code. Speeds are in table
// units per second (the ball leaves a strong flip at roughly 1500-2500).
// The "reduced effects" setting (game.reduceFx) turns off the screen shake,
// halves the sparks and dims the flipper glow.
export const FEEL = {
  // the moment a swinging flipper bats the ball
  flipperHit: {
    on: true,
    delayMs: 20,          // effects fire 20 ms after first contact, when the ball has its real exit speed
    minSpeed: 600,        // weaker shots get no impact effects
    strongSpeed: 1500,    // from here: hit-stop and a "medium" haptic
    hugeSpeed: 2100,      // from here: a tiny screen shake and a bright ball trail
    sound: { on: true, volume: 1 },                                   // 'flipHit': pitch and volume follow the shot strength
    sparks: { on: true, min: 3, max: 8, cap: 10, speed: 220, color: '#ffe9b8' },   // burst at the contact point, along the shot
    hitStop: { on: true, ms: 30, cooldownMs: 300 },                   // strong hits only; never two in a row
    haptic: { on: true },                                             // light (medium for strong hits); iOS may only buzz on the press
    glow: { on: true, intensity: 0.55, ms: 110 },                     // the flipper lights up briefly
    shake: { on: true, px: 1.5 },                                     // huge hits only; off with reduced effects
    trail: { on: true, ms: 250 },                                     // huge hits only
  },
  // a ball caught on a raised (held) flipper
  cradle: { on: true, minImpact: 260, volume: 1 },
  // the rails reopening after the rail rest (Time Garden)
  railOpen: { on: true, volume: 1 },
  // the rails closing for their rest (Time Garden), v1.5.4
  railClose: { on: true, volume: 1 },
  // recorded announcer (v1.6.0): short lines on the big moments. The player switches it in the settings (🗣 קריין);
  // on = default before the player chose, volume = loudness of the lines (0..1.5)
  voice: { on: true, volume: 1 },
  // pop bumpers and slingshots (v1.5.4): effects grow with the impact speed between lowSpeed and highSpeed
  bumper: {
    on: true, lowSpeed: 200, highSpeed: 1200,
    sparks: { on: true, min: 5, max: 10, color: '#ffd23c' },
    shake: { on: true, min: 2, max: 3.5 },          // px; off with reduced effects
    haptic: { on: true },
  },
  sling: {
    on: true, lowSpeed: 200, highSpeed: 1200,
    sparks: { on: true, min: 3, max: 6, color: '#ffd9a0' },
    shake: { on: true, min: 1.5, max: 2.5 },
    haptic: { on: true },
  },
};
