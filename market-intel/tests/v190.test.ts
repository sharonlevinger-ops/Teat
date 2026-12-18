import { test } from "node:test";
import assert from "node:assert/strict";
import { sectorMove } from "../src/lib/alertRules.ts";
import { earningsIcs, foldLine } from "../src/lib/ics.ts";

test("sectorMove averages the stocks with a live price", () => {
  assert.equal(sectorMove([2, 4, null, 6]), 4);
});

test("sectorMove needs at least half the stocks", () => {
  assert.equal(sectorMove([5, null, null, null]), null);
  assert.equal(sectorMove([]), null);
});

test("foldLine keeps lines within 75 octets and never splits a Hebrew letter", () => {
  const line = "SUMMARY:" + "דוח כספי של חברה ".repeat(10);
  const folded = foldLine(line);
  const enc = new TextEncoder();
  for (const l of folded.split("\r\n")) assert.ok(enc.encode(l).length <= 75);
  assert.equal(folded.split("\r\n").map((l, i) => (i ? l.slice(1) : l)).join(""), line);
});

test("earningsIcs writes one all-day event per dated report and skips ETFs", () => {
  const ics = earningsIcs(
    [
      { ticker: "ESLT", name: "אלביט מערכות", next_date: "2027-03-15", date_basis: "vendor_estimate", time: "pre_market", eps_forecast: 2.1, last_report: null, applicable: true },
      { ticker: "ITA", name: "קרן סל", next_date: null, date_basis: "none", time: "unknown", eps_forecast: null, last_report: null, applicable: false },
      { ticker: "SPCX", name: "ספייס-X", next_date: null, date_basis: "none", time: "unknown", eps_forecast: null, last_report: null, applicable: true },
    ],
    new Date("2026-12-18T10:00:00Z"),
  );
  const unfolded = ics.replace(/\r\n /g, "");
  assert.equal((unfolded.match(/BEGIN:VEVENT/g) ?? []).length, 1);
  assert.match(unfolded, /DTSTART;VALUE=DATE:20270315/);
  assert.match(unfolded, /DTEND;VALUE=DATE:20270316/);
  assert.match(unfolded, /SUMMARY:דוח: אלביט מערכות \(ESLT\) - משוער/);
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
});
