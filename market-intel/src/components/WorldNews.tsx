"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Globe2, RefreshCw } from "lucide-react";
import type { AssetIntelPayload } from "@/types/assetIntel";
import { useWatchlist } from "@/hooks/useWatchlist";
import { useWorld } from "@/hooks/useWorld";
import { getAssetMeta } from "@/lib/assets";
import { relativeTimeHe } from "@/lib/format";
import { GROUP_HE, WORLD_GAUGES, WORLD_TOPICS, assetGroup, groupImpact, topicSignal, type AssetGroup, type Effect, type TopicSignal, type WorldHeadline, type WorldPayload } from "@/lib/world";
import { Card, Delta, SectionTitle, Skeleton } from "./ui";

const EFFECT = {
  "1": { label: "בדרך כלל עוזר", cls: "bg-emerald-500/15 text-emerald-300" },
  "-1": { label: "בדרך כלל לוחץ", cls: "bg-rose-500/15 text-rose-300" },
  "0": { label: "", cls: "" },
} as const;

function Gauges({ data }: { data: WorldPayload }) {
  const rows = WORLD_GAUGES.map((g) => ({ ...g, change: data.gauges.find((x) => x.id === g.id)?.change_pct ?? null })).filter((g) => g.change !== null);
  if (!rows.length) return null;
  // The last close can be older than the news: then the direction of the news is shown instead of the old number.
  const energy = data.topics.find((t) => t.id === "energy");
  const oil = energy ? topicSignal(energy, data.gauges, data.topics) : null;
  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        {rows.map((g) => {
          const news = g.id === "oil" && oil?.basis === "headlines" && oil.dir !== "mixed" ? oil.dir : null;
          return (
            <div key={g.id} className="rounded-xl bg-card-2 px-2 py-1.5 text-center">
              <div className="text-xs text-muted">{g.label}</div>
              {news ? (
                <span className={`text-sm font-medium ${news === "up" ? "text-emerald-400" : "text-rose-400"}`}>{news === "up" ? "עולה ↑" : "יורד ↓"}</span>
              ) : (
                /* More fear is bad news, so its colors are the other way round. */
                <Delta value={g.change} inverse={g.id === "fear"} className="text-sm" />
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-1.5 text-[11px] text-muted">השינוי ביום המסחר האחרון{oil?.basis === "headlines" && oil.dir !== "mixed" ? ". הנפט: לפי כותרות מהשעות האחרונות" : ""}.</p>
    </>
  );
}

function Headline({ h }: { h: WorldHeadline }) {
  return (
    <a href={h.link} target="_blank" rel="noopener noreferrer" className="block rounded-lg py-1.5">
      <span dir="auto" className="block text-sm leading-snug">
        {h.title}
      </span>
      <span className="text-xs text-muted">
        <bdi>{h.source}</bdi>
        {h.published_at ? ` · ${relativeTimeHe(h.published_at)}` : ""}
      </span>
    </a>
  );
}

function EffectChips({ s }: { s: TopicSignal }) {
  const groups = (Object.keys(GROUP_HE) as AssetGroup[]).filter((g) => s.effects[g] !== 0);
  if (!groups.length) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {([1, -1] as Effect[]).map((e) =>
        groups
          .filter((g) => s.effects[g] === e)
          .map((g) => (
            <span key={g} className={`rounded-full px-2 py-0.5 text-xs ${EFFECT[`${e}` as "1" | "-1"].cls}`}>
              {e > 0 ? "עוזר ל" : "לוחץ על "}
              {GROUP_HE[g]}
            </span>
          )),
      )}
    </div>
  );
}

/** Home page: what is happening in the world right now, in a few lines. */
export function WorldCard() {
  const { data } = useWorld();
  if (!data) return null;
  const signals = data.topics.map((t) => ({ t, s: topicSignal(t, data.gauges, data.topics) })).filter((x) => x.s && x.s.dir !== "mixed");
  const hebrew = (h: WorldHeadline) => (/[\u0590-\u05FF]/.test(h.title) ? 1 : 0);
  const latest = data.topics
    .flatMap((t) => t.headlines)
    .sort((a, b) => hebrew(b) - hebrew(a) || (b.published_at ?? "").localeCompare(a.published_at ?? ""))
    .slice(0, 2);
  if (!signals.length && !latest.length && data.gauges.every((g) => g.change_pct === null)) return null;
  return (
    <Card className="mt-3 !p-3">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          <Globe2 className="size-4 text-accent" /> מה קורה בעולם
        </h2>
        <Link href="/world" className="-my-2 flex min-h-11 items-center text-sm text-accent">
          לכל החדשות
        </Link>
      </div>
      <Gauges data={data} />
      {signals.length ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {signals.map(({ t, s }) => (
            <span key={t.id} className="rounded-full border border-line bg-card-2 px-2 py-0.5 text-xs">
              <span aria-hidden>{WORLD_TOPICS[t.id].icon}</span> {s!.label}
            </span>
          ))}
        </div>
      ) : null}
      <div className="mt-1 divide-y divide-line">
        {latest.map((h) => (
          <Headline key={h.link} h={h} />
        ))}
      </div>
    </Card>
  );
}

/** The world screen: topics, direction, why it matters and the effect on the user's own assets. */
export function WorldView() {
  const { data, failed, retry } = useWorld();
  const { list } = useWatchlist();
  const mine = useMemo(() => {
    const m = new Map<AssetGroup, string[]>();
    for (const e of list) {
      const g = assetGroup(e.asset_type, e.ticker, getAssetMeta(e.ticker)?.sector);
      m.set(g, [...(m.get(g) ?? []), e.name]);
    }
    return m;
  }, [list]);

  return (
    <main className="pt-4">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Globe2 className="size-6 text-accent" /> חדשות מהעולם
          </h1>
          <p className="mt-1 text-sm text-muted">אירועים שמזיזים את כל השוק, ומה הם עושים בדרך כלל לנכסים שלך.</p>
        </div>
        <button onClick={retry} aria-label="רענון החדשות" className="rounded-full p-2.5 text-muted">
          <RefreshCw className="size-5" />
        </button>
      </div>

      {!data ? (
        failed ? (
          <Card>
            <p className="text-sm text-rose-300">לא הצלחנו לטעון את החדשות.</p>
            <button onClick={retry} className="mt-1 min-h-11 text-sm text-accent">
              לנסות שוב
            </button>
          </Card>
        ) : (
          <div className="space-y-3">
            <Skeleton className="h-24" />
            <Skeleton className="h-48" />
            <Skeleton className="h-48" />
          </div>
        )
      ) : (
        <div className="space-y-3">
          <Card className="!p-3">
            <h2 className="mb-2 text-sm font-semibold">מחירים</h2>
            <Gauges data={data} />
            <details className="mt-2 text-xs text-muted">
              <summary className="min-h-8 cursor-pointer py-1 text-accent">מה זה אומר?</summary>
              <ul className="space-y-1 leading-relaxed">
                {WORLD_GAUGES.map((g) => (
                  <li key={g.id}>
                    <b className="font-medium">{g.label}</b> (<bdi>{g.ticker}</bdi>): {g.explain}.
                  </li>
                ))}
              </ul>
              <p className="mt-1">אלה קרנות סל שעוקבות אחרי המחיר, לא מחיר החבית או האונקיה עצמו. עלייה בפחד היא חדשות רעות, ולכן היא באדום.</p>
            </details>
          </Card>

          {mine.size ? (
            <Card className="!p-3">
              <h2 className="mb-2 text-sm font-semibold">ההשפעה על הנכסים שלך</h2>
              <ul className="space-y-2">
                {[...mine.entries()].map(([g, names]) => {
                  const { helps, hurts } = groupImpact(data, g);
                  return (
                    <li key={g} className="rounded-xl bg-card-2 p-2.5 text-sm">
                      <p className="font-medium">
                        {GROUP_HE[g]} <span className="text-xs font-normal text-muted">({names.length > 3 ? `${names.slice(0, 3).join(", ")} ועוד ${names.length - 3}` : names.join(", ")})</span>
                      </p>
                      {helps.length ? <p className="text-emerald-300">עוזר: {helps.join(", ")}</p> : null}
                      {hurts.length ? <p className="text-rose-300">לוחץ: {hurts.join(", ")}</p> : null}
                      {!helps.length && !hurts.length ? <p className="text-muted">אין כרגע השפעה בולטת.</p> : null}
                    </li>
                  );
                })}
              </ul>
            </Card>
          ) : null}

          {data.topics.map((t) => {
            const meta = WORLD_TOPICS[t.id];
            const s = topicSignal(t, data.gauges, data.topics);
            return (
              <Card key={t.id}>
                <SectionTitle icon={<span aria-hidden>{meta.icon}</span>}>{meta.title}</SectionTitle>
                {s ? (
                  <div className="mb-2 rounded-xl bg-card-2 p-2.5">
                    <p className="text-sm font-medium">{s.label}</p>
                    <p className="text-sm leading-relaxed text-muted">{s.text}</p>
                    <EffectChips s={s} />
                    <p className="mt-1.5 text-xs text-muted">{s.basis === "price" ? "לפי שינוי המחיר" : "לפי מילים בכותרות"}</p>
                  </div>
                ) : null}
                {t.headlines.length ? (
                  <div className="divide-y divide-line">
                    {t.headlines.map((h) => (
                      <Headline key={h.link} h={h} />
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted">{data.failed.includes(t.id) ? "מקור החדשות לא זמין כרגע." : "אין כותרות חדשות ביומיים האחרונים."}</p>
                )}
                <p className="mt-2 text-xs leading-relaxed text-muted">למה זה חשוב: {meta.why}</p>
              </Card>
            );
          })}
          <p className="text-xs leading-relaxed text-muted">
            ההשפעה היא מה שקורה בדרך כלל, לא תחזית: לפעמים השוק כבר הגיב. הכיוון מזוהה אוטומטית לפי מילים בכותרות ויכול לטעות. עודכן {relativeTimeHe(data.fetched_at)}.
          </p>
        </div>
      )}
    </main>
  );
}

/** Asset page: only the world events that usually touch this asset. */
export function WorldImpactCard({ data }: { data: AssetIntelPayload }) {
  const { data: world } = useWorld();
  if (!world) return null;
  const group = assetGroup(data.asset_type, data.ticker, data.profile.sector);
  const rows = world.topics
    .map((t) => ({ t, s: topicSignal(t, world.gauges, world.topics) }))
    .filter((x): x is { t: (typeof world.topics)[number]; s: TopicSignal } => !!x.s && x.s.effects[group] !== 0);
  if (!rows.length) return null;
  return (
    <Card className="!p-3">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold">מה בעולם משפיע עליו</h2>
        <Link href="/world" className="-my-2 flex min-h-11 items-center text-sm text-accent">
          עוד
        </Link>
      </div>
      <ul className="space-y-2">
        {rows.map(({ t, s }) => (
          <li key={t.id} className="text-sm">
            <div className="flex items-center gap-2">
              <span aria-hidden>{WORLD_TOPICS[t.id].icon}</span>
              <span className="font-medium">{s.label}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs ${EFFECT[`${s.effects[group]}` as "1" | "-1"].cls}`}>{EFFECT[`${s.effects[group]}` as "1" | "-1"].label}</span>
            </div>
            {s.headline ? (
              <p dir="auto" className="mt-0.5 text-xs leading-snug text-muted">
                {s.headline.title} ({s.headline.source})
              </p>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">לפי מה שקורה בדרך כלל, לא תחזית.</p>
    </Card>
  );
}
