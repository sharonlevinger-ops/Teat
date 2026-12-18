"use client";

import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useStoredState } from "@/lib/storage";

/** Device-only (not part of the backup): which home sections are folded. */
const COLLAPSED_KEY = "mi.home.collapsed.v1";
const NONE: string[] = [];

/** Home-page section with a tappable header that folds it; the folded state is remembered on this device. */
export function CollapsibleSection({
  id,
  title,
  count,
  aside,
  forceOpen = false,
  children,
}: {
  id: string;
  title: string;
  count: number;
  aside?: ReactNode;
  /** Show the content even when folded (e.g. while searching the list). */
  forceOpen?: boolean;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useStoredState<string[]>(COLLAPSED_KEY, NONE);
  const folded = !forceOpen && collapsed.includes(id);
  const toggle = () => setCollapsed((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <section className="mt-5">
      <h2 className="mb-2 flex items-center justify-between gap-2 text-sm font-semibold text-muted">
        <button onClick={toggle} aria-expanded={!folded} className="flex min-h-11 items-center gap-1.5">
          <ChevronDown className={`size-4 transition ${folded ? "rotate-90" : ""}`} />
          <span>{title}</span>
          <span className="rounded-full bg-card-2 px-2 text-xs font-normal">{count}</span>
        </button>
        {aside ? <span className="text-xs font-normal">{aside}</span> : null}
      </h2>
      {folded ? null : children}
    </section>
  );
}
