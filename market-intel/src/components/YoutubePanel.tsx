"use client";

import { MonitorPlay } from "lucide-react";
import type { AssetIntelPayload } from "@/types/assetIntel";
import { relativeTimeHe } from "@/lib/format";
import { Card, SectionTitle } from "./ui";

export function YoutubePanel({ data }: { data: AssetIntelPayload }) {
  const briefs = data.youtube_briefs;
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
                </div>
              </a>
              <p className="mt-1 rounded-lg bg-card-2 p-2 text-xs leading-relaxed">{b.takeaway_he}</p>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[11px] text-muted">ערוצים: Coin Bureau, Benjamin Cowen, Altcoin Daily, DataDash, Nanalyze, Chip Stock Investor</p>
    </Card>
  );
}
