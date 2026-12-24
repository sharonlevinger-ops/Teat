// Table registry. This build carries one table: Treasure Island.
// Tables made in the editor (ids starting with "custom-") are looked up on the device.
import treasureIsland from './treasure-island.js';
import { makeCustomTable, customStore, CUSTOM_PREFIX } from '../engine/custom.js';

export const TABLES = { [treasureIsland.id]: treasureIsland };
export const DEFAULT_TABLE = treasureIsland.id;

export const CATALOG = [
  { id: treasureIsland.id, name: treasureIsland.name, subtitle: treasureIsland.subtitle, color: '#ffb43c', available: true },
];

// built-in table, or a saved editor table; null when the id is unknown on this device
export function resolveTable(id) {
  if (!id) return null;
  if (TABLES[id]) return TABLES[id];
  if (id.startsWith(CUSTOM_PREFIX)) {
    const def = customStore.get(id);
    if (def) { try { return makeCustomTable(def); } catch (e) { console.warn('custom table failed', e); } }
  }
  return null;
}
export const myTables = () => customStore.list();
