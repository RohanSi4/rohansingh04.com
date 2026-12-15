import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import snapshot from "@/content/running-dashboard.json";

const mocks = vi.hoisted(() => ({ commit: vi.fn(), revalidate: vi.fn() }));
vi.mock("@/lib/kv-data", () => ({
  commitRunningDashboardKV: mocks.commit,
  getRunningDashboardKV: vi.fn().mockResolvedValue(null),
  getHealthKV: vi.fn().mockResolvedValue(null),
}));
vi.mock("@/lib/strava", async (original) => ({
  ...await original<typeof import("@/lib/strava")>(),
  getStravaActivitiesKV: vi.fn().mockResolvedValue([]),
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
import { POST } from "../app/api/running/ingest/route";

function publish(body: unknown, token = "synthetic-token") {
  return POST(new NextRequest("https://example.test/api/running/ingest", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  }));
}

beforeEach(() => {
  vi.stubEnv("RUNNING_DASHBOARD_TOKEN", "synthetic-token");
  mocks.commit.mockReset();
  mocks.revalidate.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

it("reports when the live plan was newer and kept", async () => {
  mocks.commit.mockImplementation(async (data) => ({ status: "stored", plan: "kept-newer", dashboard: data }));
  const response = await publish(snapshot);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ ok: true, trainingPlan: "kept-newer" });
  expect(mocks.revalidate).toHaveBeenCalledWith("/fitness");
});

it("refuses a snapshot older than the live one without invalidating the page", async () => {
  mocks.commit.mockResolvedValue({ status: "stale", storedGeneratedAt: "2026-12-14T02:23:11.819Z" });
  const response = await publish(snapshot);
  expect(response.status).toBe(409);
  expect(await response.json()).toMatchObject({ liveGeneratedAt: "2026-12-14T02:23:11.819Z" });
  expect(mocks.revalidate).not.toHaveBeenCalled();
});

it("rejects a malformed plan or timestamp before touching storage", async () => {
  const badPlan = { ...snapshot, trainingPlan: { heading: "x", days: "monday" } };
  const badStamp = { ...snapshot, trainingPlan: { ...snapshot.trainingPlan, publishedAt: "yesterday" } };
  const badTime = { ...snapshot, generatedAt: "Dec 14" };
  for (const body of [badPlan, badStamp, badTime]) {
    expect((await publish(body)).status).toBe(400);
  }
  expect((await publish(snapshot, "wrong")).status).toBe(401);
  expect(mocks.commit).not.toHaveBeenCalled();
});

it("returns a retryable error when storage fails", async () => {
  mocks.commit.mockRejectedValue(new Error("offline"));
  expect((await publish(snapshot)).status).toBe(503);
});
