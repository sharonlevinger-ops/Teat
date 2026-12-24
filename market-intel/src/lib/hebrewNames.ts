import { CRYPTO_ASSETS, EQUITY_ASSETS } from "./assets";

/**
 * Search by Hebrew name when adding an asset ("טסלה" → TSLA), so no English ticker is needed.
 * Popular stocks, funds and coins, plus everything the app already knows.
 */
export interface NameHit {
  ticker: string;
  asset_type: "crypto" | "equity";
  name_he: string;
  /** Extra spellings people type. */
  aliases?: string[];
}

const S = (ticker: string, name_he: string, aliases: string[] = []): NameHit => ({ ticker, asset_type: "equity", name_he, aliases });
const C = (ticker: string, name_he: string, aliases: string[] = []): NameHit => ({ ticker, asset_type: "crypto", name_he, aliases });

const EXTRA: NameHit[] = [
  // Big US companies
  S("AAPL", "אפל"), S("MSFT", "מיקרוסופט"), S("NVDA", "אנבידיה", ["אנווידיה", "נבידיה", "נווידיה"]), S("GOOGL", "גוגל", ["אלפבית"]),
  S("AMZN", "אמזון"), S("META", "מטא", ["פייסבוק"]), S("TSLA", "טסלה"), S("AVGO", "ברודקום"), S("NFLX", "נטפליקס"),
  S("AMD", "AMD", ["איי אם די", "אי אם די"]), S("INTC", "אינטל"), S("TSM", "TSMC", ["טייוואן סמיקונדקטור", "טי אס אם סי"]),
  S("ORCL", "אורקל"), S("CRM", "סיילספורס"), S("ADBE", "אדובי"), S("PLTR", "פלנטיר"), S("UBER", "אובר"),
  S("ABNB", "איירביאנבי", ["airbnb", "אייר בי אן בי"]), S("SHOP", "שופיפיי"), S("PYPL", "פייפאל"), S("COIN", "קוינבייס"),
  S("MSTR", "מיקרוסטרטג'י", ["סטרטג'י", "מיקרו סטרטג'י"]), S("HOOD", "רובינהוד"), S("DIS", "דיסני"), S("KO", "קוקה קולה"),
  S("PEP", "פפסי"), S("MCD", "מקדונלדס"), S("SBUX", "סטארבקס"), S("NKE", "נייקי"), S("WMT", "וולמארט"), S("COST", "קוסטקו"),
  S("JPM", "ג'יי פי מורגן", ["גיי פי מורגן"]), S("V", "ויזה"), S("MA", "מאסטרקארד"),
  S("JNJ", "ג'ונסון אנד ג'ונסון"), S("PFE", "פייזר"), S("LLY", "אלי לילי", ["לילי"]), S("NVO", "נובו נורדיסק"),
  S("BA", "בואינג"), S("GE", "ג'נרל אלקטריק"), S("XOM", "אקסון מוביל"), S("MU", "מיקרון"), S("ASML", "ASML", ["אי אס אם אל"]),
  S("ARM", "ARM", ["ארם"]), S("SMCI", "סופר מיקרו"), S("SNOW", "סנופלייק"), S("RIVN", "ריביאן"), S("SPOT", "ספוטיפיי"),
  // Israeli companies traded in the US
  S("TEVA", "טבע"), S("NICE", "נייס"), S("WIX", "וויקס", ["ויקס"]), S("MNDY", "מאנדיי", ["מנדיי"]), S("CYBR", "סייברארק", ["סייבר ארק"]),
  S("GLBE", "גלובל-אי", ["גלובל אי"]), S("TSEM", "טאואר"), S("ORA", "אורמת"), S("SEDG", "סולאראדג'", ["סולאר אדג'"]),
  S("FVRR", "פייבר"), S("PAYO", "פאיוניר"), S("INMD", "אינמוד"), S("NVMI", "נובה"), S("CAMT", "קמטק"), S("ICL", "כיל", ["איי סי אל"]),
  S("ZIM", "צים"), S("CEVA", "סיווה"), S("RDWR", "רדוור"), S("ODD", "אודיטי", ["oddity"]),
  // Popular funds
  S("SPY", "קרן S&P 500", ["אס אנד פי", "אס אנד פי 500", "500"]), S("VOO", "קרן S&P 500 של ואנגארד", ["ואנגארד"]),
  S("QQQ", "קרן נאסד\"ק 100", ["נאסדק", "נאסד\"ק", "נאסדק 100"]), S("VTI", "קרן כל שוק ארה\"ב"), S("DIA", "קרן דאו ג'ונס", ["דאו גונס"]),
  S("GLD", "קרן זהב", ["זהב"]), S("SLV", "קרן כסף", ["כסף מתכת"]), S("IBIT", "קרן ביטקוין של בלקרוק", ["בלקרוק"]),
  S("SMH", "קרן שבבים", ["שבבים", "סמיקונדקטור"]), S("ARKK", "קרן ארק", ["קתי ווד"]), S("EIS", "קרן ישראל", ["ישראל"]),
  // Coins
  C("DOGE", "דוג'קוין", ["דוגי", "דוג קוין"]), C("SHIB", "שיבה אינו", ["שיבא"]), C("PEPE", "פפה"), C("TRX", "טרון"), C("TON", "טון"),
  C("DOT", "פולקדוט"), C("ATOM", "קוסמוס"), C("UNI", "יוניסוואפ"), C("AAVE", "אאווה"), C("ARB", "ארביטרום"), C("OP", "אופטימיזם"),
  C("APT", "אפטוס"), C("INJ", "אינג'קטיב"), C("FIL", "פייל קוין", ["פיילקוין"]), C("ICP", "אינטרנט קומפיוטר"), C("ETC", "את'ריום קלאסיק"),
  C("BCH", "ביטקוין קאש"), C("XMR", "מונרו"), C("FET", "פץ'", ["fetch"]), C("SEI", "סיי"), C("KAS", "קאספה"), C("WLD", "וורלדקוין"),
  C("USDT", "טת'ר", ["טטר", "טתר"]), C("USDC", "יו אס די סי"),
];

export const NAME_INDEX: NameHit[] = [
  ...CRYPTO_ASSETS.map((a) => C(a.ticker, a.name_he, [a.name])),
  ...EQUITY_ASSETS.map((a) => S(a.ticker, a.name_he, [a.name])),
  ...EXTRA,
];

/** Strip quotes, geresh and spaces so "ג'ונסון" ≈ "גונסון" and "נאסד\"ק" ≈ "נאסדק". */
export function normalizeName(s: string): string {
  return s.toLowerCase().replace(/["'`׳״\-.\s]/g, "");
}

/** Up to `limit` matches: name or ticker starting with the query first, then containing it. */
export function searchByName(query: string, limit = 6): NameHit[] {
  const q = normalizeName(query);
  if (!q) return [];
  const scored: Array<{ h: NameHit; s: number }> = [];
  const seen = new Set<string>();
  for (const h of NAME_INDEX) {
    const key = `${h.asset_type}:${h.ticker}`;
    if (seen.has(key)) continue;
    const names = [h.name_he, ...(h.aliases ?? [])].map(normalizeName);
    const t = h.ticker.toLowerCase();
    let s = 0;
    if (t === q) s = 4;
    else if (names.some((n) => n === q)) s = 3;
    else if (names.some((n) => n.startsWith(q)) || t.startsWith(q)) s = 2;
    else if (q.length >= 2 && names.some((n) => n.includes(q))) s = 1;
    if (s) {
      seen.add(key);
      scored.push({ h, s });
    }
  }
  return scored.sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.h);
}
