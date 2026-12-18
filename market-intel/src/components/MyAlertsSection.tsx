"use client";

import Link from "next/link";
import { BellRing, Bell, BellOff, ChevronLeft, Trash2 } from "lucide-react";
import type { AssetType } from "@/types/assetIntel";
import { getAssetMeta, getSectorMeta } from "@/lib/assets";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";
import { describeRule, removeRule, toggleRule, type ThresholdRule } from "@/lib/thresholdAlerts";
import { assetHref } from "./WatchlistRow";
import { Card, SectionTitle } from "./ui";

const EMPTY_RULES: ThresholdRule[] = [];

function typeOf(ticker: string): AssetType {
  if (getSectorMeta(ticker)) return "sector";
  return getAssetMeta(ticker)?.asset_type ?? "equity";
}

/** Every alert in one place: pause, delete, or jump to the asset (no need to open each asset to find them). */
export function MyAlertsSection() {
  const [rules] = useStoredState<ThresholdRule[]>(STORAGE_KEYS.alertRules, EMPTY_RULES);

  const groups = new Map<string, ThresholdRule[]>();
  for (const r of rules) groups.set(r.ticker, [...(groups.get(r.ticker) ?? []), r]);
  const active = rules.filter((r) => r.enabled).length;

  return (
    <Card>
      <SectionTitle icon={<BellRing className="size-4 text-accent" />} hint={rules.length ? `${active} פעילות מתוך ${rules.length}` : undefined}>
        ההתראות שלי
      </SectionTitle>
      {rules.length === 0 ? (
        <p className="text-xs leading-relaxed text-muted">
          עוד אין התראות. נכנסים לנכס ולוחצים על &quot;התראה בשבירת הרצפה&quot; או &quot;התראה על תנועה חריגה&quot;. ההתראות יופיעו כאן.
        </p>
      ) : (
        <ul className="space-y-3">
          {[...groups.entries()].map(([ticker, rs]) => (
            <li key={ticker}>
              <Link
                href={assetHref({ ticker, asset_type: typeOf(ticker) })}
                className="mb-1 flex items-center justify-between text-sm font-semibold active:opacity-70"
              >
                <span>
                  {rs[0].asset_name} <span className="num text-xs font-normal text-muted">{ticker}</span>
                </span>
                <ChevronLeft className="size-4 text-muted" />
              </Link>
              <ul className="space-y-1.5">
                {rs.map((r) => (
                  <li key={r.id} className="flex items-center gap-2 rounded-xl bg-card-2 px-3 py-2 text-sm">
                    <span className={`flex-1 ${r.enabled ? "" : "text-muted line-through"}`}>{describeRule(r)}</span>
                    <button onClick={() => toggleRule(r.id)} aria-label={r.enabled ? `השהיית ${describeRule(r)}` : `הפעלת ${describeRule(r)}`} className="p-1.5 text-muted">
                      {r.enabled ? <Bell className="size-4" /> : <BellOff className="size-4" />}
                    </button>
                    <button onClick={() => removeRule(r.id)} aria-label={`מחיקת ${describeRule(r)}`} className="p-1.5 text-rose-300">
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
