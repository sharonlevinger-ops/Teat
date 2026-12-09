"use client";

import { ExternalLink, Newspaper } from "lucide-react";
import type { AssetIntelPayload } from "@/types/assetIntel";
import { relativeTimeHe } from "@/lib/format";
import type { useAiSummary } from "@/hooks/useAiSummary";
import { AiSummaryButton } from "./AiSummaryButton";
import { Card, OriginNote, SectionTitle } from "./ui";

export function NewsPanel({ data, ai }: { data: AssetIntelPayload; ai: ReturnType<typeof useAiSummary> }) {
  const n = data.daily_news;
  const aiNews = ai.summary?.news_origin === "llm" ? ai.summary : null;
  const bullets = aiNews ? aiNews.news_summary_he : n.summary_he;
  const origin = aiNews ? "llm" : n.summary_origin;
  return (
    <Card>
      <SectionTitle icon={<Newspaper className="size-4 text-accent" />} hint={`עודכן ${relativeTimeHe(n.generated_at)}`}>
        מה קרה היום?
      </SectionTitle>
      <ul className="list-disc space-y-1.5 ps-5 text-sm leading-relaxed">
        {bullets.map((b, i) => (
          <li key={i}>{b}</li>
        ))}
      </ul>
      <div className="mt-2 space-y-2">
        {origin === "llm" ? (
          <OriginNote label="סוכם בעברית בעזרת AI. הכותרות המקוריות מופיעות למטה" />
        ) : origin === "rule_based" ? (
          <>
            <OriginNote label="כותרות נבחרות (בלי AI)" />
            <AiSummaryButton onClick={() => void ai.run()} loading={ai.loading} error={ai.error} label="סכם חדשות ויוטיוב עם AI" />
          </>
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
