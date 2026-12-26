// Table registry. This build carries one table: Neon Skyline.
// Tables made in the editor (ids starting with "custom-") are looked up on the device.
import neonSkyline from './neon-skyline.js';
import { makeCustomTable, customStore, CUSTOM_PREFIX } from '../engine/custom.js';

export const TABLES = { [neonSkyline.id]: neonSkyline };
export const DEFAULT_TABLE = neonSkyline.id;

export const CATALOG = [
  { id: neonSkyline.id, name: neonSkyline.name, subtitle: neonSkyline.subtitle, color: '#ff6ae0', available: true },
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
