// Every tunable number of the game lives here.
const GAME_VERSION = '1.0.0';
const CFG = {
  DEBUG: false,
  table: { w: 612, h: 1160, cx: 280, drainY: 1150 },
  physics: { hz: 1000, maxFrame: 0.05, gravity: 1150, maxSpeed: 2700, drag: 0.09, ballR: 13, wallE: 0.42, friction: 0.012 },
  flipper: { len: 87, r0: 12, r1: 7.5, rest: 0.5, up: -0.52, upSpeed: 26, downSpeed: 15, eRest: 0.3, eMove: 0.12 },
  plunger: { x: 570, y: 1080, minV: 1720, maxV: 2250, chargeTime: 0.9, tapMs: 170, jitter: 160 },
  orrery: { x: 280, y: 330, sunR: 27, orbitR: 74, planetR: 17, speed: 0.55, speedFast: 1.5, kick: 640, sunKick: 480 },
  sling: { kick: 620, minImpact: 60, fade: 0.72, chain: 1.6, scatter: 110 },
  ramp: { climb: 7600, friction: 90, exitV: 260, crawl: 170 },
  scoop: { x: 526, y: 664, r: 19, hold: 1.1, vx: -480, vy: 120 },
  kickback: { v: -1750 },
  spinner: { gain: 0.03, damp: 1.1, tick: 1 },
  nudge: { v: 150, side: 130, tiltAdd: 0.36, tiltDecay: 0.17, swipePx: 46, swipeMs: 190 },
  stuck: { speed: 14, secs: 2.6, hopeless: 14 },
  rules: {
    balls: 3, ballSave: 14, saveGrace: 2, multiSave: 14, maxMult: 5,
    sunSpot: 4, lunaFirst: 2, lunaNext: 3, lunaReset: 0.8,
    comboWindow: 5, comboMax: 8, comboExtraBall: 5,
    wizSecs: 60, wizSave: 60, missionStep: 1, missionTimeStep: 4, skillWindow: 9,
  },
  score: {
    planet: 1500, sun: 5000, sling: 250, spin: 1200, lane: 5000, lanesDone: 50000, target: 8000, luna: 100000,
    standup: 7500, orbit: 30000, ramp: 40000, scoop: 25000, combo: 50000, skill: 500000,
    missionHit: 50000, missionDone: 1000000, missionSec: 20000,
    eclipse: 250000, jackpot: 500000, jackpotStep: 100000, superJackpot: 2500000,
    wizShot: 1000000, wizAll: 10000000, bonusShot: 5000, bonusPlanet: 50000,
  },
  fx: { shake: 1, particles: 220, trail: 14, hitStop: 0.06 },
  audio: { master: 0.85, sfx: 0.8, music: 0.34 },
};
