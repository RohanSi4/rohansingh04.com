import fs from "node:fs";
import path from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Read durable proof from project metadata rather than repeating it. The exercise
// catalog is a product fact; suite counts are intentionally omitted because they
// change whenever coverage grows.
const todayProof: string = JSON.parse(
  fs.readFileSync(
    path.join(process.cwd(), "content", "projects", "health-tracker-ios", "meta.json"),
    "utf8",
  ),
).proofPoints.join(" ");

const coachProof: string = JSON.parse(
  fs.readFileSync(
    path.join(process.cwd(), "content", "projects", "triathlon-prep-bot", "meta.json"),
    "utf8",
  ),
).proofPoints.join(" ");
const archiveCount = coachProof.match(/More than ([\d,]+) workouts/)?.[1];
if (!archiveCount) throw new Error("Triathlon Prep Bot metadata must include the archive workout count");

function proofNumber(pattern: RegExp): string {
  const match = todayProof.match(pattern);
  if (!match) throw new Error(`meta.json proof points no longer contain ${pattern}`);
  return match[0];
}

const corePages = [
  { path: "/", heading: "I like making things I actually want to use." },
  { path: "/projects", heading: "Things I've built on my own and with good people." },
  { path: "/projects/triathlon-prep-bot", heading: "Triathlon Prep Bot" },
  { path: "/projects/health-tracker-ios", heading: "Today" },
  { path: "/projects/spotify-recommender", heading: "Signal" },
  { path: "/notes", heading: "Things worth writing down." },
  { path: "/fitness", heading: "Training log" },
  { path: "/resume", heading: "Rohan Singh" },
] as const;

for (const entry of corePages) {
  test(`${entry.path} renders without horizontal overflow`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(entry.path);
    await expect(page.getByRole("heading", { level: 1, name: entry.heading })).toBeVisible();
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);
  });

  test(`${entry.path} has no detectable WCAG A or AA violations`, async ({ page }) => {
    await page.goto(entry.path);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  });
}

test("current bio reflects the current job at Hardshell", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Charlottesville, VA").first()).toBeVisible();
  await expect(page.getByText("Software Engineer at Hardshell", { exact: true })).toBeVisible();
  await expect(page.getByText(/software engineer at Hardshell, working on AI security/)).toBeVisible();
  await expect(page.getByText(/graduating December 2026/)).toBeVisible();

  await page.goto("/history");
  await expect(page.getByText("jun 2026 - aug 2026")).toBeVisible();
});

test("featured projects show current proof and working calls to action", async ({ page }) => {
  await page.goto("/projects/triathlon-prep-bot");
  await expect(page.getByText("Solo builder and the athlete using it every week")).toBeVisible();
  await expect(page.getByText(`${archiveCount}+`, { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /try it/i })).toHaveAttribute("href", "/fitness");
  await expect(page.getByText(/working code stays private/i)).toBeVisible();

  await page.goto("/projects/health-tracker-ios");
  await expect(page.getByText(/native app, encrypted sync, and public\/private data contract/)).toBeVisible();
  await expect(page.getByText(proofNumber(/\d+ hand-mapped exercises/)).first()).toBeVisible();
  await expect(page.getByText(/unit and UI automation/i).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /try it/i })).toHaveAttribute("href", "/fitness");
  await expect(page.getByRole("link", { name: /see the code/i })).toHaveAttribute(
    "href",
    "https://github.com/RohanSi4/today-fitness-ios",
  );
});

for (const path of ["/projects/triathlon-prep-bot", "/projects/health-tracker-ios"]) {
  test(`${path} keeps the project title aligned with its proof`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(path);

    const title = await page.getByRole("heading", { level: 1 }).boundingBox();
    const proof = await page.getByLabel("Project proof").boundingBox();

    expect(title).not.toBeNull();
    expect(proof).not.toBeNull();
    expect(Math.abs((title?.y ?? 0) - (proof?.y ?? 0))).toBeLessThan(120);
  });
}

test("the portfolio and project pages use distinct tab icons", async ({ page }) => {
  const paths = [
    "/",
    "/projects/triathlon-prep-bot",
    "/projects/movie-recommender",
    "/projects/spotify-recommender",
    "/projects/parking-shark",
    "/projects/personal-site",
    "/projects/health-tracker-ios",
  ];
  const icons = new Set<string>();

  for (const path of paths) {
    await page.goto(path);
    const href = await page.locator('link[rel="icon"]').getAttribute("href");
    expect(href).toBeTruthy();
    icons.add(href ?? "");
  }

  expect(icons.size).toBe(paths.length);
});

test("the old Marathon Prep Bot address still reaches the project", async ({ page }) => {
  await page.goto("/projects/marathon-prep-bot");
  await expect(page).toHaveURL(/\/projects\/triathlon-prep-bot$/);
  await expect(page.getByRole("heading", { level: 1, name: "Triathlon Prep Bot" })).toBeVisible();
});

test("notes render the essay and the way back", async ({ page }) => {
  await page.goto("/notes/llm-marathon-coach");
  await expect(
    page.getByRole("heading", { level: 1, name: "My marathon coach is a chat window" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "← all notes" }).first()).toBeVisible();
});

test("web resume includes the selected project proof", async ({ page }) => {
  await page.goto("/resume");
  const projects = page.getByRole("heading", { level: 2, name: "selected projects" });
  await expect(projects).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: "Triathlon Prep Bot" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: "Shortlist" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: "Today" })).toBeVisible();
});

test("keyboard users can skip the header", async ({ page }) => {
  await page.goto("/");
  const skipLink = page.getByRole("link", { name: "skip to content" });
  await page.keyboard.press("Tab");
  await expect(skipLink).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();
});

test("mobile navigation opens and reaches the project page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "open menu" }).click();
  const navigation = page.getByRole("navigation", { name: "site navigation" });
  await expect(navigation).toBeVisible();
  await navigation.getByRole("link", { name: "projects" }).click();
  await expect(page).toHaveURL(/\/projects$/);
});

test("fitness keeps the weekly plan compact until the expanded view is opened", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/fitness");

  const expandedView = page.getByText("expanded view", { exact: true });
  await expect(expandedView).toBeVisible();
  await expect(page.getByText("full week", { exact: true })).toBeHidden();

  await expandedView.click();
  await expect(page.getByText("full week", { exact: true })).toBeVisible();
  // Assert the structure, not the coaching prose. The plan is rewritten every
  // week and renders from live KV when it is reachable, so any hardcoded note
  // string rots immediately and only passed when KV was absent.
  const expandedDays = page.locator("details ol > li");
  await expect(expandedDays).toHaveCount(7);
  await expect(expandedDays.first()).toBeVisible();

  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(hasOverflow).toBe(false);
});
