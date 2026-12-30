"use client";

import { Scale } from "lucide-react";
import type { AssetIntelPayload } from "@/types/assetIntel";
import type { CompanyPayload } from "@/types/company";
import { buildDebate } from "@/lib/company/debate";
import { Card, SectionTitle } from "./ui";

/** "שור מול דוב": both sides, right before the decision journal. */
export function DebateCard({ data, company }: { data: AssetIntelPayload; company: CompanyPayload | null }) {
  const d = buildDebate(data, company);
  return (
    <Card>
      <SectionTitle icon={<Scale className="size-4 text-accent" />} hint="לפני שמחליטים">
        שור מול דוב
      </SectionTitle>
      <ul className="space-y-3">
        {d.rounds.map((r) => (
          <li key={r.topic}>
            <p className="mb-1 text-sm font-medium">{r.topic}</p>
            <div className="grid grid-cols-2 gap-2 text-sm leading-snug">
              <div className={`rounded-xl border p-2.5 ${r.lean === 1 ? "border-emerald-500/50 bg-emerald-500/10" : "border-line"}`}>
                <p className="mb-0.5 text-xs font-medium text-emerald-300">שור{r.lean === 1 ? " · חזק יותר" : ""}</p>
                {r.bull}
              </div>
              <div className={`rounded-xl border p-2.5 ${r.lean === -1 ? "border-rose-500/50 bg-rose-500/10" : "border-line"}`}>
                <p className="mb-0.5 text-xs font-medium text-rose-300">דוב{r.lean === -1 ? " · חזק יותר" : ""}</p>
                {r.bear}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-3 rounded-xl bg-card-2 p-3 text-sm leading-relaxed">
        <p className="mb-0.5 font-medium">השופט</p>
        <p>{d.judge}</p>
        {d.change_mind.length ? <p className="mt-1 text-muted">מה יכול לשנות את התמונה: {d.change_mind.join(", ")}.</p> : null}
      </div>
    </Card>
  );
}
