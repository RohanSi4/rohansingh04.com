import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { summarizePlanDayText } from "./plan-summary";

const mjs = readFileSync(
  path.join(process.cwd(), "scripts", "sync-running-data.mjs"),
  "utf8",
);

const CORPUS = [
  "Easy 4mi ≤145, 10:45-11:30/mi outdoors + SWIM 35-40min, TECHNIQUE ONLY, no hard sets — target 14 strokes per 25yd",
  "Rest from running + UPPER #2 — deliberately the one day with NO swim: upper lifting and swimming stack on the same joint",
  "Easy 5mi ≤150 + 4×20s strides (flat, relaxed) + UPPER #1",
  "LR 13mi easy, OUTDOORS, ROLLING BY 7:00AM + LOWER #2 in the evening",
  "CHANGED (fatigue valve): run + strides + UPPER #2 skipped; easy social pickleball and hoops",
  "6mi total — 4×1000m at 4:28 per rep. TREADMILL, evening + UPPER #1 after",
  "Rest — complete recovery",
  "Easy 6mi + LOWER #1 + optional walk or golf if it happens",
];

const BIKE_CASES = [
  ["bike ride", "bike ride"],
  ["Swim. No run. 30s rest between laps.", "swim"],
  ["swim + bike ride", "swim + bike ride"],
  ["optional swim + bike ride", "optional swim + bike ride"],
  ["run + optional upper body lift", "run + optional upper body lift"],
  ["7 mile long run + optional easy spin", "7 mile long run + optional bike ride"],
  ["Swim + optional bike ride", "swim + optional bike ride"],
  ["3mi + swim. No basketball today.", "3 mile run + swim"],
  ["Trainer ride — 40 min easy Zone 2 spin", "bike ride"],
  ["3 mile run + optional bike ride", "3 mile run + optional bike ride"],
  ["rest + optional bike ride", "rest + optional bike ride"],
  ["Easy 4mi in the Ride 18s", "4 mile run"],
  ["Rest. No bike ride today.", "rest"],
  ["Trainer ride skipped", "rest"],
];

describe("the shared public plan summary", () => {
  it("stays the same when the website reads a compact exported plan again", () => {
    for (const line of CORPUS) {
      const exported = summarizePlanDayText(line);
      expect(summarizePlanDayText(exported), line).toBe(exported);
    }
  });

  it("keeps the right tasks and optionality on multisport days", () => {
    expect(mjs).toContain("summarizePlanDayText(day.text)");
    for (const [line, expected] of BIKE_CASES) {
      expect(summarizePlanDayText(line), line).toBe(expected);
    }
  });
});

// ─── The bridge window must match on both sides of the wire ──────────────────
// When next week's plan is written before that week begins, the coach BRIDGES the
// remaining days of the current week so the app still has a card for today. Both
// copies clipped anything before weekStart, so on 2026-08-09 the Aug 10-16 plan
// published with no Aug 9 entry and his phone showed nothing for today. Fixing one
// copy alone changes nothing: the script clips before POSTing and lib/running.ts
// clips again on read, so the stricter of the two always wins.
describe("plan bridge window", () => {
  it("is the same constant in the exporter script and lib/running.ts", async () => {
    const { MAX_PLAN_BRIDGE_DAYS } = await import("./running");
    const scriptValue = mjs.match(/MAX_BRIDGE_DAYS\s*=\s*(\d+)/)?.[1];
    expect(scriptValue, "the exporter must define MAX_BRIDGE_DAYS").toBeDefined();
    expect(Number(scriptValue)).toBe(MAX_PLAN_BRIDGE_DAYS);
  });

  it("neither copy still hard-clips at weekStart", () => {
    expect(mjs).not.toMatch(/day\.date\s*<\s*plan\.weekStart/);
  });

  it("keeps a bridged day and still drops a genuinely stale one", async () => {
    const { getPlanWeekDays } = await import("./running");
    const day = (date: string) => ({ date, dayLabel: date, text: "Easy 4mi", isKeyDay: false, details: [] });
    const days = getPlanWeekDays({
      heading: "Weekly fitness plan",
      weekStart: "2026-08-10",
      weekEnd: "2026-08-16",
      prescribedMiles: 38,
      days: [day("2026-07-01"), day("2026-08-09"), day("2026-08-10"), day("2026-08-17")],
    });
    const dates = days.map((d) => d.date);
    expect(dates).toContain("2026-08-09");  // the bridge
    expect(dates).not.toContain("2026-07-01"); // stale
    expect(dates).not.toContain("2026-08-17"); // past weekEnd
  });
});
