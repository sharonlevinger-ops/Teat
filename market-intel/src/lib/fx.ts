import "server-only";
import type { FxRate } from "@/types/assetIntel";
import { cached } from "./cache";
import { fetchJson } from "./http";
import { isMockMode } from "./mock";

interface FrankfurterResponse {
  date: string;
  rates: { ILS?: number };
}
interface ErApiResponse {
  result: string;
  time_last_update_unix: number;
  rates: { ILS?: number };
}

async function loadUsdIls(): Promise<FxRate> {
  if (isMockMode()) return { base: "USD", quote: "ILS", rate: 3.6, as_of: new Date().toISOString().slice(0, 10), provider: "demo", origin: "demo" };
  try {
    const d = await fetchJson<FrankfurterResponse>("https://api.frankfurter.dev/v1/latest?base=USD&symbols=ILS", { timeoutMs: 6000 });
    if (d.rates.ILS) return { base: "USD", quote: "ILS", rate: d.rates.ILS, as_of: d.date, provider: "Frankfurter (ECB)", origin: "live" };
    throw new Error("frankfurter: no ILS");
  } catch (err) {
    console.error(`[fx] frankfurter failed: ${(err as Error).message}; trying exchangerate-api`);
    const d = await fetchJson<ErApiResponse>("https://open.er-api.com/v6/latest/USD", { timeoutMs: 6000 });
    if (d.result !== "success" || !d.rates.ILS) throw new Error("er-api: no ILS");
    return {
      base: "USD",
      quote: "ILS",
      rate: d.rates.ILS,
      as_of: new Date(d.time_last_update_unix * 1000).toISOString().slice(0, 10),
      provider: "ExchangeRate-API",
      origin: "fallback",
    };
  }
}

export async function getUsdIls(): Promise<FxRate | null> {
  try {
    const r = await cached("fx:USDILS", 3600_000, loadUsdIls, { maxStaleMs: 7 * 86400_000 });
    return r.status === "stale" ? { ...r.value, origin: "cached" } : r.value;
  } catch {
    return null;
  }
}
