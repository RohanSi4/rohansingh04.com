import { execFileSync, spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getStaticRunningDashboard, type PublicTrainingPlan, type RunningDashboard } from "./running";
import {
  commitRunningDashboard,
  keepStoredPlan,
  mergeDashboard,
  RUNNING_DASHBOARD_KEY,
  type DashboardStorage,
} from "./running-storage";

function plan(weekStart: string | null, publishedAt?: string): PublicTrainingPlan {
  return {
    heading: "Weekly fitness plan",
    weekStart,
    weekEnd: null,
    prescribedMiles: 20,
    days: [{ date: weekStart ?? "2026-12-14", dayLabel: "Mon", text: "rest", isKeyDay: false }],
    ...(publishedAt ? { publishedAt } : {}),
  };
}

function dashboard(generatedAt: string, trainingPlan: PublicTrainingPlan | null): RunningDashboard {
  return { ...getStaticRunningDashboard(), generatedAt, trainingPlan };
}

describe("live plan ordering", () => {
  it("keeps a later week over an earlier one", () => {
    expect(keepStoredPlan(plan("2026-07-13"), plan("2026-12-14"))).toBe(true);
    expect(keepStoredPlan(plan("2026-12-21"), plan("2026-12-14"))).toBe(false);
  });

  it("keeps the live plan when a publish carries none", () => {
    expect(keepStoredPlan(null, plan("2026-12-14"))).toBe(true);
    expect(keepStoredPlan(undefined, null)).toBe(false);
  });

  it("orders the same week by publish time, treating an unstamped copy as older", () => {
    const live = plan("2026-12-14", "2026-12-14T02:00:00Z");
    expect(keepStoredPlan(plan("2026-12-14", "2026-12-15T02:00:00Z"), live)).toBe(false);
    expect(keepStoredPlan(plan("2026-12-14", "2026-12-13T02:00:00Z"), live)).toBe(true);
    expect(keepStoredPlan(plan("2026-12-14"), live)).toBe(true);
    // Before stamps existed every same-week publish replaced the last one.
    expect(keepStoredPlan(plan("2026-12-14"), plan("2026-12-14"))).toBe(false);
  });

  it("refuses an older snapshot and otherwise keeps fresh data with the newer plan", () => {
    const live = dashboard("2026-12-14T02:00:00Z", plan("2026-12-14", "2026-12-14T02:00:00Z"));
    expect(mergeDashboard(dashboard("2026-12-13T02:00:00Z", plan("2026-12-21")), live))
      .toEqual({ status: "stale", storedGeneratedAt: "2026-12-14T02:00:00Z" });

    const standalone = dashboard("2026-12-15T02:00:00Z", plan("2026-07-13"));
    const result = mergeDashboard(standalone, live);
    expect(result).toMatchObject({ status: "stored", plan: "kept-newer" });
    if (result.status !== "stored") throw new Error("unreachable");
    expect(result.dashboard.generatedAt).toBe("2026-12-15T02:00:00Z");
    expect(result.dashboard.trainingPlan).toEqual(live.trainingPlan);

    expect(mergeDashboard(standalone, null)).toMatchObject({ status: "stored", plan: "updated" });
  });
});

const hasRedis = spawnSync("redis-server", ["--version"]).status === 0;
if (process.env.CI && !hasRedis) throw new Error("Redis is required for dashboard storage integration tests in CI");

describe.skipIf(!hasRedis)("dashboard storage against isolated Redis", () => {
  let directory: string;
  let socket: string;
  let server: ChildProcess;
  const command = (...args: string[]) => execFileSync("redis-cli", ["-s", socket, "--raw", ...args], { encoding: "utf8", maxBuffer: 16_000_000, stdio: ["pipe", "pipe", "pipe"] }).trim();
  const storage: DashboardStorage = {
    async get<T>(key: string) { const raw = command("GET", key); return raw ? JSON.parse(raw) as T : null; },
    async eval(script, keys, args) { return Number(command("EVAL", script, String(keys.length), ...keys, ...args)); },
  };
  const stored = () => JSON.parse(command("GET", RUNNING_DASHBOARD_KEY)) as RunningDashboard;

  beforeAll(async () => {
    directory = mkdtempSync(join(tmpdir(), "dashboard-redis-"));
    socket = join(directory, "redis.sock");
    server = spawn("redis-server", ["--port", "0", "--unixsocket", socket, "--save", "", "--appendonly", "no"], { stdio: "ignore" });
    for (let attempt = 0; attempt < 100; attempt++) {
      try { if (command("PING") === "PONG") return; } catch { /* wait for our isolated socket */ }
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    throw new Error("Isolated Redis did not start");
  });
  beforeEach(() => { command("FLUSHDB"); });
  afterAll(async () => {
    if (server && server.exitCode === null) {
      await new Promise<void>(resolve => { server.once("exit", () => resolve()); server.kill("SIGTERM"); });
    }
    if (directory) rmSync(directory, { recursive: true, force: true });
  });

  it("stores fresh data but keeps the newer live plan, then refuses a replay", async () => {
    const live = dashboard("2026-12-14T02:00:00Z", plan("2026-12-14", "2026-12-14T02:00:00Z"));
    expect(await commitRunningDashboard(storage, live)).toMatchObject({ status: "stored", plan: "updated" });

    const standalone = dashboard("2026-12-15T02:00:00Z", plan("2026-07-13"));
    expect(await commitRunningDashboard(storage, standalone)).toMatchObject({ plan: "kept-newer" });
    expect(stored().generatedAt).toBe("2026-12-15T02:00:00Z");
    expect(stored().trainingPlan?.weekStart).toBe("2026-12-14");

    expect(await commitRunningDashboard(storage, live)).toMatchObject({ status: "stale" });
    expect(stored().generatedAt).toBe("2026-12-15T02:00:00Z");
  });

  it("re-reads when another publisher commits between the read and the write", async () => {
    command("SET", RUNNING_DASHBOARD_KEY, JSON.stringify(dashboard("2026-12-14T02:00:00Z", plan("2026-12-14"))));
    let raced = false;
    const racing: DashboardStorage = {
      get: storage.get,
      async eval(script, keys, args) {
        if (!raced) {
          raced = true;
          command("SET", RUNNING_DASHBOARD_KEY, JSON.stringify(dashboard("2026-12-16T02:00:00Z", plan("2026-12-21"))));
        }
        return storage.eval(script, keys, args);
      },
    };
    const result = await commitRunningDashboard(racing, dashboard("2026-12-15T02:00:00Z", plan("2026-12-14")));
    expect(result.status).toBe("stale");
    expect(stored().trainingPlan?.weekStart).toBe("2026-12-21");
  });
});
