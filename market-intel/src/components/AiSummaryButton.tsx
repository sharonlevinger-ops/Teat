"use client";

import { Sparkles } from "lucide-react";

/** Fetches an on-demand AI endpoint; throws the server's Hebrew message on failure. */
export async function fetchAiJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message_he?: string };
    throw new Error(body.message_he ?? "לא הצלחנו להכין סיכום AI כרגע.");
  }
  return (await res.json()) as T;
}

/** "סכם עם AI" button: Claude is called only when the user taps it. */
export function AiSummaryButton({
  onClick,
  loading,
  error,
  label = "סכם עם AI",
}: {
  onClick: () => void;
  loading: boolean;
  error: string | null;
  label?: string;
}) {
  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={onClick}
        disabled={loading}
        className="flex items-center gap-1.5 rounded-full bg-accent/15 px-3 py-1.5 text-xs font-medium text-accent disabled:opacity-60"
      >
        <Sparkles className={`size-3.5 ${loading ? "animate-pulse" : ""}`} />
        {loading ? "מסכם…" : label}
      </button>
      {error ? <p className="text-[11px] text-rose-300">{error}</p> : null}
    </div>
  );
}
