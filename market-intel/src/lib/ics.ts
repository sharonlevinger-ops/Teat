import type { EarningsInfo } from "@/types/assetIntel";

/**
 * iCalendar (RFC 5545) feed of upcoming earnings, for subscribing from the iPhone Calendar app.
 * One all-day event per report. Pure function (no server imports) so it can be unit-tested.
 */

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Folds a content line at 75 octets without splitting a UTF-8 character (continuation lines start with a space). */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  const parts: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    const limit = parts.length === 0 ? 75 : 74; // continuation lines lose one octet to the leading space
    if (bytes + b > limit) {
      parts.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += b;
  }
  parts.push(cur);
  return parts.join("\r\n ");
}

const ymd = (iso: string) => iso.replace(/-/g, "");
const nextDay = (iso: string) => new Date(Date.parse(`${iso}T12:00:00Z`) + 86400_000).toISOString().slice(0, 10);
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

const TIME_HE: Record<string, string> = { pre_market: "לפני פתיחת המסחר", after_hours: "אחרי סגירת המסחר" };

export function earningsIcs(items: EarningsInfo[], now = new Date()): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//market-intel//earnings//HE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc("דוחות כספיים (מעקב שוק)")}`,
    "X-WR-TIMEZONE:Asia/Jerusalem",
    "REFRESH-INTERVAL;VALUE=DURATION:PT12H",
    "X-PUBLISHED-TTL:PT12H",
  ];
  for (const e of items) {
    if (!e.applicable || !e.next_date || !/^\d{4}-\d{2}-\d{2}$/.test(e.next_date)) continue;
    const estimated = e.date_basis === "projected" || e.date_basis === "vendor_estimate";
    const name = e.name ?? e.ticker;
    const when = TIME_HE[e.time] ?? "";
    const desc = [
      when ? `מועד: ${when} (שעון ארה"ב).` : "",
      estimated ? "התאריך משוער ועשוי להשתנות." : "",
      e.eps_forecast !== null ? `תחזית רווח למניה: ${e.eps_forecast}` : "",
      "סביב דוח המחיר זז בדרך כלל בחדות.",
    ]
      .filter(Boolean)
      .join("\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.ticker}-${e.next_date}@market-intel`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART;VALUE=DATE:${ymd(e.next_date)}`,
      `DTEND;VALUE=DATE:${ymd(nextDay(e.next_date))}`,
      `SUMMARY:${esc(`דוח: ${name} (${e.ticker})${estimated ? " - משוער" : ""}`)}`,
      `DESCRIPTION:${esc(desc)}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
