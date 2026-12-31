"use client";

import Link from "next/link";
import { Handshake } from "lucide-react";
import type { DealInfo } from "@/types/assetIntel";
import { formatDateHe, formatPct, formatPrice } from "@/lib/format";
import { Card } from "./ui";

/** An open merger: what each side should know, with the offer value at today's prices. */
export function DealCard({ deal, name }: { deal: DealInfo; name: string }) {
  const target = deal.role === "target";
  return (
    <Card className="!border-amber-500/30">
      <h2 className="mb-1.5 flex items-center gap-2 font-semibold">
        <Handshake className="size-4 text-amber-300" /> {target ? `${name} בתהליך רכישה` : `${name} קונה את ${deal.other_he}`}
      </h2>
      <ul className="list-disc space-y-1 ps-5 text-sm leading-relaxed">
        <li>
          {target ? `${deal.other_he} משלמת ${deal.ratio} מניות שלה על כל מניה של ${name}.` : `התשלום הוא במניות: ${deal.ratio} מניות ${name} על כל מניה של ${deal.other_he}.`}
        </li>
        {target && deal.offer_value !== null ? (
          <li>
            ההצעה שווה היום <bdi className="num">{formatPrice(deal.offer_value)}</bdi> למניה
            {deal.gap_pct !== null ? (
              <>
                {" "}
                (<bdi className="num">{formatPct(deal.gap_pct, 1)}</bdi> מול המחיר). הסכום זז יחד עם {deal.other_he}.
              </>
            ) : null}
          </li>
        ) : null}
        {target ? null : (
          <li>
            אחרי הסגירה כ-{deal.target_holders_pct}% מהחברה המאוחדת יהיו של בעלי המניות של {deal.other_he}, אז החלק של כל בעל מניות יקטן.
          </li>
        )}
        <li>הסגירה צפויה {deal.closes_he}, ודורשת אישורים. היא יכולה להתעכב או להתבטל.</li>
      </ul>
      <p className="mt-2 text-xs text-muted">
        הוכרז ב-{formatDateHe(deal.announced)}.{" "}
        <a href={deal.url} target="_blank" rel="noopener noreferrer" className="text-accent">
          ההודעה הרשמית
        </a>{" "}
        ·{" "}
        <Link href={`/asset/${deal.other}?type=equity`} className="text-accent">
          לדף של {deal.other_he}
        </Link>
      </p>
    </Card>
  );
}
