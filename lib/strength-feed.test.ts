import { beforeEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

const kv = vi.hoisted(() => ({ mget: vi.fn(), get: vi.fn(), set: vi.fn() }));
vi.mock("@vercel/kv", () => ({ kv }));
import { getPublicStrengthFeedKV } from "./kv-data";
import { StrengthSnapshot } from "../app/fitness/StrengthSnapshot";

const session = {
  id: "session-0001", date: "2026-10-21", kind: "lower", durationMinutes: 62,
  workingSets: 12, muscleGroups: ["hamstrings"], updatedAt: "2026-10-21T23:20:14Z",
};

beforeEach(() => {
  vi.resetAllMocks();
  kv.set.mockResolvedValue("OK");
});

it("reports an unreadable feed as unavailable, not as zero lifts", async () => {
  kv.mget.mockRejectedValue(new Error("offline"));
  expect(await getPublicStrengthFeedKV()).toBeNull();
  kv.mget.mockResolvedValue([[{ ...session, kind: "cardio" }], null]);
  expect(await getPublicStrengthFeedKV()).toBeNull();
});

it("keeps a never-synced feed empty rather than unavailable", async () => {
  kv.mget.mockResolvedValue([null, null]);
  expect(await getPublicStrengthFeedKV()).toEqual({ sessions: [], syncedAt: null });
  expect(kv.get).not.toHaveBeenCalled();
});

it("derives the last upload time once for feeds written before it was stored", async () => {
  kv.mget.mockResolvedValue([[session], null]);
  kv.get.mockResolvedValue({ createdAt: "2026-12-14T02:22:23Z" });
  expect(await getPublicStrengthFeedKV()).toEqual({ sessions: [session], syncedAt: "2026-12-14T02:22:23Z" });
  expect(kv.set).toHaveBeenCalledWith("fitness:public:strength-synced-at:v1", "2026-12-14T02:22:23Z", { nx: true });

  kv.get.mockClear();
  kv.mget.mockResolvedValue([[session], "2026-12-14T02:22:23Z"]);
  expect((await getPublicStrengthFeedKV())?.syncedAt).toBe("2026-12-14T02:22:23Z");
  expect(kv.get).not.toHaveBeenCalled();
});

it("renders the unavailable state without zero counts", () => {
  const html = renderToStaticMarkup(createElement(StrengthSnapshot, { feed: null, weekStart: "2026-12-14", today: "2026-12-14" }));
  expect(html).toContain("Strength data is unavailable");
  expect(html).not.toMatch(/>0</);

  const live = renderToStaticMarkup(createElement(StrengthSnapshot, {
    feed: { sessions: [session as never], syncedAt: "2026-12-14T02:22:23Z" }, weekStart: "2026-12-14", today: "2026-12-14",
  }));
  expect(live).toContain("Last upload from Today");
  expect(live).toContain("Dec 13, 9:22 PM");
  expect(live).toContain("Oct 21, 2026");
});
