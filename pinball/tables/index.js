// Table registry. Add a table: create tables/<id>.js exporting a table
// definition (geometry + rules + art), import it here and flip its catalog
// entry to available. The table selector (pause menu) is built from CATALOG.
import apocalypse from './apocalypse-wasteland.js';

export const TABLES = { [apocalypse.id]: apocalypse };
export const DEFAULT_TABLE = apocalypse.id;

export const CATALOG = [
  { id: apocalypse.id, name: apocalypse.name, subtitle: apocalypse.subtitle, color: '#ff6a2a', available: true },
  { id: 'dragon-castle', name: 'Dragon & Castle', subtitle: 'Medieval Fantasy', color: '#c9a2ff', available: false },
];
