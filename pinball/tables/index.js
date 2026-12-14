// Table registry. Add a table: create tables/<id>.js exporting a table
// definition (geometry + rules + art), import it here and flip its catalog
// entry to available. The table selector (pause menu) is built from CATALOG.
// Tables made in the editor (ids starting with "custom-") are looked up on the device.
import timeGarden from './time-garden.js';
import apocalypse from './apocalypse-wasteland.js';
import { makeCustomTable, customStore, CUSTOM_PREFIX } from '../engine/custom.js';

export const TABLES = { [timeGarden.id]: timeGarden, [apocalypse.id]: apocalypse };
export const DEFAULT_TABLE = timeGarden.id;

export const CATALOG = [
  { id: timeGarden.id, name: timeGarden.name, subtitle: timeGarden.subtitle, color: '#7ff2e0', available: true },
  { id: apocalypse.id, name: apocalypse.name, subtitle: apocalypse.subtitle, color: '#ff6a2a', available: true },
  { id: 'dragon-castle', name: 'Dragon & Castle', subtitle: 'Medieval Fantasy', color: '#c9a2ff', available: false },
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
