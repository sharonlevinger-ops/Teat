// Table registry. Add a table: create tables/<id>.js exporting a table
// definition (geometry + rules + art) and register it here.
import apocalypse from './apocalypse-wasteland.js';

export const TABLES = { [apocalypse.id]: apocalypse };
export const DEFAULT_TABLE = apocalypse.id;
