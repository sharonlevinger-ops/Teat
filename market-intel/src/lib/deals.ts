import type { AssetIntelPayload, DealInfo } from "@/types/assetIntel";
import type { FilingEvent } from "@/types/company";
import { formatPct, formatPrice } from "./format.ts";

/**
 * Open mergers between public companies in the app. The terms are hand-written from the official announcement;
 * the value of the offer is computed from live prices. Other open deals are noticed from the SEC filings (openDealFiling).
 */
export interface Deal {
  acquirer: string;
  acquirer_he: string;
  target: string;
  target_he: string;
  /** Acquirer shares for one target share. */
  ratio: number;
  announced: string;
  closes_he: string;
  /** Target's price before the announcement (about: offer value / premium). */
  price_before: number;
  /** Share of the combined company that goes to the target's shareholders, in %. */
  target_holders_pct: number;
  url: string;
}

/** Checked December 2026. */
export const DEALS: Deal[] = [
  {
    acquirer: "CRWD",
    acquirer_he: "קראודסטרייק",
    target: "ZS",
    target_he: "זיסקיילר",
    ratio: 1.135,
    announced: "2026-11-23",
    closes_he: "בין אוגוסט 2027 לינואר 2028",
    price_before: 194,
    target_holders_pct: 16,
    url: "https://www.sec.gov/Archives/edgar/data/0001713683/000119312526471211/d115803dex991.htm",
  },
];

export const dealFor = (ticker: string): Deal | null => DEALS.find((d) => d.acquirer === ticker || d.target === ticker) ?? null;

/** prices: the asset's own price and the other side's price. */
export function dealInfo(deal: Deal, ticker: string, price: number | null, otherPrice: number | null): DealInfo {
  const target = deal.target === ticker;
  const buyer = target ? otherPrice : price;
  const bought = target ? price : otherPrice;
  const offer = buyer ? buyer * deal.ratio : null;
  return {
    role: target ? "target" : "acquirer",
    other: target ? deal.acquirer : deal.target,
    other_he: target ? deal.acquirer_he : deal.target_he,
    ratio: deal.ratio,
    announced: deal.announced,
    closes_he: deal.closes_he,
    offer_value: offer,
    gap_pct: offer && bought ? (offer / bought - 1) * 100 : null,
    price_before: deal.price_before,
    target_holders_pct: deal.target_holders_pct,
    url: deal.url,
  };
}

/** A company that is being bought follows the offer, so a plan and scenarios from its own past would mislead. */
export function applyDeal(p: AssetIntelPayload, deal: DealInfo): AssetIntelPayload {
  if (deal.role !== "target") return { ...p, deal };
  const price = p.valuation.current_price;
  const offer = deal.offer_value;
  const move = (to: number | null) => (to && price ? Math.round((to / price - 1) * 1000) / 10 : null);
  const h = {
    bull: { price: offer, change_pct: move(offer), reasoning_he: `העסקה נסגרת: על כל מניה מקבלים ${deal.ratio} מניות ${deal.other_he}, ששוות היום ${formatPrice(offer)}. הסכום עולה ויורד יחד עם ${deal.other_he}.` },
    base: { price, change_pct: 0, reasoning_he: `עד הסגירה (${deal.closes_he}) המחיר צמוד ל${deal.other_he}. לכן השאלה החשובה היא מה יקרה ל${deal.other_he}, לא לחברה עצמה.` },
    bear: { price: deal.price_before, change_pct: move(deal.price_before), reasoning_he: `העסקה מתבטלת: המניה עלולה לחזור לאזור המחיר שלפני ההודעה, כ-${formatPrice(deal.price_before)}. זה הסיכון העיקרי.` },
  };
  return {
    ...p,
    deal,
    execution_plan: {
      ...p.execution_plan,
      signal: "WAIT",
      signal_he: "המחיר צמוד לעסקת רכישה",
      entry_zone: null,
      target_price: null,
      stop_loss: null,
      risk_pct: null,
      reward_pct: null,
      reward_risk: null,
      thesis: "החברה נמצאת בתהליך רכישה, ולכן אין משמעות לתוכנית לפי מחירי העבר שלה.",
    },
    scenarios: { ...p.scenarios, horizon_6m: h, horizon_1y: h, method_he: `החברה נמצאת בתהליך רכישה, ולכן התרחישים מבוססים על תנאי העסקה ולא על התנודתיות בעבר. הפער מול ההצעה היום: ${formatPct(deal.gap_pct, 1)}. זו לא תחזית ולא המלצת השקעה.` },
  };
}

const DEAL_FORM = /^(425|S-4|F-4|DEFM14A|PREM14A|SC TO-T|SC 14D9)/;
/** The newest filing of a merger that has not been reported as completed (8-K item 2.01), or null. */
export function openDealFiling(filings: FilingEvent[] | null, nowMs: number): FilingEvent | null {
  const last = filings?.filter((f) => DEAL_FORM.test(f.form) && nowMs - Date.parse(f.date) < 270 * 86400_000).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!last) return null;
  return filings!.some((f) => f.form.startsWith("8-K") && f.items.split(/[,\s]+/).includes("2.01") && f.date >= last.date) ? null : last;
}
