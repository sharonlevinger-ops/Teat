"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Local-first persistence (localStorage) with an in-memory mirror and change notifications,
 * so every component reading a key updates instantly without waiting on the network.
 */

export const STORAGE_KEYS = {
  watchlist: "mi.watchlist.v1",
  notes: "mi.notes.v1",
  portfolio: "mi.portfolio.v1",
  alertRules: "mi.alerts.rules.v1",
  alertHistory: "mi.alerts.history.v1",
  summaries: "mi.summaries.v1",
} as const;

type Listener = () => void;
const listeners = new Map<string, Set<Listener>>();
const memory = new Map<string, unknown>();

function emit(key: string): void {
  listeners.get(key)?.forEach((l) => l());
}

export function readStore<T>(key: string, fallback: T): T {
  if (memory.has(key)) return memory.get(key) as T;
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    const value = raw === null ? fallback : (JSON.parse(raw) as T);
    memory.set(key, value);
    return value;
  } catch {
    memory.set(key, fallback);
    return fallback;
  }
}

export function writeStore<T>(key: string, value: T): void {
  memory.set(key, value);
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota or private mode: keep the in-memory copy */
  }
  emit(key);
}

export function subscribeStore(key: string, listener: Listener): () => void {
  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(listener);
  return () => set!.delete(listener);
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key && memory.has(e.key)) {
      memory.delete(e.key);
      emit(e.key);
    }
  });
}

/** React hook: [value, setValue] bound to a localStorage key. SSR renders `fallback`. */
export function useStoredState<T>(key: string, fallback: T): [T, (next: T | ((prev: T) => T)) => void] {
  const value = useSyncExternalStore(
    (l) => subscribeStore(key, l),
    () => readStore<T>(key, fallback),
    () => fallback,
  );
  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      const prev = readStore<T>(key, fallback);
      const resolved = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
      writeStore(key, resolved);
    },
    // fallback is intentionally excluded: callers pass stable literals/constants.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return [value, set];
}
