// Shared game data: achievement and shot names (themed by the active table), practice shots.
import * as L from './layout.js';

export const BALL_SAVE_SECONDS = 10; // default; Settings can change it (0 / 10 / 15 / 20)
export const fmt = (n) => Math.round(n).toLocaleString('en-US');

// names follow the active table's theme (getters, so Object.entries works after a table switch)
const T = () => L.TEXT;
export const ACHIEVEMENTS = {
  get wizard() { return T().mb1; },
  get princess() { return T().savedAch; },
  get treasure() { return T().treasure; },
  mage: 'אמן M-A-G-E',
  combo5: 'קומבו x5',
  skill: 'מכת פתיחה',
  million: 'מיליון נקודות',
  get mystery() { return 'סוד ' + T().mystery.replace(/^חור /, ''); },
  get final() { return T().final; },
  daily: 'אתגר יומי',
  missions: 'כל המשימות',
};
export const SHOT_NAMES = {
  get towerRamp() { return T().towerRamp; }, get crystal() { return T().crystal; }, get orbit() { return T().orbit; },
  get tower() { return T().towerHole; }, get castle() { return T().gate; }, get mine() { return T().mine; }, get mystery() { return T().mystery; },
};
export const PRACTICE = Object.fromEntries(['crystal', 'towerRamp', 'orbit'].map((k) => [k, null]));
for (const k of Object.keys(PRACTICE)) Object.defineProperty(PRACTICE, k, { enumerable: true, get: () => ({ name: T()[k], ...L.PRACTICE[k] }) });
