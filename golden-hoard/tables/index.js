// Table registry. This build carries one table: Golden Hoard.
// Tables made in the editor (ids starting with "custom-") are looked up on the device.
import goldenHoard from './golden-hoard.js';
import { makeCustomTable, customStore, CUSTOM_PREFIX } from '../engine/custom.js';

export const TABLES = { [goldenHoard.id]: goldenHoard };
export const DEFAULT_TABLE = goldenHoard.id;

export const CATALOG = [
  { id: goldenHoard.id, name: goldenHoard.name, subtitle: goldenHoard.subtitle, color: '#ffb43c', available: true },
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
