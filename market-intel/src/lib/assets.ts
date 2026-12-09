import type { AssetType, WatchlistEntry } from "@/types/assetIntel";

/** Static metadata for known assets. Shared by client and server (no secrets here). */
export interface AssetMeta {
  ticker: string;
  asset_type: AssetType;
  name: string;
  name_he: string;
  /** Binance spot symbol for live WebSocket + klines (null = not listed on Binance). */
  binance_symbol: string | null;
  /** CoinGecko id for REST fallback / on-chain market data. */
  coingecko_id: string | null;
  /** Yahoo Finance symbol for equities/ETFs. */
  yahoo_symbol: string | null;
  sector: string;
  industry: string;
  moat_notes: string;
  news_query: string;
  /** Hebrew status tag shown on the watchlist card. */
  tag_he: string;
}

export interface SectorMeta {
  id: string;
  name_he: string;
  name_en: string;
  description_he: string;
  constituents: string[];
  news_query: string;
}

const crypto = (
  ticker: string,
  name: string,
  name_he: string,
  coingecko_id: string,
  binance: boolean,
  industry: string,
  moat_notes: string,
  tag_he: string,
): AssetMeta => ({
  ticker,
  asset_type: "crypto",
  name,
  name_he,
  binance_symbol: binance ? `${ticker}USDT` : null,
  coingecko_id,
  yahoo_symbol: null,
  sector: "קריפטו",
  industry,
  moat_notes,
  news_query: `${name} ${ticker} crypto`,
  tag_he,
});

const equity = (
  ticker: string,
  name: string,
  name_he: string,
  sector: string,
  industry: string,
  moat_notes: string,
  tag_he: string,
): AssetMeta => ({
  ticker,
  asset_type: "equity",
  name,
  name_he,
  binance_symbol: null,
  coingecko_id: null,
  yahoo_symbol: ticker,
  sector,
  industry,
  moat_notes,
  news_query: `${name} ${ticker} stock`,
  tag_he,
});

export const CRYPTO_ASSETS: AssetMeta[] = [
  crypto("BTC", "Bitcoin", "ביטקוין", "bitcoin", true, "מטבע דיגיטלי / מאגר ערך", "המטבע הוותיק והגדול ביותר. היצע מוגבל ל-21 מיליון, רשת מבוזרת מאוד, ומוסדות רבים מחזיקים בו.", "המטבע המוביל"),
  crypto("ETH", "Ethereum", "את'ריום", "ethereum", true, "פלטפורמת חוזים חכמים", "הרשת שעליה בנויים רוב האפליקציות המבוזרות. יש לה הכי הרבה מפתחים ואקו-סיסטם רחב.", "פלטפורמת אפליקציות"),
  crypto("XRP", "XRP", "ריפל", "ripple", true, "תשלומים בין-לאומיים", "מכוון להעברות כסף מהירות וזולות בין בנקים ומוסדות.", "תשלומים"),
  crypto("SOL", "Solana", "סולאנה", "solana", true, "בלוקצ'יין מהיר", "רשת מהירה וזולה, פופולרית בקרב משתמשים ומסחר. התחרות העיקרית שלה היא את'ריום.", "רשת מהירה"),
  crypto("ADA", "Cardano", "קרדנו", "cardano", true, "פלטפורמת חוזים חכמים", "פיתוח איטי ומבוסס מחקר. קהילה חזקה, אבל פחות שימוש בפועל ממתחרות.", "פלטפורמה"),
  crypto("POL", "Polygon", "פוליגון", "polygon-ecosystem-token", true, "שכבת הרחבה לאת'ריום", "מוזיל ומאיץ פעולות על את'ריום. בתחום הזה התחרות קשה.", "הרחבה לאת'ריום"),
  crypto("BABY", "Babylon", "בבילון", "babylon", true, "סטייקינג ביטקוין", "מאפשר לנעול ביטקוין כדי לאבטח רשתות אחרות. פרויקט צעיר עם סיכון גבוה.", "סטייקינג BTC"),
  crypto("LINK", "Chainlink", "צ'יינלינק", "chainlink", true, "אורקלים / נתונים לבלוקצ'יין", "המוביל בהזנת נתונים מהעולם האמיתי לבלוקצ'יין. משולב באלפי פרויקטים.", "תשתית נתונים"),
  crypto("XLM", "Stellar", "סטלר", "stellar", true, "תשלומים", "רשת תשלומים זולה, עם שיתופי פעולה מוסדיים ותמיכה במטבעות יציבים.", "תשלומים"),
  crypto("ALGO", "Algorand", "אלגורנד", "algorand", true, "בלוקצ'יין שכבה 1", "טכנולוגיה חזקה ומהירה, אבל אימוץ בינוני.", "שכבה 1"),
  crypto("SUI", "Sui", "סוי", "sui", true, "בלוקצ'יין מהיר", "רשת חדשה ומהירה שצומחת מהר. חלק גדול מהמטבעות עדיין נעול ומשתחרר בהדרגה.", "רשת צומחת"),
  crypto("ONDO", "Ondo", "אונדו", "ondo-finance", true, "נכסים מסורתיים על בלוקצ'יין (RWA)", "מוביל בהעלאת אג\"ח ומניות לבלוקצ'יין. התחום חם, ויש לו גם תלות ברגולציה.", "נכסים אמיתיים"),
  crypto("HBAR", "Hedera", "הדרה", "hedera-hashgraph", true, "רשת ארגונית", "מנוהלת בידי מועצה של חברות גדולות. מהירה וזולה, מכוונת לשימוש עסקי.", "רשת ארגונית"),
  crypto("QNT", "Quant", "קוונט", "quant-network", true, "חיבור בין רשתות", "מחבר בין בנקים לבין בלוקצ'יינים שונים. ההיצע קטן מאוד.", "חיבור רשתות"),
  crypto("XDC", "XDC Network", "XDC", "xdce-crowd-sale", false, "מימון סחר", "מכוון למימון סחר בין-לאומי. לא נסחר בבייננס, ולכן המחיר מגיע מ-CoinGecko.", "מימון סחר"),
  crypto("IOTA", "IOTA", "איוטה", "iota", true, "אינטרנט של הדברים", "מכוון למכשירים חכמים ולשיתוף נתונים. ותיק, עם אימוץ מוגבל.", "IoT"),
];

export const EQUITY_ASSETS: AssetMeta[] = [
  {
    ...equity("SPCX", "SpaceX", "ספייס-X", "חלל ותקשורת", "שיגורים ולוויינים (Starlink)", "מובילה עולמית בשיגורים לחלל וברשת הלוויינים Starlink. נסחרת בנאסד\"ק מיוני 2026, ולכן יש לה רק היסטוריה קצרה.", "חלל"),
    news_query: "SpaceX SPCX",
  },
  equity("PANW", "Palo Alto Networks", "פאלו אלטו", "סייבר", "פלטפורמת אבטחה", "פלטפורמת סייבר רחבה, עם לקוחות ארגוניים נאמנים שקשה להם לעבור לספק אחר.", "סייבר"),
  equity("CRWD", "CrowdStrike", "קראודסטרייק", "סייבר", "הגנת מחשבים וענן", "מובילה בהגנה על מחשבים ושרתים. מודל מנוי עם צמיחה מהירה.", "סייבר"),
  equity("FTNT", "Fortinet", "פורטינט", "סייבר", "חומות אש ורשתות", "מוכרת חומרה ותוכנה לאבטחת רשתות. רווחית מאוד.", "סייבר"),
  equity("CHKP", "Check Point", "צ'ק פוינט", "סייבר", "אבטחת רשתות", "חברה ישראלית ותיקה, רווחית מאוד, עם צמיחה מתונה.", "סייבר"),
  equity("CIBR", "First Trust Cybersecurity ETF", "קרן סל סייבר", "סייבר", "קרן סל (ETF)", "קרן שמחזיקה עשרות מניות סייבר, ולכן מפזרת את הסיכון.", "קרן סל"),
  equity("IONQ", "IonQ", "איון-קיו", "קוואנטום", "מחשוב קוואנטי (יונים לכודים)", "מהמובילות במחשבים קוונטיים. ההכנסות עדיין קטנות והתנודתיות גבוהה.", "קוואנטום"),
  equity("RGTI", "Rigetti Computing", "ריגטי", "קוואנטום", "מחשוב קוואנטי (מוליכי-על)", "חברה קטנה בתחום, עם סיכון גבוה ותנודתיות גבוהה מאוד.", "קוואנטום"),
  equity("QBTS", "D-Wave Quantum", "די-וייב", "קוואנטום", "מחשוב קוואנטי (אנילינג)", "מתמחה בבעיות אופטימיזציה. יש לה לקוחות מסחריים ראשונים.", "קוואנטום"),
  equity("QTUM", "Defiance Quantum ETF", "קרן סל קוואנטום", "קוואנטום", "קרן סל (ETF)", "קרן שמחזיקה חברות קוואנטום ובינה מלאכותית, ולכן פחות תנודתית ממניה בודדת.", "קרן סל"),
];

export const SECTORS: SectorMeta[] = [
  {
    id: "CYBER",
    name_he: "סייבר",
    name_en: "Cybersecurity",
    description_he: "חברות שמגינות על ארגונים מפני פריצות. הביקוש יציב, כי ארגונים לא נוטים לחסוך באבטחה.",
    constituents: ["PANW", "CRWD", "FTNT", "CHKP", "CIBR"],
    news_query: "cybersecurity stocks",
  },
  {
    id: "QUANTUM",
    name_he: "קוואנטום",
    name_en: "Quantum Computing",
    description_he: "חברות שבונות מחשבים קוונטיים. תחום עתידי ומבטיח, אבל ספקולטיבי ותנודתי מאוד.",
    constituents: ["IONQ", "RGTI", "QBTS", "QTUM"],
    news_query: "quantum computing stocks",
  },
];

export const BENCHMARKS = {
  crypto: { ticker: "BTC", label_he: "ביטקוין" },
  equity: { ticker: "^GSPC", label_he: "S&P 500" },
} as const;

const ASSET_INDEX = new Map<string, AssetMeta>(
  [...CRYPTO_ASSETS, ...EQUITY_ASSETS].map((a) => [a.ticker, a]),
);
const SECTOR_INDEX = new Map<string, SectorMeta>(SECTORS.map((s) => [s.id, s]));

export function getAssetMeta(ticker: string): AssetMeta | undefined {
  return ASSET_INDEX.get(ticker.toUpperCase());
}

export function getSectorMeta(id: string): SectorMeta | undefined {
  return SECTOR_INDEX.get(id.toUpperCase());
}

/** Normalizes a user-entered ticker to a safe uppercase symbol. */
export function sanitizeTicker(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9.^-]/g, "").slice(0, 15);
}

/** Builds metadata for a custom (user-added) asset that is not in the registry. */
export function buildCustomMeta(ticker: string, assetType: "crypto" | "equity", coingeckoId?: string): AssetMeta {
  const t = sanitizeTicker(ticker);
  if (assetType === "crypto") {
    return {
      ticker: t,
      asset_type: "crypto",
      name: t,
      name_he: t,
      binance_symbol: `${t}USDT`,
      coingecko_id: coingeckoId ?? null,
      yahoo_symbol: null,
      sector: "קריפטו",
      industry: "מטבע דיגיטלי",
      moat_notes: "נכס שהוספת בעצמך. אין עליו עדיין הערות.",
      news_query: `${t} crypto`,
      tag_he: "מותאם אישית",
    };
  }
  return {
    ticker: t,
    asset_type: "equity",
    name: t,
    name_he: t,
    binance_symbol: null,
    coingecko_id: null,
    yahoo_symbol: t,
    sector: "מניות",
    industry: "מניה",
    moat_notes: "נכס שהוספת בעצמך. אין עליו עדיין הערות.",
    news_query: `${t} stock`,
    tag_he: "מותאם אישית",
  };
}

/** Resolves metadata for any ticker; custom entries fall back to a generic profile. */
export function resolveMeta(ticker: string, assetType: AssetType, coingeckoId?: string): AssetMeta {
  const known = getAssetMeta(ticker);
  if (known) return known;
  return buildCustomMeta(ticker, assetType === "crypto" ? "crypto" : "equity", coingeckoId);
}

export const DEFAULT_WATCHLIST: WatchlistEntry[] = [
  ...CRYPTO_ASSETS.map((a, i) => ({ ticker: a.ticker, asset_type: a.asset_type, name: a.name_he, added_at: i })),
  { ticker: "SPCX", asset_type: "equity" as const, name: "ספייס-X", added_at: 100 },
  ...SECTORS.map((s, i) => ({ ticker: s.id, asset_type: "sector" as const, name: s.name_he, added_at: 200 + i })),
];
