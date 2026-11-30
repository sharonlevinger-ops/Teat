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
  castleGate, holes, spinner, rollovers, kickbacks, pool, ramps, PLUNGER, DRAIN_Y, inOutlane, LAMPS, gates,
  SLING_L, SLING_R, MUSH_SPRITES, TARGET_SPRITE, TOWER_POLY, CASTLE_POLY, MINE_POLY, STRUCTURE_MOVES,
  ID, ART, TEXT, PRACTICE, FX, standups, trapZone, current;

export function useTable(id) {
  const t = (TABLES.find((x) => x.id === id) || TABLES[0]).build();
  ({ IMG, BALL_R, CX, FIELD, walls, CENTER_POST, posts, slings, bumpers, flippers, dropTargets, shieldTargets,
    castleGate, holes, spinner, rollovers, kickbacks, pool, ramps, PLUNGER, DRAIN_Y, inOutlane, LAMPS, gates,
    SLING_L, SLING_R, MUSH_SPRITES, TARGET_SPRITE, TOWER_POLY, CASTLE_POLY, MINE_POLY, STRUCTURE_MOVES,
    ID, ART, TEXT, PRACTICE, FX, standups, trapZone, current } = t);
  standups ??= []; trapZone ??= null; current ??= null;
  TOWER_POLY ??= []; CASTLE_POLY ??= []; MINE_POLY ??= []; MUSH_SPRITES ??= []; gates ??= [];
  return ID;
}

useTable('forest');
