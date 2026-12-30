import type { AssetIntelPayload } from "@/types/assetIntel";
import type { CompanyPayload } from "@/types/company";
import { companyMetrics } from "./metrics.ts";
import { cryptoFlags, healthReport, redFlags } from "./analysis.ts";

/** "שור מול דוב": the best argument of each side per topic, from the same data, and a neutral summary. */
export interface DebateRound {
  topic: string;
  bull: string;
  bear: string;
  /** Whom the numbers favor on this topic: 1 bull, -1 bear, 0 neither. */
  lean: -1 | 0 | 1;
}
export interface Debate {
  rounds: DebateRound[];
  judge: string;
  change_mind: string[];
}

const n0 = (v: number) => Math.abs(v).toFixed(0);

export function buildDebate(d: AssetIntelPayload, c: CompanyPayload | null): Debate {
  const rounds: DebateRound[] = [];
  const change_mind: string[] = [];
  const add = (topic: string, bull: string, bear: string, lean: DebateRound["lean"]) => rounds.push({ topic, bull, bear, lean });
  const m = companyMetrics(c?.financials);
  const f = d.fundamentals;

  if (d.asset_type === "equity") {
    const g = m?.revenue_growth ?? f?.revenue_growth_yoy_pct ?? null;
    if (g !== null) {
      const slowing = m?.quarter_growth != null && m.prev_quarter_growth != null && m.quarter_growth < m.prev_quarter_growth - 2;
      add(
        "הכנסות",
        g >= 0 ? `ההכנסות צמחו ב-${n0(g)}% בשנה.${!slowing && m?.quarter_growth != null ? ` ברבעון האחרון: ${m.quarter_growth.toFixed(0)}%.` : ""}` : "הירידה בהכנסות יכולה להיות זמנית, והשוק כבר יודע עליה.",
        g < 0 ? `ההכנסות ירדו ב-${n0(g)}% בשנה.` : slowing ? `הצמיחה מאטה: ${m!.prev_quarter_growth!.toFixed(0)}% ברבעון הקודם, ${m!.quarter_growth!.toFixed(0)}% עכשיו.` : g >= 25 ? "קשה לשמור על קצב כזה לאורך שנים, וכל האטה תאכזב." : "הצמיחה לא מהירה, ולכן נדרש שיפור ברווחיות.",
        g >= 15 && !slowing ? 1 : g < 3 || (slowing && g < 15) ? -1 : 0,
      );
      change_mind.push("שינוי בקצב הצמיחה בדוח הבא");
    }
    const om = m?.operating_margin ?? null;
    if (om !== null) {
      const omc = m!.operating_margin_change;
      add(
        "רווחיות",
        om >= 0 ? `מכל 100$ הכנסות נשארים ${n0(om)}$ רווח תפעולי.${omc !== null && omc > 1 ? " והמצב משתפר." : ""}` : omc !== null && omc > 0 ? "עדיין מפסידה, אבל ההפסד ביחס להכנסות מצטמצם." : "החברה משקיעה עכשיו כדי לגדול.",
        om < 0 ? `מפסידה ${n0(om)}$ על כל 100$ הכנסות.` : omc !== null && omc < -1 ? `שולי הרווח ירדו ב-${n0(omc)} נקודות בשנה.` : "תחרות או עליית עלויות יכולות לשחוק את הרווח.",
        om >= 12 ? 1 : om < 0 ? -1 : 0,
      );
    }
    const pe = d.valuation.pe_trailing;
    const ps = d.valuation.ps_ratio;
    if ((pe !== null && pe > 0) || ps !== null) {
      // A profit that did not come from the business itself makes the P/E meaningless.
      const usePe = pe !== null && pe > 0 && !(om !== null && om < 0 && ps !== null);
      const rich = usePe ? pe! > 45 : ps! > 15;
      const cheap = usePe ? pe! < 18 : ps! < 3;
      add(
        "תמחור",
        cheap ? `המחיר לא גבוה: ${usePe ? `מכפיל רווח ${pe!.toFixed(0)}` : `מכפיל מכירות ${ps!.toFixed(1)}`}.` : g !== null && g >= 20 ? "משלמים יותר על חברה שצומחת מהר, ואם הצמיחה תימשך המכפיל יירד." : "מחיר גבוה יכול לשקף איכות ויציבות.",
        rich ? `${usePe ? `מכפיל רווח ${pe!.toFixed(0)}` : `השווי הוא פי ${ps!.toFixed(0)} מההכנסות`}: הרבה הצלחה כבר בתוך המחיר.` : cheap ? "מחיר נמוך הוא לפעמים סימן שהשוק מצפה להרעה." : "המחיר לא זול, אז אין הרבה מרווח לטעויות.",
        rich ? -1 : cheap ? 1 : 0,
      );
      change_mind.push(rich ? "ירידה במחיר בלי הרעה בעסק" : "פער בין המחיר לרווחים");
    }
    const h = c ? healthReport(c) : null;
    if (h && h.verdict !== "unknown") {
      const burns = m?.fcf != null && m.fcf < 0;
      add(
        "חוסן פיננסי",
        burns ? (m?.net_cash != null && m.net_cash > 0 ? "יש יותר מזומן והשקעות מחוב, וזה נותן זמן." : "גיוס כסף בתנאים טובים יכול לפתור את זה.") : h.verdict === "weak" ? "יש זמן להקטין את החוב אם העסק ישתפר." : h.funding_he,
        burns || h.verdict === "weak" ? h.funding_he : h.rows.find((r) => r.level === "bad") ? `נקודה חלשה: ${h.rows.find((r) => r.level === "bad")!.label}.` : "קופה מלאה לא מבטיחה שהכסף יושקע טוב.",
        h.verdict === "strong" ? 1 : h.verdict === "weak" ? -1 : 0,
      );
    }
    const comp = d.profile.moat_notes;
    if (comp && !comp.startsWith("נכס שהוספת")) {
      const fund = comp.startsWith("קרן ש");
      add(fund ? "פיזור" : "תחרות", comp, fund ? "כשכל התחום יורד, גם הקרן יורדת, ויש דמי ניהול." : "מתחרות גדולות יכולות להוריד מחירים או לחקות את המוצר.", 0);
    }
    const flags = c?.applicable ? redFlags(c, d) : null;
    if (flags?.score != null) {
      const top = flags.flags[0];
      add("הסיכון הגדול", top ? (top.severity <= 4 ? `הסימן הבולט הוא רק "${top.title}", וזה סימן מתון.` : "הסיכון ידוע, וייתכן שכבר נמצא במחיר.") : "לא נמצאו סימני אזהרה במה שנבדק.", top ? top.issue : "חלק מהסיכונים לא מופיעים במספרים, למשל תלות בלקוח גדול.", flags.score >= 6 ? -1 : flags.score <= 2 ? 1 : 0);
    }
  } else {
    const fl = d.asset_type === "crypto" ? cryptoFlags(d) : null;
    if (d.asset_type === "crypto") {
      const o = d.onchain_market;
      const share = o?.fdv && d.profile.market_cap ? (d.profile.market_cap / o.fdv) * 100 : null;
      if (share !== null) add("היצע", share >= 90 ? `${n0(share)}% מהמטבעות כבר בשוק, אז אין הרבה היצע חדש.` : "שחרור מטבעות ידוע מראש, והשוק יכול להיערך אליו.", share < 90 ? `רק ${n0(share)}% מהמטבעות בשוק. השאר ילחצו על המחיר.` : "היצע מוגבל לא עוזר אם אין ביקוש.", share >= 90 ? 1 : share < 60 ? -1 : 0);
      if (d.profile.moat_notes && !d.profile.moat_notes.startsWith("נכס שהוספת")) add("שימוש ותחרות", d.profile.moat_notes, "רשתות מתחרות יכולות למשוך את המשתמשים, והמחיר לא תמיד קשור לשימוש.", 0);
    }
    if (fl?.flags[0]) add("הסיכון הגדול", "הסיכון ידוע, וייתכן שכבר נמצא במחיר.", fl.flags[0].issue, (fl.score ?? 0) >= 6 ? -1 : 0);
    change_mind.push("שינוי בריבית בארה\"ב או במצב הרוח בשוק");
  }

  const t = d.technicals;
  const s = d.execution_plan.overall_score;
  add(
    "מגמת המחיר",
    s > 55 ? `ציון המומנטום ${s} מתוך 100, והקונים חזקים יותר.` : s >= 45 ? `ציון המומנטום ${s} מתוך 100: אין כיוון ברור, ופריצה למעלה אפשרית.` : t.rsi_14 !== null && t.rsi_14 < 35 ? "המחיר ירד מהר, ולפעמים יש אחרי זה תיקון למעלה." : t.support_levels[0] ? "המחיר מעל אזור שבו קונים נכנסו בעבר." : "מגמות יורדות מסתיימות בסוף.",
    s < 45 ? `ציון המומנטום ${s} מתוך 100, והמוכרים חזקים יותר.` : t.rsi_14 !== null && t.rsi_14 > 68 ? "המחיר עלה מהר מאוד, וזה מגדיל סיכוי לירידה זמנית." : "מומנטום יכול להתהפך מהר.",
    s >= 60 ? 1 : s <= 40 ? -1 : 0,
  );
  if (t.support_levels[0]) change_mind.push("שבירה של הרצפה הקרובה");

  const bull = rounds.filter((r) => r.lean === 1).map((r) => r.topic);
  const bear = rounds.filter((r) => r.lean === -1).map((r) => r.topic);
  const part = (who: string, list: string[]) => (list.length ? `המספרים תומכים יותר ב${who} בנושאים: ${list.join(", ")}.` : `אין נושא שבו המספרים תומכים בבירור ב${who}.`);
  const judge = `${part("שור", bull)} ${part("דוב", bear)} ${bull.length && bear.length ? "השאלה היא מה חשוב לך יותר ולאיזה טווח זמן." : "גם כשרוב הנתונים בצד אחד, המחיר כבר עשוי לשקף אותם."} זה סיכום של הטיעונים, לא המלצה.`;
  return { rounds, judge, change_mind: [...new Set(change_mind)].slice(0, 4) };
}
