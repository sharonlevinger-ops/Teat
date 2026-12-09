"use client";

import { MonitorPlay } from "lucide-react";
import type { AssetIntelPayload } from "@/types/assetIntel";
import { relativeTimeHe } from "@/lib/format";
import { headlineTopicsHe } from "@/lib/headlineHe";
import type { useAiSummary } from "@/hooks/useAiSummary";
import { AiSummaryButton } from "./AiSummaryButton";
import { Card, OriginNote, SectionTitle } from "./ui";

export function YoutubePanel({ data, ai }: { data: AssetIntelPayload; ai: ReturnType<typeof useAiSummary> }) {
  const briefs = data.youtube_briefs;
  const takeaways = ai.summary?.youtube_takeaways ?? {};
  const hasAi = Object.keys(takeaways).length > 0;
  return (
    <Card>
      <SectionTitle icon={<MonitorPlay className="size-4 text-rose-400" />}>מה אומרים המומחים ביוטיוב</SectionTitle>
      {briefs.length === 0 ? (
        <p className="text-sm text-muted">אין כרגע סרטונים חדשים מהערוצים הנבחרים.</p>
      ) : (
        <ul className="space-y-3">
          {briefs.map((b) => (
            <li key={b.video_id}>
              <a href={b.url} target="_blank" rel="noopener noreferrer" className="flex gap-3">
                {b.thumbnail ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={b.thumbnail} alt="" loading="lazy" className="h-16 w-28 shrink-0 rounded-lg object-cover" />
                ) : (
                  <div className="flex h-16 w-28 shrink-0 items-center justify-center rounded-lg bg-card-2">
                    <MonitorPlay className="size-5 text-muted" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs text-muted">
                    {b.channel} · {relativeTimeHe(b.published_at)}
                  </p>
                  <p className="line-clamp-2 text-left text-sm leading-snug" dir="ltr">
                    {b.title}
                  </p>
                  {headlineTopicsHe(b.title).length ? (
                <span className="mt-1 flex flex-wrap gap-1">
                  {headlineTopicsHe(b.title).map((t) => (
                    <span key={t} className="rounded-full bg-accent/15 px-2 py-0.5 text-xs text-sky-200">
                      {t}
                    </span>
                  ))}
                </span>
              ) : null}
                </div>
              </a>
              <p className="mt-1 rounded-lg bg-card-2 p-2 text-xs leading-relaxed">{takeaways[b.video_id] ?? b.takeaway_he}</p>
            </li>
          ))}
        </ul>
      )}
      {briefs.length > 0 ? (
        <div className="mt-3">
          {hasAi ? (
            <OriginNote label="תמצית כל סרטון נכתבה בעזרת AI, לפי הכותרת והתיאור" />
          ) : (
            <AiSummaryButton onClick={() => void ai.run()} loading={ai.loading} error={ai.error} label="סכם סרטונים עם AI" />
          )}
        </div>
      ) : null}
      <p className="mt-2 text-xs text-muted">ערוצים: Coin Bureau, Benjamin Cowen, Altcoin Daily, DataDash, Nanalyze, Chip Stock Investor</p>
    </Card>
  );
}
