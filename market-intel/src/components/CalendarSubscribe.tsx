"use client";

import { useState } from "react";
import { CalendarPlus } from "lucide-react";
import { backupNow, ensureToken, getSyncState, setBackupEnabled } from "@/lib/sync";

type Status = { kind: "idle" | "busy" | "ready" | "error"; message?: string; url?: string };

/**
 * Adds the earnings dates to the iPhone Calendar as a subscribed calendar that updates by itself.
 * The link is read-only and separate from the sync code; "החלפת קישור" revokes the old one.
 */
export function CalendarSubscribe() {
  const [st, setSt] = useState<Status>({ kind: "idle" });

  const open = async (renew = false) => {
    setSt({ kind: "busy" });
    try {
      // The calendar lists the stocks in the backup, so the latest list must be there.
      // Save first, then turn on automatic backup (which would otherwise race this save).
      const b = await backupNow();
      if (!b.ok) return setSt({ kind: "error", message: b.message_he });
      if (!getSyncState().enabled) setBackupEnabled(true);
      const headers = { "x-sync-token": ensureToken() };
      if (renew) await fetch("/api/calendar", { method: "DELETE", headers });
      let res = await fetch("/api/calendar", { method: "POST", headers });
      if (res.status === 409) {
        // A backup was still being written (another save was in progress): wait for it once.
        await new Promise((r) => setTimeout(r, 2000));
        await backupNow();
        res = await fetch("/api/calendar", { method: "POST", headers });
      }
      if (!res.ok) throw new Error(String(res.status));
      const { id } = (await res.json()) as { id: string };
      const url = `webcal://${window.location.host}/api/calendar/${id}.ics`;
      setSt({ kind: "ready", url });
      // Opens the iPhone Calendar "subscribe" prompt. Kept out of the error path: some browsers refuse webcal: links.
      setTimeout(() => {
        try {
          window.location.href = url;
        } catch {
          /* the copy link below still works */
        }
      }, 0);
    } catch {
      setSt({ kind: "error", message: "לא הצלחתי ליצור את הקישור ליומן. נסו שוב בעוד רגע." });
    }
  };

  const copy = async () => {
    if (!st.url) return;
    try {
      await navigator.clipboard.writeText(st.url.replace(/^webcal:/, "https:"));
      setSt({ ...st, message: "הקישור הועתק." });
    } catch {
      /* clipboard blocked: the link is shown on screen */
    }
  };

  return (
    <div className="mb-3 rounded-2xl border border-line bg-card p-3">
      <button
        onClick={() => void open()}
        disabled={st.kind === "busy"}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent-strong text-sm font-medium text-white disabled:opacity-60"
      >
        <CalendarPlus className="size-4" /> {st.kind === "busy" ? "מכין…" : "הוספת הדוחות ליומן של האייפון"}
      </button>
      <p className="mt-2 text-xs text-muted">
        היומן מתעדכן לבד: מניה שתוסיפו לרשימה תופיע בו תוך כמה שעות. הקישור מראה רק תאריכי דוחות, בלי שום מידע אחר.
      </p>
      {st.kind === "ready" ? (
        <p className="mt-2 text-xs text-muted" role="status">
          אם היומן לא נפתח, מעתיקים את הקישור ומוסיפים אותו ביומן: חשבונות › הוספת חשבון › אחר › הוספת לוח שנה מנוי.{" "}
          <button onClick={() => void copy()} className="text-accent underline">
            העתקת הקישור
          </button>{" "}
          ·{" "}
          <button onClick={() => void open(true)} className="text-accent underline">
            החלפת קישור (הישן יפסיק לעבוד)
          </button>
          {st.message ? ` ${st.message}` : ""}
        </p>
      ) : null}
      {st.kind === "error" ? (
        <p className="mt-2 text-xs text-rose-300" role="status">
          {st.message}
        </p>
      ) : null}
    </div>
  );
}
