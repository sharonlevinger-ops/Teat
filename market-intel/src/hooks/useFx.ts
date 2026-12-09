"use client";

import { useEffect, useState } from "react";
import type { FxRate } from "@/types/assetIntel";
import { readStore, writeStore } from "@/lib/storage";

const FX_CACHE_KEY = "mi.fx.cache.v1";

/** USD/ILS rate: last known value instantly from localStorage, then refreshed from /api/fx. */
export function useFx(): FxRate | null {
  const [fx, setFx] = useState<FxRate | null>(null);
  useEffect(() => {
    setFx(readStore<FxRate | null>(FX_CACHE_KEY, null));
    let cancelled = false;
    fetch("/api/fx")
      .then((r) => (r.ok ? (r.json() as Promise<FxRate>) : null))
      .then((d) => {
        if (!d || cancelled) return;
        writeStore(FX_CACHE_KEY, d);
        setFx(d);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  return fx;
}
