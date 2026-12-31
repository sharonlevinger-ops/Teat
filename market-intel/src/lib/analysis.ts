import type {
  AssetType,
  Candle,
  ExecutionPlan,
  MacdSignal,
  ScenarioCase,
  ScenarioHorizon,
  Scenarios,
  Technicals,
  Trend,
} from "@/types/assetIntel";
import {
  annualizedVolatility,
  macd,
  maxDrawdown,
  pctChangeOver,
  rsi,
  sma,
  supportResistance,
  volumeVsAverage,
} from "./indicators.ts";
import { formatPrice } from "./format.ts";
import { isoDate, zonedParts } from "./timeZones.ts";

/**
 * Algorithmic interpretation layer. Everything produced here is an estimate derived from
 * historical prices, never a guarantee. Hebrew texts say so explicitly.
 */

export const ESTIMATE_DISCLAIMER_HE =
  "זו הערכה אוטומטית שמבוססת על מחירי העבר בלבד. היא לא המלצת השקעה ולא הבטחה לעתיד.";

function periodsPerYear(assetType: AssetType): number {
  return assetType === "crypto" ? 365 : 252;
}

function round(n: number | null, digits = 2): number | null {
  if (n === null || !Number.isFinite(n)) return null;
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

/** Rounds a price to a sensible number of significant digits for its magnitude. */
export function roundPrice(n: number): number {
  if (!Number.isFinite(n)) return n;
  const abs = Math.abs(n);
  if (abs >= 1000) return Math.round(n);
  if (abs >= 1) return Math.round(n * 100) / 100;
  if (abs >= 0.01) return Math.round(n * 10000) / 10000;
  return Math.round(n * 1e6) / 1e6;
}

export function computeTrend(price: number, sma50: number | null, sma200: number | null): Trend {
  if (sma50 === null) return "NEUTRAL";
  if (sma200 !== null) {
    if (price > sma50 && sma50 > sma200) return "BULLISH";
    if (price < sma50 && sma50 < sma200) return "BEARISH";
    return "NEUTRAL";
  }
  if (price > sma50 * 1.02) return "BULLISH";
  if (price < sma50 * 0.98) return "BEARISH";
  return "NEUTRAL";
}

function macdSignalOf(m: ReturnType<typeof macd>): MacdSignal | null {
  if (!m) return null;
  if (m.histogram > 0 && m.prevHistogram <= 0) return "BULLISH_CROSS";
  if (m.histogram < 0 && m.prevHistogram >= 0) return "BEARISH_CROSS";
  return m.histogram >= 0 ? "ABOVE_SIGNAL" : "BELOW_SIGNAL";
}

/** Daily candles without today's open one: half a day of trading must not be compared with full days. */
export function completeDays<T extends { timestamp: number }>(daily: T[], assetType: AssetType, nowMs = Date.now()): T[] {
  const last = daily[daily.length - 1];
  if (!last) return daily;
  if (assetType === "crypto") return (last.timestamp + 86400) * 1000 > nowMs ? daily.slice(0, -1) : daily;
  const ny = zonedParts(new Date(nowMs), "America/New_York");
  const open = new Date(last.timestamp * 1000).toISOString().slice(0, 10) === isoDate(ny) && ny.hour * 60 + ny.minute < 16 * 60 + 15;
  return open ? daily.slice(0, -1) : daily;
}

export const TREND_LABEL_HE: Record<Trend, string> = {
  BULLISH: "מגמה עולה",
  BEARISH: "מגמה יורדת",
  NEUTRAL: "דשדוש / ללא כיוון ברור",
};

function buildTechnicalSummaryHe(t: Omit<Technicals, "plain_hebrew_summary">, assetType: AssetType): string {
  const parts: string[] = [];

  if (t.trend === "BULLISH") {
    parts.push("המגמה הכללית חיובית. המחיר מעל הממוצע של 50 הימים האחרונים, וזה מעל הממוצע של 200 יום. כלומר, בחודשים האחרונים הקונים חזקים יותר.");
  } else if (t.trend === "BEARISH") {
    parts.push("המגמה הכללית שלילית. המחיר מתחת לממוצעים של 50 ו-200 יום. כלומר, בחודשים האחרונים המוכרים חזקים יותר.");
  } else {
    parts.push("אין כרגע כיוון ברור. המחיר נע סביב הממוצעים שלו, בלי שהקונים או המוכרים שולטים.");
  }

  if (t.rsi_14 !== null) {
    const r = Math.round(t.rsi_14);
    if (r >= 70) parts.push(`מדד ה-RSI עומד על ${r}. המדד בודק אם המחיר עלה או ירד מהר מדי, ו-${r} נחשב אזור "חם": אחרי עלייה חדה כזו, הרבה פעמים מגיעה ירידה זמנית.`);
    else if (r <= 30) parts.push(`מדד ה-RSI עומד על ${r}, אזור "קר": המחיר ירד מהר. לפעמים זה רומז על ריבאונד, אבל זו לא הבטחה.`);
    else parts.push(`מדד ה-RSI עומד על ${r}. זה טווח רגיל: המחיר לא עלה ולא ירד מהר מדי.`);
  }

  if (t.macd_signal === "BULLISH_CROSS") parts.push("מדד המומנטום (MACD) נתן עכשיו איתות חיובי: התנופה מתחילה לפנות למעלה.");
  else if (t.macd_signal === "BEARISH_CROSS") parts.push("מדד המומנטום (MACD) נתן עכשיו איתות שלילי: התנופה מתחילה לפנות למטה.");
  else if (t.macd_signal === "ABOVE_SIGNAL") parts.push("מדד המומנטום (MACD) חיובי: התנופה כרגע כלפי מעלה.");
  else if (t.macd_signal === "BELOW_SIGNAL") parts.push("מדד המומנטום (MACD) שלילי: התנופה כרגע כלפי מטה.");

  if (t.support_levels.length > 0) {
    parts.push(`רצפה קרובה: ${formatPrice(t.support_levels[0])}. זה אזור שבו קונים נכנסו בעבר ועצרו ירידות.`);
  }
  if (t.resistance_levels.length > 0) {
    parts.push(`תקרה קרובה: ${formatPrice(t.resistance_levels[0])}. זה אזור שבו מוכרים נכנסו בעבר ועצרו עליות.`);
  }

  if (t.volume_vs_avg !== null) {
    if (t.volume_vs_avg >= 1.5) parts.push(`ביום המסחר המלא האחרון נסחר בערך פי ${t.volume_vs_avg.toFixed(1)} מהממוצע. יש עניין מוגבר בנכס.`);
    else if (t.volume_vs_avg <= 0.6) parts.push("ביום המסחר המלא האחרון נסחר פחות מהרגיל. יש מעט עניין, ולכן קשה לסמוך על התנועה האחרונה.");
  }

  if (t.volatility_annual_pct !== null) {
    const v = t.volatility_annual_pct;
    const label = v >= 80 ? "תנודתי מאוד" : v >= 45 ? "תנודתי" : v >= 25 ? "תנודתי במידה בינונית" : "יציב יחסית";
    parts.push(`הנכס ${label}: ביום רגיל המחיר זז בערך ${(v / Math.sqrt(periodsPerYear(assetType))).toFixed(1)}%.`);
  }

  return parts.join(" ");
}

export function computeTechnicals(daily: Candle[], assetType: AssetType, nowMs = Date.now()): Technicals {
  const closes = daily.map((c) => c.close);
  const price = closes[closes.length - 1] ?? 0;
  const sma50 = sma(closes, 50);
  const sma200 = sma(closes, 200);
  const r = rsi(closes, 14);
  const m = macd(closes);
  const lastYear = daily.slice(-Math.min(daily.length, periodsPerYear(assetType)));
  const sr = price > 0 ? supportResistance(lastYear, price) : { support: [], resistance: [] };

  const base: Omit<Technicals, "plain_hebrew_summary"> = {
    trend: price > 0 ? computeTrend(price, sma50, sma200) : "NEUTRAL",
    sma_50: round(sma50, 6),
    sma_200: round(sma200, 6),
    rsi_14: round(r, 1),
    macd_signal: macdSignalOf(m),
    macd: m ? { macd: m.macd, signal: m.signal, histogram: m.histogram } : null,
    support_levels: sr.support.map(roundPrice),
    resistance_levels: sr.resistance.map(roundPrice),
    volume_vs_avg: round(volumeVsAverage(completeDays(daily, assetType, nowMs).map((c) => c.volume)), 2),
    volatility_annual_pct: round(annualizedVolatility(closes.slice(-periodsPerYear(assetType)), periodsPerYear(assetType)), 1),
    max_drawdown_1y_pct: round(maxDrawdown(lastYear.map((c) => c.close)), 1),
  };

  return {
    ...base,
    plain_hebrew_summary:
      daily.length < 30
        ? "אין מספיק היסטוריית מחירים לניתוח טכני מלא (למשל, נכס שהתחיל להיסחר רק לאחרונה)."
        : buildTechnicalSummaryHe(base, assetType),
  };
}

/** 1–100 momentum score. 50 = neutral. */
export function computeScore(t: Technicals, daily: Candle[], full_days?: Candle[]): number {
  const closes = daily.map((c) => c.close);
  const price = closes[closes.length - 1];
  if (!price) return 50;
  let score = 50;
  if (t.trend === "BULLISH") score += 15;
  if (t.trend === "BEARISH") score -= 15;
  if (t.sma_200 !== null) score += price > t.sma_200 ? 8 : -8;
  if (t.rsi_14 !== null) {
    if (t.rsi_14 >= 45 && t.rsi_14 <= 65) score += 7;
    else if (t.rsi_14 > 75) score -= 8;
    else if (t.rsi_14 < 30) score += 3;
    else if (t.rsi_14 < 40) score -= 4;
  }
  if (t.macd_signal === "BULLISH_CROSS" || t.macd_signal === "ABOVE_SIGNAL") score += 7;
  if (t.macd_signal === "BEARISH_CROSS" || t.macd_signal === "BELOW_SIGNAL") score -= 7;
  const mom3m = pctChangeOver(closes, Math.min(63, closes.length - 1));
  if (mom3m !== null) score += Math.max(-12, Math.min(12, mom3m / 3));
  if (t.volume_vs_avg !== null && t.volume_vs_avg > 1.3) {
    const full = full_days ?? daily;
    const lastChange = full.length > 1 ? full[full.length - 1].close - full[full.length - 2].close : 0;
    score += lastChange >= 0 ? 3 : -3;
  }
  return Math.max(1, Math.min(100, Math.round(score)));
}

export const SIGNAL_LABEL_HE: Record<ExecutionPlan["signal"], string> = {
  ACCUMULATE_ZONE: "אזור מעניין לבחינה",
  WAIT: "להמתין ולעקוב",
  CAUTION: "זהירות: מומנטום חלש",
};

/** Below this, a plan risks too much for what it can gain. */
export const MIN_REWARD_RISK = 1.5;

export function computeExecutionPlan(t: Technicals, score: number, price: number | null, assetType: AssetType = "crypto"): ExecutionPlan {
  let signal: ExecutionPlan["signal"] = "WAIT";
  if (score >= 65 && (t.rsi_14 === null || t.rsi_14 < 72)) signal = "ACCUMULATE_ZONE";
  else if (score <= 35) signal = "CAUTION";

  if (!price) {
    return {
      overall_score: score,
      signal,
      signal_he: SIGNAL_LABEL_HE[signal],
      entry_zone: null,
      target_price: null,
      stop_loss: null,
      thesis: "אין מחיר עדכני, ולכן אי אפשר לחשב אזורי כניסה ויציאה.",
      disclaimer_he: ESTIMATE_DISCLAIMER_HE,
    };
  }

  const s1 = t.support_levels[0];
  const r1 = t.resistance_levels[0];
  const vol = (t.volatility_annual_pct ?? 50) / 100;

  const entryLow = s1 ?? price * (1 - vol / 6);
  const entryHigh = s1 ? Math.min(price, s1 * 1.03) : price;
  // The exit sits just under the floor, by one and a half usual days: far enough for noise, close enough to limit the loss.
  const daily = vol / Math.sqrt(periodsPerYear(assetType));
  const stop = entryLow * (1 - Math.max(0.02, Math.min(0.12, daily * 1.5)));
  const target = r1 ?? price * (1 + vol / 3);

  const mid = (entryLow + entryHigh) / 2;
  const risk = ((mid - stop) / mid) * 100;
  const reward = ((target - mid) / mid) * 100;
  const ratio = risk > 0 ? reward / risk : null;
  const pays = ratio !== null && ratio >= MIN_REWARD_RISK;
  const strongButPoor = signal === "ACCUMULATE_ZONE" && !pays;
  if (strongButPoor) signal = "WAIT";

  const thesisParts: string[] = [];
  thesisParts.push(`ציון המומנטום הוא ${score} מתוך 100.`);
  if (signal === "ACCUMULATE_ZONE") thesisParts.push("המגמה והמומנטום תומכים. אם רוצים להיכנס, הכי סביר לעשות את זה בירידות לכיוון הרצפה, ולא ברדיפה אחרי המחיר.");
  if (strongButPoor) thesisParts.push("המגמה והמומנטום תומכים, אבל התקרה קרובה מדי. עדיף לחכות לפריצה של התקרה, או למחיר נמוך יותר.");
  else if (signal === "WAIT") thesisParts.push("התמונה מעורבת. כדאי לחכות לפריצה של התקרה, או לירידה לאזור הרצפה, לפני שמחליטים.");
  if (signal === "CAUTION") thesisParts.push("המומנטום חלש והמוכרים שולטים. מומלץ לחכות שהמגמה תתייצב לפני כל החלטה.");
  thesisParts.push(
    pays
      ? `ביחס לסיכון: מסכנים כ-${risk.toFixed(0)}% כדי להרוויח כ-${reward.toFixed(0)}%.`
      : `היחס לא משתלם כרגע: מסכנים כ-${risk.toFixed(0)}% כדי להרוויח כ-${Math.max(0, reward).toFixed(0)}%.`,
  );
  thesisParts.push(`שימו לב: אם המחיר שובר את ${formatPrice(roundPrice(stop))} כלפי מטה, התרחיש החיובי כבר לא תקף.`);

  return {
    overall_score: score,
    signal,
    signal_he: strongButPoor ? "מגמה חזקה, אבל הכניסה לא משתלמת כרגע" : SIGNAL_LABEL_HE[signal],
    entry_zone: { low: roundPrice(Math.min(entryLow, entryHigh)), high: roundPrice(Math.max(entryLow, entryHigh)) },
    target_price: roundPrice(target),
    stop_loss: roundPrice(stop),
    risk_pct: round(risk, 1),
    reward_pct: round(reward, 1),
    reward_risk: round(ratio, 2),
    thesis: thesisParts.join(" "),
    disclaimer_he: ESTIMATE_DISCLAIMER_HE,
  };
}

/** Expected annual drift assumption by trend (log-return space), deliberately modest. */
const TREND_DRIFT: Record<Trend, number> = { BULLISH: 0.12, NEUTRAL: 0.04, BEARISH: -0.06 };

function scenarioCase(price: number, logReturn: number, reasoning: string): ScenarioCase {
  const pct = Math.max(-95, (Math.exp(logReturn) - 1) * 100);
  return { price: roundPrice(price * (1 + pct / 100)), change_pct: Math.round(pct * 10) / 10, reasoning_he: reasoning };
}

function horizon(price: number, t: Technicals, years: number, label: string, score: number): ScenarioHorizon {
  const sigma = Math.max(0.1, (t.volatility_annual_pct ?? 50) / 100);
  // Modest tilt: trend sets the base drift, momentum score nudges it by at most ±10%/year.
  const mu = TREND_DRIFT[t.trend] + Math.max(-0.1, Math.min(0.1, (score - 50) / 500));
  const spread = sigma * Math.sqrt(years);
  const drift = mu * years;
  const r1 = t.resistance_levels[0];
  const s1 = t.support_levels[0];

  const bullWhy =
    `אופטימי (${label}): המגמה מתחזקת, והמחיר פורץ את התקרה` +
    (r1 ? ` ב-${formatPrice(r1)}` : "") +
    ". אם השוק הכללי חיובי והחדשות תומכות, המחיר יכול להגיע לכאן. לפי התנודתיות בעבר, זה גבול עליון סביר. זו לא תחזית.";
  const baseWhy =
    `ריאלי (${label}): המגמה הנוכחית (${TREND_LABEL_HE[t.trend]}) נמשכת בקצב מתון, בלי הפתעות גדולות. ` +
    "זו נקודת האמצע של טווח התרחישים.";
  const bearWhy =
    `זהיר/סיכון (${label}): השוק נחלש או מגיעות חדשות רעות, והמחיר שובר את הרצפה` +
    (s1 ? ` ב-${formatPrice(s1)}` : "") +
    ". זה גבול תחתון סביר לפי התנודתיות בעבר, אבל ירידה חדה יותר אפשרית.";

  return {
    bull: scenarioCase(price, drift + spread, bullWhy),
    base: scenarioCase(price, drift, baseWhy),
    bear: scenarioCase(price, drift - spread, bearWhy),
  };
}

export function computeScenarios(price: number | null, t: Technicals, score = 50): Scenarios {
  const method_he =
    "השיטה: לוקחים את התנודתיות השנתית של הנכס בעבר, ומוסיפים הנחה מתונה לפי המגמה ולפי ציון המומנטום. התרחיש האופטימי והתרחיש הזהיר מסמנים טווח שבו נמצאות בערך 2 מכל 3 תוצאות, אם העתיד יתנהג כמו העבר. " +
    ESTIMATE_DISCLAIMER_HE;
  if (!price) {
    const empty: ScenarioCase = { price: null, change_pct: null, reasoning_he: "אין מחיר עדכני לחישוב." };
    const h: ScenarioHorizon = { bull: empty, base: empty, bear: empty };
    return { horizon_6m: h, horizon_1y: h, method_he, is_estimate: true };
  }
  return {
    horizon_6m: horizon(price, t, 0.5, "חצי שנה", score),
    horizon_1y: horizon(price, t, 1, "שנה", score),
    method_he,
    is_estimate: true,
  };
}

/** Short Hebrew status tag for a watchlist card. */
export function statusTagHe(t: Technicals, changePct: number | null): string {
  if (changePct !== null && changePct >= 8) return "זינוק חד היום";
  if (changePct !== null && changePct <= -8) return "צניחה חדה היום";
  if (t.rsi_14 !== null && t.rsi_14 >= 75) return "חם מדי";
  if (t.rsi_14 !== null && t.rsi_14 <= 28) return "נמכר בחדות";
  if (t.macd_signal === "BULLISH_CROSS") return "תחילת התאוששות";
  if (t.macd_signal === "BEARISH_CROSS") return "מומנטום נחלש";
  return TREND_LABEL_HE[t.trend];
}

