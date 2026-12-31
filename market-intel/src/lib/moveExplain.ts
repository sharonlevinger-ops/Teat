import { formatPct } from "./format.ts";

/**
 * "למה זה זז היום?": possible reasons for today's move, from data the app already has (no AI, no new API).
 * Each check either applies or is left out; the strongest one becomes the short summary.
 * These are possible reasons by the numbers, not certainty.
 */

export interface MoveInput {
  type: "crypto" | "equity" | "sector";
  /** Today's move in %. */
  change: number | null;
  /** Usual daily move in % (from volatility). */
  usualPct: number | null;
  /** Market reference: Bitcoin for coins, the S&P 500 for Bitcoin, stocks and sectors. */
  ref: { label: string; change: number | null } | null;
  /** Average move for a 1% move of the reference. */
  beta: number | null;
  /** For a stock inside a watched sector: the other stocks' average move today. */
  sector?: { name: string; avg: number | null } | null;
  earnings?: "today" | "yesterday" | null;
  event?: { title: string; when: "today" | "yesterday" } | null;
  fearGreed?: { value: number; label: string } | null;
}

export type ReasonKind = "earnings" | "market" | "sector" | "own" | "event" | "mood" | "size";

export interface MoveReason {
  kind: ReasonKind;
  /** Full sentence for the asset page. */
  text: string;
  /** A few words for the home list. */
  short: string;
  weight: number;
}

export interface MoveExplanation {
  /** One line: the most likely reason. */
  summary: string;
  reasons: MoveReason[];
  unusual: boolean;
}

const abs = (v: number) => formatPct(Math.abs(v), 1).replace("+", "");
const verb = (v: number, he: "m" | "f" = "m") => (v > 0 ? (he === "f" ? "עלתה" : "עלה") : he === "f" ? "ירדה" : "ירד");

/** Minimum move (%) worth explaining at all. */
const MIN_MOVE = 0.5;

export function explainMove(i: MoveInput): MoveExplanation | null {
  const ch = i.change;
  if (ch === null || !Number.isFinite(ch) || Math.abs(ch) < MIN_MOVE) return null;
  const reasons: MoveReason[] = [];
  const dir = ch > 0 ? "up" : "down";
  const unusual = i.usualPct !== null && i.usualPct > 0 && Math.abs(ch) >= 2 * i.usualPct;

  if (i.earnings) {
    reasons.push({
      kind: "earnings",
      weight: 5,
      short: `דוח כספי ${i.earnings === "today" ? "היום" : "אתמול"}`,
      text: `החברה פרסמה דוח כספי ${i.earnings === "today" ? "היום" : "אתמול"}. סביב דוח המניה זזה בדרך כלל בחדות, לפי התוצאות והתחזית.`,
    });
  }

  // How much of the move the market alone explains: expected = beta × market move.
  const rc = i.ref?.change ?? null;
  if (i.ref && rc !== null && Number.isFinite(rc)) {
    const sameDir = Math.sign(rc) === Math.sign(ch);
    const expected = i.beta !== null ? i.beta * rc : null;
    // With no history of the asset, assume it moves like the market: a small market move cannot explain a big jump.
    const share = (i.beta ?? 1) * rc / ch;
    if (sameDir && Math.abs(rc) >= 0.3 && share >= 0.5) {
      reasons.push({
        kind: "market",
        weight: 4,
        short: `כל השוק ${dir === "up" ? "עלה" : "ירד"}`,
        text:
          `${i.ref.label} ${verb(rc)} היום ${abs(rc)}, ורוב התנועה כאן היא חלק מתנועת כל השוק.` +
          (i.beta !== null && expected !== null && i.beta > 0 ? ` הנכס נוטה לזוז פי ${i.beta.toFixed(1)} ${he("מ", i.ref.label)}, אז צפוי היה בערך ${formatPct(expected, 1)}.` : ""),
      });
    } else if (sameDir && share >= 0.2) {
      reasons.push({
        kind: "market",
        weight: 2,
        short: "חלק מתנועת השוק",
        text: `${i.ref.label} ${verb(rc)} ${abs(rc)}, וזה מסביר רק חלק מהתנועה. השאר כנראה קשור לנכס עצמו.`,
      });
    } else if (Math.abs(ch) >= Math.max(1, i.usualPct ?? 0)) {
      reasons.push({
        kind: "own",
        weight: 3,
        short: sameDir ? "זז יותר מהשוק" : "זז נגד השוק",
        text: sameDir
          ? `${i.ref.label} ${verb(rc)} ${abs(rc)}, אבל ${i.beta !== null ? "לפי ההתנהגות הרגילה של הנכס " : ""}זה מסביר רק חלק קטן מהתנועה שלו. כנראה יש סיבה שקשורה אליו עצמו, למשל חדשות.`
          : `${i.ref.label} ${verb(rc)} ${abs(rc)}, אבל הנכס זז בכיוון ההפוך. כנראה יש סיבה שקשורה אליו עצמו.`,
      });
    }
  }

  const sa = i.sector?.avg ?? null;
  if (i.sector && sa !== null && Math.sign(sa) === Math.sign(ch) && Math.abs(sa) >= 1 && Math.abs(sa) >= 0.5 * Math.abs(ch)) {
    reasons.push({
      kind: "sector",
      weight: 3.5,
      short: `כל תחום ${i.sector.name} ${dir === "up" ? "עלה" : "ירד"}`,
      text: `שאר המניות בתחום ${i.sector.name} ${dir === "up" ? "עלו" : "ירדו"} היום בממוצע ${abs(sa)}. כשכל התחום זז יחד, הסיבה בדרך כלל משותפת: חדשות על התחום, חוזים גדולים או מצב השוק.`,
    });
  }

  if (i.event) {
    reasons.push({
      kind: "event",
      weight: 3,
      short: i.event.title,
      text: `${i.event.when === "today" ? "היום" : "אתמול"} היה אירוע גדול: ${i.event.title}. אירוע כזה מזיז את כל השוק, מניות וקריפטו.`,
    });
  }

  if (i.type === "crypto" && i.fearGreed && (i.fearGreed.value <= 25 || i.fearGreed.value >= 75)) {
    reasons.push({
      kind: "mood",
      weight: 1,
      short: `מצב רוח: ${i.fearGreed.label}`,
      text: `מצב הרוח בשוק הקריפטו: ${i.fearGreed.label} (${i.fearGreed.value} מתוך 100). במצב קיצוני כזה תנועות חדות נפוצות יותר.`,
    });
  }

  if (i.usualPct !== null && i.usualPct > 0) {
    reasons.push(
      unusual
        ? {
            kind: "size",
            weight: 0,
            short: "תנועה חריגה",
            text: `זו תנועה חריגה: פי ${(Math.abs(ch) / i.usualPct).toFixed(1)} מיום רגיל (ביום רגיל הנכס זז כ-${i.usualPct.toFixed(1)}%).`,
          }
        : {
            kind: "size",
            weight: 0,
            short: Math.abs(ch) >= 1.3 * i.usualPct ? "תנועה גדולה מהרגיל" : "תנועה רגילה",
            text: `${Math.abs(ch) >= 1.3 * i.usualPct ? "תנועה גדולה מהרגיל, אבל עדיין לא חריגה" : "זו תנועה רגילה לנכס הזה"}: ביום רגיל הוא זז כ-${i.usualPct.toFixed(1)}%, למעלה או למטה.`,
          },
    );
  }

  reasons.sort((a, b) => b.weight - a.weight);
  const top = reasons.find((r) => r.kind !== "size" && r.kind !== "mood");
  return {
    summary: top ? top.short : unusual ? "לא נמצאה סיבה ברורה בנתונים" : "תנועה רגילה, בלי סיבה מיוחדת",
    reasons,
    unusual,
  };
}

/** Hebrew prefix letter before a name: "כשביטקוין" but "כש-S&P 500". */
export const he = (prefix: string, label: string) => (/^[A-Za-z0-9]/.test(label) ? `${prefix}-${label}` : `${prefix}${label}`);

/** "כשביטקוין זז 1%, X זז בממוצע 1.6%" — plain description of the asset's usual behavior. */
export function behaviorLineHe(name: string, refLabel: string, beta: number, correlation: number, usualPct: number | null): string {
  const usual = usualPct ? ` ביום רגיל הוא זז כ-${usualPct.toFixed(1)}%.` : "";
  // With a weak link the average says little: say so instead of quoting a near-zero number.
  if (Math.abs(correlation) < 0.3) return `התנועה של ${name} כמעט לא קשורה ל${he("", refLabel)}: הוא זז בעיקר מסיבות משלו.${usual}`;
  const b = Math.abs(beta);
  const rel =
    beta < 0
      ? `בדרך כלל זז דווקא הפוך ${he("מ", refLabel)}`
      : b >= 1.2
        ? `זז בדרך כלל יותר חזק ${he("מ", refLabel)}`
        : b <= 0.8
          ? `זז בדרך כלל פחות ${he("מ", refLabel)}`
          : `זז בדרך כלל בערך כמו ${refLabel}`;
  return `${he("כש", refLabel)} זז 1%, ${name} זז בממוצע ${beta.toFixed(1)}%, כלומר ${rel}.${usual}`;
}

/** Evening push text from today's moves (each already with a short reason). */
export function eveningBody(
  movers: Array<{ name: string; change: number; reason: string | null }>,
  crypto: { up: number; total: number },
  spx: number | null,
): string {
  const sorted = [...movers].sort((a, b) => b.change - a.change);
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];
  const part = (m: { name: string; change: number; reason: string | null }) => `${m.name} ${formatPct(m.change, 1)}${m.reason ? ` (${m.reason})` : ""}`;
  const out: string[] = [];
  if (best && best.change > 0) out.push(`הכי עלה: ${part(best)}.`);
  if (worst && worst.change < 0) out.push(`הכי ירד: ${part(worst)}.`);
  const tail: string[] = [];
  if (crypto.total) tail.push(`קריפטו: ${crypto.up} מתוך ${crypto.total} עלו`);
  if (spx !== null) tail.push(`S&P 500 ${formatPct(spx, 1)}`);
  if (tail.length) out.push(`${tail.join(" · ")}.`);
  return out.join(" ") || "היום היה יום שקט ברשימה שלך.";
}


/** Push text on the morning of a macro event. */
export function eventWarningBody(kind: "fomc" | "cpi" | "jobs", timeIsrael: string): string {
  return kind === "fomc"
    ? `היום ב-${timeIsrael} הבנק המרכזי של ארה"ב מחליט על הריבית. בשעות שאחרי צפויות תנועות חדות במניות ובקריפטו.`
    : `היום ב-${timeIsrael} ${kind === "jobs" ? "יתפרסם דוח התעסוקה" : "יתפרסמו נתוני האינפלציה"} בארה"ב. בשעות שאחרי צפויות תנועות חדות במניות ובקריפטו.`;
}
