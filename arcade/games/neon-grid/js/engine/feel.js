// Feel and accessibility settings of the shell: every value here can be tuned or switched off.

// Developer switch. Keep false in every release. true: hitboxes, ball speeds, FPS and state on the table (js/engine/debug.js).
export const DEBUG = false;

export const FEEL = {
  // hit-stop: the table freezes for a moment (seconds) when something big happens. 0 = off
  hitStop: { on: true, jackpot: 0.07, super: 0.12, multiball: 0.1, kickback: 0.05 },
  // vibration per game event: 'light' | 'medium' | 'heavy' | 'alarm'
  haptic: {
    bumper: 'light', sling: 'light', dropTarget: 'light', standup: 'light', launch: 'medium', kickback: 'medium', nudge: 'medium',
    tiltWarning: 'alarm', tilt: 'alarm', drain: 'heavy', extraBall: 'heavy', jackpot: 'heavy', super: 'heavy', multiball: 'heavy',
  },
  // "reduced effects": no screen shake, softer flashes (share of the normal strength), slower blinking lights (share of the normal pace)
  reduced: { glow: 0.4, art: 0.6, blink: 0.3 },
};

// strength of the table art's own glows right now (set by the setting)
export const art = { level: 1 };
