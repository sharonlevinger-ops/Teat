"use client";

import { CalendarDays } from "lucide-react";
import type { AssetIntelPayload } from "@/types/assetIntel";
import { formatDateHe } from "@/lib/format";
import { Card, SectionTitle } from "./ui";

/** Upcoming events (earnings, option expiries) + current catalysts from today's news + sentiment. */
export function CatalystsPanel({ data }: { data: AssetIntelPayload }) {
  const s = data.sentiment_and_catalysts;
  return (
    <Card>
      <SectionTitle icon={<CalendarDays className="size-4 text-accent" />}>יומן אירועים וזרזים</SectionTitle>
      {s.upcoming_events.length ? (
        <ul className="space-y-2">
          {s.upcoming_events.map((e, i) => (
            <li key={i} className="flex gap-3 rounded-xl bg-card-2 p-2.5">
              <div className="w-16 shrink-0 text-center">
                <div className="text-xs font-semibold">{e.date ? formatDateHe(e.date) : "בקרוב"}</div>
              </div>
              <div className="min-w-0">
                <p className="text-sm leading-snug">{e.title_he}</p>
                <p className="text-[11px] text-muted">מקור: {e.source}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">אין אירועים ידועים בתקופה הקרובה.</p>
      )}
      {s.catalysts.length ? (
        <div className="mt-3">
          <p className="mb-1 text-xs text-muted">מה מניע את הנכס עכשיו (מהחדשות):</p>
          <ul className="list-disc space-y-1 ps-5 text-sm leading-relaxed">
            {s.catalysts.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {s.fear_greed_index ? (
        <div className="mt-3 flex items-center justify-between rounded-xl bg-card-2 p-2.5 text-sm">
          <span>
            מדד פחד/חמדנות בקריפטו
            <span className="block text-[11px] text-muted">0 = פחד קיצוני · 100 = התלהבות יתר</span>
          </span>
          <span className="num text-lg font-bold">
            {s.fear_greed_index.value} <span className="text-xs font-normal text-muted">{s.fear_greed_index.label_he}</span>
          </span>
        </div>
      ) : null}
      {data.asset_type === "crypto" ? (
        <p className="mt-2 text-[11px] text-muted">שחרורי מטבעות נעולים (Unlocks) לא נכללים במקורות החינמיים. כדאי לבדוק אותם באתר כמו token.unlocks.app.</p>
      ) : null}
    </Card>
  );
}
