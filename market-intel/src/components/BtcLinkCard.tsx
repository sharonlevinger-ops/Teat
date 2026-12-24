import type { BtcLink } from "@/lib/correlation";
import { btcLinkLabelHe } from "@/lib/correlation";
import { Card } from "./ui";
import { Term } from "./Term";

/** "Does it move with Bitcoin?" — correlation of daily moves over the last 90 days. */
export function BtcLinkCard({ link }: { link: BtcLink }) {
  const { label, explain } = btcLinkLabelHe(link.correlation);
  // Position on a -1…1 bar drawn left to right (dir="ltr"), matching the scale labels under it.
  const pos = ((link.correlation + 1) / 2) * 100;
  return (
    <Card className="!p-3">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-sm font-semibold"><Term id="correlation">קשר לביטקוין</Term></h2>
        <span className="text-xs text-muted">{link.days} הימים האחרונים</span>
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-lg font-semibold">{label}</span>
        <span className="text-xs text-muted" dir="ltr">
          {link.correlation.toFixed(2)}
        </span>
      </div>
      <div className="relative mt-2 h-1.5 rounded-full bg-white/10" dir="ltr" aria-hidden>
        <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#f5b942]" style={{ left: `${pos}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-muted" dir="ltr">
        <span>הפוך</span>
        <span>לא קשור</span>
        <span>זז יחד</span>
      </div>
      <p className="mt-2 text-xs text-muted">{explain}</p>
      <p className="mt-1 text-[11px] text-muted">
        מבוסס על {link.samples} ימי מסחר. זה מתאר את העבר בלבד, הקשר יכול להשתנות.
      </p>
    </Card>
  );
}
