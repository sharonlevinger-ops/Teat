"use client";

import { ExternalLink, Newspaper } from "lucide-react";
import type { AssetIntelPayload } from "@/types/assetIntel";
import { relativeTimeHe } from "@/lib/format";
import { Card, OriginNote, SectionTitle } from "./ui";

export function NewsPanel({ data }: { data: AssetIntelPayload }) {
  const n = data.daily_news;
  return (
    <Card>
      <SectionTitle icon={<Newspaper className="size-4 text-accent" />} hint={`עודכן ${relativeTimeHe(n.generated_at)}`}>
        מה קרה היום?
      </SectionTitle>
      <ul className="list-disc space-y-1.5 ps-5 text-sm leading-relaxed">
        {n.summary_he.map((b, i) => (
          <li key={i}>{b}</li>
        ))}
      </ul>
      <div className="mt-2">
        {n.summary_origin === "llm" ? (
          <OriginNote label="סוכם בעברית בעזרת AI. הכותרות המקוריות מופיעות למטה" />
        ) : n.summary_origin === "rule_based" ? (
          <OriginNote label="כותרות נבחרות (בלי AI). מגדירים מפתח AI בשרת כדי לקבל סיכום בעברית" />
        ) : null}
      </div>
      {n.headlines.length ? (
        <ul className="mt-3 divide-y divide-line">
          {n.headlines.map((h, i) => (
            <li key={i}>
              <a href={h.link} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2 py-2.5" dir="ltr">
                <ExternalLink className="mt-0.5 size-3.5 shrink-0 text-muted" />
                <span className="flex-1 text-left text-sm leading-snug">{h.title}</span>
              </a>
              <div className="pb-2 text-[11px] text-muted">
                {h.source} · {relativeTimeHe(h.published_at)}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}
