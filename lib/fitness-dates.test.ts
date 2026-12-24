import { describe, expect, it } from "vitest";
import { fitnessDate, fitnessTimeZone, formatSyncTime, isCalendarDay, isTimestamp } from "./fitness-dates.mjs";
import { syncStatusLabel } from "../app/fitness/SyncStatus";

describe("fitness dates", () => {
  it("puts an evening workout in New York on its local day, not the UTC day", () => {
    expect(fitnessDate(new Date("2026-12-14T02:23:11Z"))).toBe("2026-12-13");
    expect(fitnessDate(new Date("2026-12-14T05:00:00Z"))).toBe("2026-12-14");
  });

  it("uses Pacific time only during the summer stint", () => {
    expect(fitnessTimeZone(new Date("2026-05-01T12:00:00Z"))).toBe("America/New_York");
    expect(fitnessTimeZone(new Date("2026-07-12T12:00:00Z"))).toBe("America/Los_Angeles");
    expect(fitnessTimeZone(new Date("2026-08-30T12:00:00Z"))).toBe("America/New_York");
  });

  it("follows a trip abroad from landing to the flight home", () => {
    expect(fitnessDate(new Date("2027-01-27T20:00:00Z"))).toBe("2027-01-27");
    expect(fitnessDate(new Date("2027-02-01T20:00:00Z"))).toBe("2027-02-02");
    expect(fitnessTimeZone(new Date("2027-02-08T23:00:00Z"))).toBe("America/New_York");
  });

  it("accepts real calendar days and ISO instants only", () => {
    expect(isCalendarDay("2026-02-28")).toBe(true);
    expect(isCalendarDay("2026-02-30")).toBe(false);
    expect(isTimestamp("2026-12-14T02:22:23Z")).toBe(true);
    expect(isTimestamp("2026-12-14T02:22:23.123-05:00")).toBe(true);
    expect(isTimestamp("2026-12-14")).toBe(false);
    expect(isTimestamp("Dec 14 2026")).toBe(false);
  });

  it("formats sync times in the athlete's zone", () => {
    expect(formatSyncTime("2026-12-14T02:22:23Z")).toBe("Dec 13, 9:22 PM");
    expect(formatSyncTime("not a time")).toBeNull();
  });
});

describe("sync status", () => {
  const published = "2026-12-14T02:23:11Z";
  const at = (iso: string) => Date.parse(iso);

  it("says how long ago a recent publish was", () => {
    expect(syncStatusLabel(published, at("2026-12-14T02:40:00Z"))).toMatchObject({ tone: "fresh", label: "updated 16 min ago" });
    expect(syncStatusLabel(published, at("2026-12-14T14:30:00Z"))).toMatchObject({ tone: "recent", label: "updated 12h ago" });
  });

  it("names the local day of an old publish and marks it delayed", () => {
    // 02:23 UTC on Dec 14 is the evening of Dec 13 in New York.
    expect(syncStatusLabel(published, at("2026-12-16T12:00:00Z"))).toMatchObject({
      tone: "delayed",
      label: "last updated Dec 13",
      exact: "Dec 13, 9:23 PM",
    });
  });

  it("does not invent a time for a bad timestamp", () => {
    expect(syncStatusLabel("garbage")).toMatchObject({ label: "sync time unknown", exact: null });
  });
});
