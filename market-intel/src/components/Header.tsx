"use client";

import { useEffect, useState } from "react";
import { REFRESH_TZ } from "@/lib/schedule";
import { zonedParts } from "@/lib/timeZones";

function partOfDayHe(hour: number): string {
  if (hour >= 5 && hour < 12) return "בוקר טוב";
  if (hour >= 12 && hour < 17) return "צהריים טובים";
  if (hour >= 17 && hour < 22) return "ערב טוב";
  return "לילה טוב";
}

export function Header() {
  const [sub, setSub] = useState<string>("");
  useEffect(() => {
    const h = zonedParts(new Date(), REFRESH_TZ).hour;
    const date = new Date().toLocaleDateString("he-IL", { weekday: "long", day: "numeric", month: "long", timeZone: REFRESH_TZ });
    setSub(`${partOfDayHe(h)} · ${date}`);
  }, []);
  return (
    <header className="pb-3 pt-4">
      <h1 className="text-2xl font-bold tracking-tight">ברוך הבא שרון</h1>
      <p className="mt-0.5 min-h-5 text-sm text-muted">{sub}</p>
    </header>
  );
}
