"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { TrendingDown, TrendingUp, Minus, X } from "lucide-react";
import type { Trend } from "@/types/assetIntel";
import { deltaClass, formatPct, formatPrice } from "@/lib/format";

/** Shared small UI primitives. */

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-card p-4 ${className}`}>{children}</section>;
}

export function SectionTitle({ icon, children, hint }: { icon?: ReactNode; children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        {icon}
        {children}
      </h2>
      {hint ? <span className="text-xs text-muted">{hint}</span> : null}
    </div>
  );
}

/** inverse: a rise is bad news (fear), so the colors swap. */
export function Delta({ value, inverse = false, className = "" }: { value: number | null | undefined; inverse?: boolean; className?: string }) {
  return <span className={`num font-medium ${deltaClass(inverse && typeof value === "number" ? -value : value)} ${className}`}>{formatPct(value)}</span>;
}

/** Price that flashes green/red briefly on every tick. */
export function TickPrice({ value, className = "" }: { value: number | null | undefined; className?: string }) {
  const prev = useRef<number | null | undefined>(value);
  const [flash, setFlash] = useState<"" | "tick-up" | "tick-down">("");
  const [k, setK] = useState(0);
  useEffect(() => {
    if (value !== null && value !== undefined && prev.current !== null && prev.current !== undefined && value !== prev.current) {
      setFlash(value > prev.current ? "tick-up" : "tick-down");
      setK((x) => x + 1);
    }
    prev.current = value;
  }, [value]);
  return (
    <span key={k} className={`num px-1 ${flash} ${className}`}>
      {formatPrice(value)}
    </span>
  );
}

export function TrendBadge({ trend }: { trend: Trend }) {
  const map = {
    BULLISH: { icon: <TrendingUp className="size-3.5" />, label: "מגמה עולה", cls: "bg-emerald-500/15 text-emerald-300" },
    BEARISH: { icon: <TrendingDown className="size-3.5" />, label: "מגמה יורדת", cls: "bg-rose-500/15 text-rose-300" },
    NEUTRAL: { icon: <Minus className="size-3.5" />, label: "דשדוש", cls: "bg-slate-500/20 text-slate-300" },
  }[trend];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${map.cls}`}>
      {map.icon}
      {map.label}
    </span>
  );
}

export function ScoreBadge({ score, size = "sm" }: { score: number; size?: "sm" | "lg" }) {
  const cls = score >= 65 ? "border-emerald-400/40 text-emerald-300" : score <= 35 ? "border-rose-400/40 text-rose-300" : "border-amber-300/40 text-amber-200";
  const dim = size === "lg" ? "size-14 text-lg" : "size-9 text-xs";
  return (
    <span title="ציון מומנטום 1–100" className={`num inline-flex shrink-0 items-center justify-center rounded-full border-2 font-bold ${cls} ${dim}`}>
      {score}
    </span>
  );
}

export function Sparkline({ values, width = 72, height = 26 }: { values: number[]; width?: number; height?: number }) {
  if (values.length < 2) return <span style={{ width, height }} className="inline-block" />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * width},${height - ((v - min) / span) * (height - 2) - 1}`).join(" ");
  const up = values[values.length - 1] >= values[0];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className="shrink-0">
      <polyline points={pts} fill="none" stroke={up ? "#34d399" : "#fb7185"} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center" onClick={onClose} role="dialog" aria-modal aria-label={title}>
      <div
        className="sheet-in max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-line bg-ink p-4 pb-[calc(env(safe-area-inset-bottom)+16px)] sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="סגירה" className="rounded-full bg-card-2 p-2 text-muted">
            <X className="size-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: Array<{ value: T; label: ReactNode }>;
  value: T;
  onChange: (v: T) => void;
  ariaLabel: string;
}) {
  return (
    <div role="tablist" aria-label={ariaLabel} className="inline-flex rounded-xl bg-card-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={`min-w-10 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm transition ${o.value === value ? "bg-accent-strong text-white" : "text-muted"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function OriginNote({ label }: { label: string }) {
  return <span className="rounded-full bg-card-2 px-2 py-0.5 text-xs text-muted">{label}</span>;
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-card-2 ${className}`} />;
}
