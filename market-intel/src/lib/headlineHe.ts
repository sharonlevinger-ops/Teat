/**
 * Hebrew topic labels for English headlines, from a fixed dictionary of common phrases (no AI, free).
 * It does not translate the headline: it says what the headline is about, so it can be scanned in Hebrew.
 * Order matters: more specific topics first. At most 2 labels per headline.
 */

const TOPICS: Array<[RegExp, string]> = [
  [/\bwhy\b.*\b(stock|shares|price|crypto|bitcoin|token)\b/i, "הסבר לתנועה במחיר"],
  [/\bearnings\b|quarterly results|\bq[1-4]\b|\beps\b|\brevenue\b|\bguidance\b|\bbeats?\b.*estimates|\bmiss(es|ed)?\b.*estimates/i, "דוחות ותוצאות"],
  [/\bjoin(s|ed|ing|ning)?\b.{0,30}(\bs&p\b|nasdaq.?100|\brussell\b|\bindex\b)|\b(added|addition|entry|inclusion)\b.{0,20}(\bs&p\b|nasdaq.?100|\brussell\b)/i, "כניסה למדד מניות"],
  [/(?<!(quantum|network|protocol|security|mainnet|software|system)[\w -]{0,12})\bupgrades?d?\b|raises? (its |the )?(price )?target|\boutperform\b|\bbuy rating\b|\boverweight\b/i, "שדרוג של אנליסט"],
  [/\bdowngrades?d?\b|cuts? (its |the )?(price )?target|\bunderperform\b|\bsell rating\b|\bunderweight\b/i, "הורדת המלצה של אנליסט"],
  [/price target/i, "יעד מחיר של אנליסט"],
  [/\bacquir(e|es|ed|ing)\b|\bacquisition\b|\bmerger\b|\bbuyout\b|\btakeover\b/i, "רכישה או מיזוג"],
  [/\bipo\b|\bgoes public\b|\bdebut\b|\blisting\b/i, "הנפקה"],
  [/\betfs?\b/i, "קרן סל (ETF)"],
  [/\blawsuit\b|\bsues?d?\b|\bsec\b|\bregulat|\bprobe\b|\binvestigation\b|\bfined?\b|\bcourt\b/i, "רגולציה או משפט"],
  [/\bhack(ed|ers?)?\b|\bexploit\b|\bbreach\b|\boutage\b|\bvulnerabilit/i, "פריצה, פרצה או תקלה"],
  [/\bfed\b|\binterest rates?\b|\brate (cut|hike)s?\b|\binflation\b|\bcpi\b|\bjobs report\b|\bpowell\b/i, "ריבית ואינפלציה"],
  [/\bpartner(s|ship)?\b|\bcontract\b|\bdeal\b|\bagreement\b/i, "הסכם או שיתוף פעולה"],
  [/\blaunch(es|ed)?\b|\bunveils?\b|\bannounces?\b|\bintroduces?\b|\brelease[sd]?\b/i, "השקה או הכרזה"],
  [/\bdividend\b|\bbuyback\b|\brepurchase\b/i, "דיבידנד או רכישה עצמית"],
  [/\bwhales?\b|\btreasury\b.*\b(buy|bought|adds?)\b|\binstitutional\b|\binflows?\b/i, "כסף גדול נכנס"],
  [/\boutflows?\b|\bsell-?off\b|\bliquidat/i, "כסף יוצא או מכירות"],
  [/\bprediction\b|\bforecast\b|\boutlook\b|\bcould (reach|hit)\b|\bwill (reach|hit)\b/i, "תחזית"],
  [/\b(soar|surge|jump|rall(y|ies|ied)|spike|skyrocket|climb|gain|rise)s?(ed|ing)?\b|\brose\b|\ball-time high\b|\brecord high\b/i, "עלייה חדה"],
  [/\b(plunge|plummet|tumble|slump|sink|crash|drop|fall|slide|dive|decline)s?(ed|ing)?\b|\bfell\b|\bsank\b/i, "ירידה חדה"],
];

export function headlineTopicsHe(title: string, max = 2): string[] {
  const out: string[] = [];
  for (const [re, label] of TOPICS) {
    if (out.length >= max) break;
    if (re.test(title) && !out.includes(label)) out.push(label);
  }
  return out;
}

/** Topics that name an event, so they can explain a move. "Rises sharply" or "forecast" explain nothing. */
const EVENTS = new Set(["כניסה למדד מניות", "דוחות ותוצאות", "שדרוג של אנליסט", "הורדת המלצה של אנליסט", "רכישה או מיזוג", "הנפקה", "רגולציה או משפט", "פריצה, פרצה או תקלה", "הסכם או שיתוף פעולה"]);

/** The headline most likely to explain a move: the newest one about an event, or else simply the newest. */
export function reasonHeadline<T extends { title: string; published_at: string | null }>(items: T[]): T | null {
  const sorted = items
    .filter((h) => h.title && !isQuotePage(h.title) && !/podcast|price predictions?/i.test(h.title))
    .sort((a, b) => (Date.parse(b.published_at ?? "") || 0) - (Date.parse(a.published_at ?? "") || 0));
  return sorted.find((h) => headlineTopicsHe(h.title, 3).some((t) => EVENTS.has(t))) ?? sorted[0] ?? null;
}

/** Stock/crypto quote pages ("... Stock Price, News, Quote & History") that show up in news search but are not news. */
const QUOTE_PAGE = /stock price|price today|price chart|live price|\bquote\b|history & |\(\w+\.US\)\$|^\$?\w+(\.\w+)?\$?$/i;

/** Pages that are not news about the asset: a bare name and ticker, betting markets, "will it make you rich" pieces. */
const NOT_NEWS = /^[\w .&'-]+ \(\$?[A-Z0-9.]{2,6}\)$|prediction market|price range on|millionaire|if you('d| had)? invested|\bconvert\b|\bto (usd|eur|cad|gbp|inr)\b/i;

export function isQuotePage(title: string): boolean {
  const t = title.trim();
  return QUOTE_PAGE.test(t) || NOT_NEWS.test(t);
}
