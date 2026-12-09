"use client";

import type { AssetType } from "@/types/assetIntel";
import { STORAGE_KEYS, useStoredState } from "./storage";

/**
 * Decision journal (local-first, key mi.journal.v1): why I bought / sold / am watching,
 * at what price, and when to revisit. Closing the loop: on the revisit date the entry shows up
 * in "since your last visit", the weekly review and (if enabled) a push reminder.
 */

export type JournalAction = "buy" | "sell" | "watch" | "idea";

export interface JournalEntry {
  id: string;
  ticker: string;
  asset_type: AssetType;
  name: string;
  action: JournalAction;
  price_at: number | null;
  thesis: string;
  created_at: number;
  revisit_at: number | null;
  revisited_at: number | null;
  outcome_note: string | null;
  /** Exit conditions (1.5.0): the thesis breaks below exit_below; exit_above is the target to re-evaluate at. */
  exit_below?: number | null;
  exit_above?: number | null;
  /** Set when the user handled a met exit condition; the conditions stop being checked. */
  exit_closed_at?: number | null;
}

export const JOURNAL_ACTION_HE: Record<JournalAction, string> = {
  buy: "קניתי",
  sell: "מכרתי",
  watch: "עוקב",
  idea: "רעיון",
};

export const REVISIT_OPTIONS: Array<{ days: number | null; label: string }> = [
  { days: 7, label: "בעוד שבוע" },
  { days: 30, label: "בעוד חודש" },
  { days: 90, label: "בעוד 3 חודשים" },
  { days: null, label: "בלי תזכורת" },
];

const EMPTY: JournalEntry[] = [];

export function useJournal() {
  return useStoredState<JournalEntry[]>(STORAGE_KEYS.journal, EMPTY);
}

export const newJournalId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Entries whose revisit date has arrived and that were not yet revisited. */
export function dueEntries(entries: JournalEntry[], now = Date.now()): JournalEntry[] {
  return entries.filter((e) => e.revisit_at !== null && e.revisit_at <= now && e.revisited_at === null);
}

/**
 * Price move since the entry, and whether it went the way the decision implied:
 * buy/watch/idea → up is "with you"; sell → down is "with you".
 */
export function entryOutcome(e: JournalEntry, price: number | null): { change_pct: number | null; with_you: boolean | null } {
  if (e.price_at === null || price === null || e.price_at <= 0) return { change_pct: null, with_you: null };
  const change = ((price - e.price_at) / e.price_at) * 100;
  return { change_pct: change, with_you: e.action === "sell" ? change < 0 : change > 0 };
}
