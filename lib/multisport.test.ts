import { describe, expect, it } from "vitest";
import {
  crossTrainingWeek,
  isPublicLoad,
  sportMetrics,
  validCrossTraining,
  validLoadHistory,
  validSportMetrics,
} from "./multisport.mjs";
import { sanitizePlanDetails } from "./plan-summary.mjs";
import { getStaticRunningDashboard, mergeLiveHealth } from "./running";

describe("public training data", () => {
  it("keeps timed lengths separate from time at the wall", () => {
    const swim = {
      type: "Swim", distance: 1188.72, moving_time: 4453,
      swim: { unit: "yd", distance: 1300, pacePer100Sec: 141, longestContinuous: 250, swimStroke: "unknown" },
    };
    expect(JSON.parse(JSON.stringify(sportMetrics(swim)))).toEqual({
      swim: { unit: "yd", distance: 1300, pacePer100Sec: 141, continuous: 250 },
    });
    expect(sportMetrics({ ...swim, swim: undefined }).swim?.pacePer100Sec).toBeUndefined();
    expect(crossTrainingWeek([swim])).toMatchObject({ swims: 1, swimYards: 1300, swimMinutes: 74 });
  });

  it("publishes numeric power and cadence only on rides", () => {
    const ride = {
      type: "Ride", trainer: true, distance: 10399.55, moving_time: 1311,
      average_watts: 146, weighted_average_watts: 154, average_cadence: 83,
      fitSource: "zwift", start_latlng: [], sourceFile: "private", description: "private",
    };
    const metrics = sportMetrics(ride);
    expect(metrics).toEqual({ ride: { indoor: true, watts: 146, normalizedWatts: 154, rpm: 83 } });
    expect(validSportMetrics({ sport: "Ride", ...metrics })).toBe(true);
    expect(validSportMetrics({ sport: "Ride", ride: { ...metrics.ride, notes: "private" } })).toBe(false);
    expect(validSportMetrics({ sport: "Ride", ...metrics, sourceFile: "private" })).toBe(false);
    expect(validSportMetrics({ sport: "Run", ...metrics })).toBe(false);
    const week = crossTrainingWeek([ride]);
    expect(week).toMatchObject({ rides: 1, rideMiles: 6.46, rideMinutes: 22 });
    expect(validCrossTraining({ crossTraining: week })).toBe(true);
    expect(validCrossTraining({ crossTraining: { ...week, notes: "private" } })).toBe(false);
  });

  it("accepts a signed morning balance and rejects private or contradictory load fields", () => {
    const load = { date: "2026-12-13", tss7d: 265, ctl: 30.7, atl: 34.2, tsb: -0.3, scored: 7, total: 8 };
    expect(isPublicLoad(load)).toBe(true);
    expect(isPublicLoad({ ...load, hrv: 1 })).toBe(false);
    expect(isPublicLoad({ ...load, total: 1 })).toBe(false);
    expect(isPublicLoad(null)).toBe(false);
    expect(sanitizePlanDetails(["Ride 45 minutes in Zone 2.", "Optional ride 30 minutes.", "RDL 3 x 8", "Weight 150 lb"]))
      .toEqual(["Ride 45 minutes in Zone 2.", "Optional ride 30 minutes."]);
  });

  it("preserves FIT metrics when a live feed repeats the ride", () => {
    const { health } = getStaticRunningDashboard();
    const ride = {
      date: "2026-12-12", name: "Ride", sport: "Ride", distanceMi: 6.46, movingMins: 22,
      ride: { watts: 146, indoor: true },
    };
    const archive = { ...health, lastActivity: ride, recentActivities: [ride] };
    const live = { ...health, recentActivities: [{ ...ride, ride: undefined }] };
    expect(mergeLiveHealth(archive, live).recentActivities).toEqual([ride]);
  });

  it("checks load dates, privacy and consistency with the current chart endpoint", () => {
    const today = { date: "2026-12-13", tss: 60.4, ctl: 30.7, atl: 34.2, tsb: -0.3, scored: 1, total: 1 };
    const summary = { date: today.date, ctl: today.ctl, atl: today.atl, tsb: today.tsb, tss7d: 265, scored: 7, total: 8 };
    expect(validLoadHistory([today], summary)).toBe(true);
    expect(validLoadHistory([today, today], summary)).toBe(false);
    expect(validLoadHistory([{ ...today, hrv: 1 }], summary)).toBe(false);
    expect(validLoadHistory([{ ...today, ctl: 42 }], summary)).toBe(false);
  });
});
