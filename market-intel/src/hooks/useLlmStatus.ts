"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * Whether "סכם עם AI" can work right now (key configured and no account block such as no credit).
 * One shared /api/health read per 5 minutes for the whole app; unknown until it answers.
 */
type Status = { usable: boolean; reason_he: string | null } | null;

let status: Status = null;
let fetchedAt = 0;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();
const TTL = 5 * 60_000;

function emit() {
  for (const l of listeners) l();
}

export function setLlmStatus(next: Status) {
  status = next;
  fetchedAt = Date.now();
  emit();
}

async function refresh(): Promise<void> {
  if (inflight || (status && Date.now() - fetchedAt < TTL)) return;
  inflight = fetch("/api/health", { cache: "no-store" })
    .then((r) => r.json())
    .then((d: { llm_summaries?: boolean; llm_unavailable_reason_he?: string | null }) =>
      setLlmStatus({ usable: !!d.llm_summaries, reason_he: d.llm_unavailable_reason_he ?? null }),
    )
    .catch(() => undefined)
    .finally(() => {
      inflight = null;
    });
  await inflight;
}

export function useLlmStatus(): Status {
  const snap = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => status,
    () => null,
  );
  useEffect(() => {
    void refresh();
  }, []);
  return snap;
}
