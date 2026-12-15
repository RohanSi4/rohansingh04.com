// The athlete's calendar day. He trains in New York except for the summer 2026
// stint in California, so a workout's day comes from where he was when it happened.
// Shared by the page, the API and the snapshot exporter so they agree on "today".
const east = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" });
const west = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" });
const summerStart = Date.parse("2026-05-25T00:00:00Z");
const summerEnd = Date.parse("2026-08-29T19:00:00Z");

export function fitnessTimeZone(date = new Date()) {
  return date.getTime() >= summerStart && date.getTime() < summerEnd
    ? "America/Los_Angeles"
    : "America/New_York";
}

export function fitnessDate(date = new Date()) {
  return (fitnessTimeZone(date) === "America/Los_Angeles" ? west : east).format(date);
}

/** @param {unknown} value @returns {value is string} */
export function isCalendarDay(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** @param {unknown} value @returns {value is string} */
export function isTimestamp(value) {
  return typeof value === "string" && value.length <= 40
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/.test(value)
    && isCalendarDay(value.slice(0, 10)) && Number.isFinite(Date.parse(value));
}

const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** @param {string} date A YYYY-MM-DD calendar day. */
export function formatRunDate(date, includeYear = false) {
  return (includeYear ? fullDate : shortDate).format(new Date(date + "T12:00:00Z"));
}

// "Dec 13, 9:23 PM" in whichever zone the athlete was in at that instant.
/** @param {string} timestamp @returns {string | null} */
export function formatSyncTime(timestamp) {
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: fitnessTimeZone(date),
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}
