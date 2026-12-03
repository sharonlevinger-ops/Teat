// Active table layout. Every name below is a live binding: useTable() swaps the whole table
// before the physics, world and game are built (switching tables reloads the page).
import forest from './tables/forest.js';
import ice from './tables/ice.js';
import dragon from './tables/dragon.js';
import ocean from './tables/ocean.js';

export const TABLES = [
  { id: 'forest', build: forest, name: 'היער והטירה', emoji: '🌲' },
  { id: 'ocean', build: ocean, name: 'הממלכה התת-ימית', emoji: '🌊' },
  { id: 'dragon', build: dragon, name: 'הר הדרקון', emoji: '🐉' },
  { id: 'ice', build: ice, name: 'ארמון הקרח', emoji: '❄️' },
];

export let IMG, BALL_R, CX, FIELD, walls, CENTER_POST, posts, slings, bumpers, flippers, dropTargets, shieldTargets,
  castleGate, holes, spinner, rollovers, kickbacks, pool, ramps, PLUNGER, DRAIN_Y, inOutlane, OUTLANE_Y, LAMPS, gates,
  SLING_L, SLING_R, MUSH_SPRITES, TARGET_SPRITE, TOWER_POLY, CASTLE_POLY, MINE_POLY, STRUCTURE_MOVES,
  ID, ART, TEXT, PRACTICE, FX, standups, trapZone, current, MISSIONS, MISSION_FINAL;

export function useTable(id) {
  const t = (TABLES.find((x) => x.id === id) || TABLES[0]).build();
  ({ IMG, BALL_R, CX, FIELD, walls, CENTER_POST, posts, slings, bumpers, flippers, dropTargets, shieldTargets,
    castleGate, holes, spinner, rollovers, kickbacks, pool, ramps, PLUNGER, DRAIN_Y, inOutlane, OUTLANE_Y, LAMPS, gates,
    SLING_L, SLING_R, MUSH_SPRITES, TARGET_SPRITE, TOWER_POLY, CASTLE_POLY, MINE_POLY, STRUCTURE_MOVES,
    ID, ART, TEXT, PRACTICE, FX, standups, trapZone, current, MISSIONS, MISSION_FINAL } = t);
  MISSIONS ??= null; MISSION_FINAL ??= null;
  standups ??= []; trapZone ??= null; current ??= null;
  TOWER_POLY ??= []; CASTLE_POLY ??= []; MINE_POLY ??= []; MUSH_SPRITES ??= []; gates ??= [];
  // outlane save path: up the outlane, a hop over the inlane guide, then down the inlane to the flipper
  for (const k of kickbacks) {
    const [ix, iy] = k.inlane, d = ix - k.x;
    ramps['kick' + k.side] = { hidden: true, noScore: true, minSpeed: Infinity, entry: { x: -1e4, y: -1e4, w: 0, diry: -1 }, exit: { vx: 0, vy: 240 },
      pts: [[k.x, k.trig, 0], [k.x, k.top + 25, 14], [k.x + d * 0.3, k.top - 40, 40], [k.x + d * 0.7, k.top - 26, 32], [ix, iy - 10, 8], [ix, iy, 1]] };
  }
  return ID;
}

useTable('forest');
