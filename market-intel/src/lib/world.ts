/**
 * "חדשות מהעולם": which world events move markets, how, and which of the user's assets they touch.
 * Pure (no network), so it is unit-tested. The direction is read from fixed phrases in the headlines, not by AI.
 */
export type WorldTopicId = "energy" | "war" | "rates" | "trade" | "economy" | "shock";
export type AssetGroup = "crypto" | "tech" | "defense" | "energy" | "stocks";
export type Effect = -1 | 0 | 1;

export interface WorldHeadline {
  title: string;
  link: string;
  source: string;
  published_at: string | null;
}
export interface WorldTopic {
  id: WorldTopicId;
  headlines: WorldHeadline[];
}
export interface WorldGauge {
  id: "oil" | "gas" | "gold" | "dollar" | "bonds" | "fear";
  ticker: string;
  change_pct: number | null;
}
export interface WorldPayload {
  topics: WorldTopic[];
  gauges: WorldGauge[];
  /** Topics whose source failed right now. */
  failed: WorldTopicId[];
  fetched_at: string;
}

interface TopicMeta {
  title: string;
  icon: string;
  query: string;
  query_en: string;
  why: string;
  /** "up" = the first direction, e.g. oil rising / war escalating. */
  up: { label: string; re: RegExp; effects: Record<AssetGroup, Effect>; text: string };
  down: { label: string; re: RegExp; effects: Record<AssetGroup, Effect>; text: string };
}

const fx = (crypto: Effect, tech: Effect, defense: Effect, energy: Effect, stocks: Effect) => ({ crypto, tech, defense, energy, stocks });

export const WORLD_TOPICS: Record<WorldTopicId, TopicMeta> = {
  energy: {
    title: "נפט ואנרגיה",
    icon: "🛢️",
    query: '"מחירי הנפט" OR "מחיר הנפט" OR OPEC OR "חבית נפט" OR "גז טבעי"',
    query_en: "oil prices OPEC crude",
    why: "נפט יקר מייקר הובלה, חשמל ומוצרים. זה מעלה אינפלציה ומקשה על הורדת ריבית.",
    up: { label: "הנפט עולה", re: /(נפט|חבית|ברנט).{0,40}(עולה|עולים|עלה|עלו|זינק|מזנק|מתייקר|התייקר|טיפס|מטפס|שיא)|(זינוק|עלייה|עליית|התייקרות).{0,20}(נפט|חבית)|oil.{0,30}(rise|jump|surge|climb|gain|soar|rall)/i, effects: fx(-1, -1, 0, 1, -1), text: "נפט יקר טוב בדרך כלל לחברות אנרגיה, ולוחץ על שאר המניות ועל קריפטו." },
    down: { label: "הנפט יורד", re: /(נפט|חבית|ברנט).{0,40}(יורד|ירד|צונח|צנח|נופל|נפל|הוזל|מוזל|שפל)|(ירידה|ירידת|צניחה|צניחת).{0,20}(נפט|חבית)|oil.{0,30}(fall|drop|slip|slide|tumble|plunge|sink|ease)/i, effects: fx(1, 1, 0, -1, 1), text: "נפט זול מוריד עלויות ואינפלציה. זה עוזר לרוב המניות ופוגע ביצרניות אנרגיה." },
  },
  war: {
    title: "מלחמות ומתיחות",
    icon: "⚔️",
    query: '(מלחמה OR תקיפה OR "הפסקת אש" OR איראן OR אוקראינה OR טייוואן) (שווקים OR בורסה OR נפט OR כלכלה)',
    query_en: "war conflict markets investors geopolitical",
    why: "מלחמה מגדילה אי-ודאות. משקיעים עוברים לזהב ולדולר, ומוכרים נכסים מסוכנים.",
    up: { label: "המתיחות עולה", re: /(הסלמה|תקפ|תקיפ|מתקפ|פלישה|פלש|איום|מאיימ|מתיחות|טילים|חיסול|מוקשים|סגירת מצר|escalat|attack|strike[sd]?\b|invasion|missile|threat|tension)/i, effects: fx(-1, -1, 1, 1, -1), text: "בטווח הקצר מתיחות לוחצת על מניות ועל קריפטו, ותומכת בחברות ביטחון ובנפט." },
    down: { label: "יש רגיעה", re: /(הפסקת אש|הפסקת האש|רגיעה|הסכם שלום|הסכם הפסקה|שיחות שלום|נסיגה|ceasefire|truce|peace (deal|talks)|de-?escalat)/i, effects: fx(1, 1, -1, -1, 1), text: "רגיעה מחזירה משקיעים לנכסים מסוכנים. מניות ביטחון ונפט נוטים להיחלש." },
  },
  rates: {
    title: "ריבית ואינפלציה",
    icon: "🏦",
    query: '"הבנק הפדרלי" OR "הפדרל ריזרב" OR "הורדת ריבית" OR "העלאת ריבית" OR "אינפלציה"',
    query_en: "Federal Reserve interest rates inflation",
    why: "הריבית קובעת כמה שווה כסף. ריבית גבוהה מושכת כסף לפיקדונות ולאגרות חוב, ומחלישה מניות וקריפטו.",
    up: { label: "לחץ לריבית גבוהה", re: /((העלאת|יעלה|העלה|תעלה|מעלה).{0,15}ריבית|אינפלציה.{0,25}(עלתה|עולה|האיצה|גבוהה|זינקה)|תשואות.{0,20}(עולות|עלו|זינק|מזנק)|rate hike|hikes? rates|inflation.{0,25}(rise|jump|accelerat|hot|higher)|yields.{0,15}(rise|jump|climb))/i, effects: fx(-1, -1, 0, -1, -1), text: "ציפייה לריבית גבוהה לוחצת בעיקר על קריפטו, טכנולוגיה וחברות עם חוב גדול." },
    down: { label: "לחץ לריבית נמוכה", re: /((הורדת|יוריד|הוריד|תוריד|מוריד|הפחתת|הפחית).{0,15}ריבית|אינפלציה.{0,25}(ירדה|יורדת|התמתנה|נמוכה)|rate cut|cuts? rates|inflation.{0,25}(ease|cool|fall|slow)|yields.{0,15}(fall|drop|slip))/i, effects: fx(1, 1, 0, 1, 1), text: "ציפייה לריבית נמוכה טובה בדרך כלל לקריפטו ולמניות צמיחה." },
  },
  trade: {
    title: "מכסים וסנקציות",
    icon: "🚢",
    query: 'מכסים OR "מלחמת סחר" OR סנקציות OR "הגבלות ייצוא" OR "הסכם סחר"',
    query_en: "tariffs sanctions trade war export controls",
    why: "מכסים מייקרים סחורות ופוגעים בחברות שמוכרות או מייצרות בחו\"ל, בעיקר שבבים וטכנולוגיה.",
    up: { label: "מגבלות חדשות", re: /((יטיל|הטיל|מטיל|הטלת|העלאת|יעלה|איים).{0,20}(מכס|סנקצי)|מכסים חדשים|סנקציות חדשות|הגבלות ייצוא|(new|impose|raise|threaten)\w*.{0,20}(tariff|sanction)|export (curb|ban|control))/i, effects: fx(-1, -1, 0, 0, -1), text: "מגבלות סחר פוגעות בעיקר בטכנולוגיה ובשבבים, ומעלות מחירים." },
    down: { label: "הקלה בסחר", re: /((ביטול|הורדת|הפחתת|הקפאת|השעיית|יבטל|ביטל|הקלה).{0,20}(מכס|סנקצי)|הסכם סחר|(lift|cut|ease|pause|lower|suspend)\w*.{0,20}(tariff|sanction)|trade (deal|agreement))/i, effects: fx(1, 1, 0, 0, 1), text: "הקלה בסחר משפרת את מצב הרוח, בעיקר במניות טכנולוגיה." },
  },
  economy: {
    title: "כלכלה עולמית",
    icon: "📊",
    query: 'מיתון OR "שוק העבודה האמריקאי" OR "כלכלת סין" OR "צמיחה כלכלית" OR "וול סטריט" OR "כלכלה עולמית"',
    query_en: "recession jobs report GDP global economy",
    why: "כלכלה חזקה מגדילה רווחים של חברות. חשש ממיתון גורם למשקיעים למכור.",
    up: { label: "סימני חוזק", re: /(צמיחה.{0,20}(מעל|חזקה|האיצה|גבוהה)|(האבטלה|אבטלה).{0,15}(ירד|יורד)|התאוששות|gdp.{0,20}(grow|beat|rise)|strong (jobs|economy)|jobless claims.{0,12}(fall|drop))/i, effects: fx(0, 1, 0, 1, 1), text: "כלכלה חזקה טובה לרווחי חברות, אבל לפעמים דוחה הורדת ריבית." },
    down: { label: "סימני חולשה", re: /(מיתון|האטה|(האבטלה|אבטלה).{0,15}(עלתה|עולה)|פיטורים|התכווצ|recession|slowdown|unemployment.{0,12}(rise|jump)|layoffs|contract(s|ed|ion))/i, effects: fx(-1, -1, 0, -1, -1), text: "חשש מהאטה לוחץ על מניות ועל קריפטו. מנגד, הוא מקרב הורדת ריבית." },
  },
  shock: {
    title: "אירועים חריגים",
    icon: "🌪️",
    query: '("רעידת אדמה" OR הוריקן OR מגפה OR "שרשרת האספקה" OR "מתקפת סייבר" OR "קריסת בנק") כלכלה OR שווקים',
    query_en: "supply chain disruption OR cyberattack OR hurricane OR bank failure markets",
    why: "אסון, מגפה, תקלה גדולה או קריסת בנק עוצרים פעילות ומפחידים משקיעים בבת אחת.",
    up: { label: "אירוע חריג", re: /(רעידת אדמה|הוריקן|מגפה|קריסת|קרס|שיבוש|השבתה|מתקפת סייבר|earthquake|hurricane|pandemic|outbreak|collapse|disruption|outage|cyberattack|bank failure)/i, effects: fx(-1, -1, 0, 0, -1), text: "אירוע חריג לוחץ בדרך כלל על כל השוק לזמן קצר. מתקפות סייבר דווקא מגבירות עניין בחברות סייבר." },
    down: { label: "חזרה לשגרה", re: /(חזר לפעילות|חזרה לפעילות|שוקם|restored|reopen|resum(e|es|ed))/i, effects: fx(1, 1, 0, 0, 1), text: "חזרה לשגרה מרגיעה את השוק." },
  },
};
/** Words that tie a headline to markets or to a big world event; the rest is mostly local news. */
const MARKET_WORDS = /(שווק|בורס|נפט|כלכל|מניות|משקיע|וול סטריט|דולר|זהב|ריבית|אינפלציה|הורמוז|טראמפ|מכס|סנקצי|סחר|אנרגיה|מיתון|צמיחה|אבטלה|אספקה|בנק|market|stock|oil|econom|invest|trade|tariff|fed\b|rate|bank)/i;
const LOCAL_NOISE = /(רעידת אדמה ב(בנק|פוליטי|ליגה|מערכת)|עישון|תרגיל חירום|פאלון|נתניהו|מתנחל|חופשה|פרישת|חקלאות|ספרינט|מאסר|הורשע|נעצר|מענק|דירה|דירות|משכנת|תחזית מזג|כדורגל|מתכון|ביטוח לאומי|קצב[הת]|שכר מינימום)/;

/** Known news and business outlets. Others are used only when these have too little. */
const GOOD_SOURCE = /(גלובס|כלכליסט|themarker|ביזפורטל|bizportal|ynet|וואלה|מעריב|ישראל היום|^היום$|n12|mako|חדשות 13|כאן|i24|הארץ|אתר החדשות דבר|israel defense|אייס|sponser|ספונסר|funder|investing|reuters|bloomberg|cnbc|cnn|bbc|wsj|wall street journal|financial times|yahoo|marketwatch|barron|axios|politico|associated press|ap news|new york times|guardian|npr)/i;
const BAD_SOURCE = /(vietnam|tasnim|nournews|sputnik|[\u0600-\u06FF])/i;

/** Relevant headlines first filtered, newest first. Falls back to what there is when almost nothing passes. */
export function pickWorldHeadlines(id: WorldTopicId, items: WorldHeadline[], max: number): WorldHeadline[] {
  const t = WORLD_TOPICS[id];
  const ok = items.filter((h) => !LOCAL_NOISE.test(h.title) && !BAD_SOURCE.test(h.source));
  const known = ok.filter((h) => GOOD_SOURCE.test(h.source));
  const clean = known.length >= 3 ? known : ok;
  const good = clean.filter((h) => t.up.re.test(h.title) || t.down.re.test(h.title) || MARKET_WORDS.test(h.title));
  const list = good.length >= 2 ? good : clean;
  return [...list].sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? "")).slice(0, max);
}
export const WORLD_ORDER: WorldTopicId[] = ["energy", "war", "rates", "trade", "economy", "shock"];

/** Exchange-traded funds that follow each thing: they are on the same free quote source as the stocks. */
export const WORLD_GAUGES: Array<{ id: WorldGauge["id"]; ticker: string; label: string; explain: string }> = [
  { id: "oil", ticker: "BNO", label: "נפט", explain: "קרן סל שעוקבת אחרי נפט מסוג ברנט" },
  { id: "gas", ticker: "UNG", label: "גז", explain: "קרן סל שעוקבת אחרי גז טבעי בארה\"ב" },
  { id: "gold", ticker: "GLD", label: "זהב", explain: "עולה לרוב כשיש פחד" },
  { id: "dollar", ticker: "UUP", label: "דולר", explain: "הדולר מול מטבעות אחרים. דולר חזק לוחץ לרוב על קריפטו" },
  { id: "bonds", ticker: "TLT", label: "אג\"ח ארוך", explain: "כשהוא יורד, הריבית לטווח ארוך עולה" },
  { id: "fear", ticker: "VIXY", label: "פחד", explain: "קרן שעולה כשהשוק מצפה לתנודות חדות" },
];

export interface TopicSignal {
  dir: "up" | "down" | "mixed";
  label: string;
  text: string;
  effects: Record<AssetGroup, Effect>;
  /** The newest headline that supports the direction. */
  headline: WorldHeadline | null;
  basis: "price" | "headlines";
}

const NONE = fx(0, 0, 0, 0, 0);

/** Direction of a topic: oil by its real price move; the rest by which phrases dominate at least two headlines. */
export function topicSignal(t: WorldTopic, gauges: WorldGauge[] = []): TopicSignal | null {
  const meta = WORLD_TOPICS[t.id];
  const ups = t.headlines.filter((h) => meta.up.re.test(h.title) && !meta.down.re.test(h.title));
  const downs = t.headlines.filter((h) => meta.down.re.test(h.title) && !meta.up.re.test(h.title));
  if (t.id === "energy") {
    const oil = gauges.find((g) => g.id === "oil")?.change_pct ?? null;
    if (oil !== null) {
      if (Math.abs(oil) < 1) return null;
      const side = oil > 0 ? meta.up : meta.down;
      return { dir: oil > 0 ? "up" : "down", label: side.label, text: side.text, effects: side.effects, headline: (oil > 0 ? ups : downs)[0] ?? null, basis: "price" };
    }
  }
  // One headline is not a trend.
  if (ups.length + downs.length < 2) return null;
  if (ups.length >= 2 * downs.length || downs.length >= 2 * ups.length) {
    const up = ups.length > downs.length;
    const side = up ? meta.up : meta.down;
    return { dir: up ? "up" : "down", label: side.label, text: side.text, effects: side.effects, headline: (up ? ups : downs)[0], basis: "headlines" };
  }
  return { dir: "mixed", label: "כותרות לשני הכיוונים", text: "אין כיוון ברור, ובמצב כזה השוק נוטה להיות עצבני.", effects: NONE, headline: null, basis: "headlines" };
}

export function assetGroup(type: "crypto" | "equity" | "sector", ticker: string, sector?: string): AssetGroup {
  if (type === "crypto") return "crypto";
  const s = `${ticker} ${sector ?? ""}`;
  if (/DEFENSE|ביטחון|רחפנים/.test(s)) return "defense";
  if (/ENERGY|אנרגיה/.test(s)) return "energy";
  if (/CYBER|QUANTUM|סייבר|קוואנטום|חלל/.test(s)) return "tech";
  return "stocks";
}

export const GROUP_HE: Record<AssetGroup, string> = { crypto: "קריפטו", tech: "סייבר, קוואנטום וטכנולוגיה", defense: "ביטחון ורחפנים", energy: "אנרגיה", stocks: "מניות אחרות" };

/** Net push on each group from all the topics that have a clear direction. */
export function groupImpact(p: WorldPayload, group: AssetGroup): { helps: string[]; hurts: string[] } {
  const helps: string[] = [];
  const hurts: string[] = [];
  for (const t of p.topics) {
    const s = topicSignal(t, p.gauges);
    if (!s) continue;
    if (s.effects[group] > 0) helps.push(s.label);
    if (s.effects[group] < 0) hurts.push(s.label);
  }
  return { helps, hurts };
}
