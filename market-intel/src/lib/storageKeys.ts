/** localStorage key names. Shared by the client and by server jobs that read the backup (no "use client"). */

export const STORAGE_KEYS = {
  watchlist: "mi.watchlist.v1",
  notes: "mi.notes.v1",
  portfolio: "mi.portfolio.v1",
  alertRules: "mi.alerts.rules.v1",
  alertHistory: "mi.alerts.history.v1",
  summaries: "mi.summaries.v2",
  journal: "mi.journal.v1",
  sync: "mi.sync.v1",
  lastVisit: "mi.lastvisit.v1",
  pushPrefs: "mi.push.prefs.v1",
  taxYear: "mi.taxyear.v1",
  tracking: "mi.tracking.v1",
  /** Device-only: the evening-summary trial week (1.12.0). */
  eveningTrial: "mi.evening.trial.v1",
} as const;

/** Keys copied to the server backup (caches and device-only state are excluded). */
export const SYNCED_KEYS: string[] = [
  STORAGE_KEYS.watchlist,
  STORAGE_KEYS.notes,
  STORAGE_KEYS.portfolio,
  STORAGE_KEYS.alertRules,
  STORAGE_KEYS.alertHistory,
  STORAGE_KEYS.journal,
  STORAGE_KEYS.taxYear,
  STORAGE_KEYS.tracking,
];
