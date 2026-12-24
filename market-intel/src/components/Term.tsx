"use client";

import { useState, type ReactNode } from "react";
import { GLOSSARY, type GlossaryId } from "@/lib/glossary";
import { Sheet } from "./ui";

/** A term with a dotted underline: tapping it opens a plain-Hebrew explanation ("מה זה?"). */
export function Term({ id, children }: { id: GlossaryId; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const g = GLOSSARY[id];
  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        className="inline cursor-help text-start underline decoration-dotted decoration-muted underline-offset-4"
        aria-label={`מה זה: ${g.term}`}
      >
        {children ?? g.term}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={g.term}>
        <GlossaryText id={id} />
      </Sheet>
    </>
  );
}

export function GlossaryText({ id }: { id: GlossaryId }) {
  const g = GLOSSARY[id];
  return (
    <div className="space-y-2 text-sm leading-relaxed">
      <p>{g.text}</p>
      {"example" in g && g.example ? <p className="rounded-lg bg-card-2 p-2.5 text-xs text-muted">דוגמה: {g.example}</p> : null}
    </div>
  );
}
