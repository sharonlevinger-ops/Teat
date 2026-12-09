"use client";

import { useEffect, useState } from "react";
import { BellRing, X } from "lucide-react";
import { ALERT_EVENT_NAME, type AlertEvent } from "@/lib/thresholdAlerts";

/** In-app toast for local threshold alerts (shown even without notification permission). */
export function AlertToaster() {
  const [toasts, setToasts] = useState<AlertEvent[]>([]);

  useEffect(() => {
    const onAlert = (e: Event) => {
      const detail = (e as CustomEvent<AlertEvent>).detail;
      setToasts((t) => [detail, ...t].slice(0, 3));
      if ("vibrate" in navigator) navigator.vibrate?.(80);
      window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== detail.id)), 9000);
    };
    window.addEventListener(ALERT_EVENT_NAME, onAlert);
    return () => window.removeEventListener(ALERT_EVENT_NAME, onAlert);
  }, []);

  if (toasts.length === 0) return null;
  return (
    <div className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)+8px)] z-[60] mx-auto flex max-w-xl flex-col gap-2 px-3">
      {toasts.map((t) => (
        <div key={t.id} role="alert" className="sheet-in flex items-start gap-3 rounded-2xl border border-amber-400/30 bg-[#1d1a10] p-3 shadow-xl">
          <BellRing className="mt-0.5 size-5 shrink-0 text-amber-300" />
          <p className="flex-1 text-sm leading-relaxed">{t.message_he}</p>
          <button aria-label="סגירה" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} className="p-1 text-muted">
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
