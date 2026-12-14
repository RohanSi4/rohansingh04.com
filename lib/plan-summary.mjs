import { MAX_PLAN_DETAILS, MAX_PLAN_DETAIL_LENGTH } from "./plan-limits.mjs";

function milesLabel(value) {
  const miles = Number(value);
  return Number.isFinite(miles) ? String(miles) : value;
}

function includesSkippedTask(text, task) {
  const parts = text.split(/[.;]/);
  return parts.some((part) => task.test(part) && /\bskipped\b/i.test(part));
}

/**
 * Turn the coach's private prescription into the small public checklist.
 * Effort caps, pacing cues, fueling, gates, and coaching notes stay out.
 * @param {string} value
 * @returns {string}
 */
export function summarizePlanDayText(value) {
  const text = value
    .replace(/\*\*/g, "")
    .replace(/[\u2013\u2014]/g, ",")
    .replace(/\s+/g, " ")
    .trim();
  const supportText = text.replace(/\([^)]*\)/g, "");
  const tasks = [];
  // The coach can send a compact task list or older prose. Qualifiers belong
  // only to the task they precede (e.g. "swim + optional bike ride").
  function supportTask(pattern, label) {
    const match = supportText.match(pattern);
    if (!match || includesSkippedTask(supportText, pattern)) return;
    const before = supportText.slice(0, match.index);
    if (/\b(?:no|not|never)\s*$/i.test(before)) return;
    const optional = /\boptional(?:\s+later)?[,:]?\s*$/i.test(before);
    tasks.push(optional ? "optional " + label : label);
  }
  const runWasSkipped = includesSkippedTask(text, /\b(?:run|running)\b/i);
  const longRun = text.match(/\b(?:LR|long run)\s*(\d+(?:\.\d+)?)\s*(?:mi|miles?)\b/i)
    ?? text.match(/\b(\d+(?:\.\d+)?)\s*(?:mi|miles?)\b[^+.;]{0,24}\blong run\b/i);
  const run = text.match(/\b(\d+(?:\.\d+)?)\s*(?:mi|miles?)\b/i);

  if (!runWasSkipped && longRun) {
    tasks.push(`${milesLabel(longRun[1])} mile long run`);
  } else if (!runWasSkipped && run) {
    const optional = /\boptional\b/i.test(text.slice(0, run.index ?? 0));
    tasks.push(`${optional ? "optional " : ""}${milesLabel(run[1])} mile run`);
  } else if (/^rest\b/i.test(text) || runWasSkipped) {
    tasks.push("rest");
  } else if (/\b(?:run|running)\b/i.test(supportText) && !/\bno (?:run|running)\b/i.test(supportText)) {
    // The coach publishes a bare "run" when it cannot tell which number is the
    // session total. Falling through to the "rest" default turned the Oct 22 2026
    // goal-pace session into a rest day on the live page.
    const bareRun = supportText.match(/\b(?:run|running)\b/i);
    const optional = /\boptional\b/i.test(supportText.slice(0, bareRun?.index ?? 0));
    tasks.push(`${optional ? "optional " : ""}run`);
  }

  supportTask(/\b(?:upper\s*#[12]|upper (?:body )?lift)\b/i, "upper body lift");
  supportTask(/\b(?:lower\s*#[12]|lower (?:body )?lift)\b/i, "lower body lift");
  supportTask(/\bcircuit\b/i, "circuit");
  supportTask(/\bswim(?:ming)?\b/i, "swim");
  supportTask(/\b(?:(?:trainer|indoor|outdoor|bike|easy)\s+)?(?:ride(?!\s+18s?\b)|spin)\b/i, "bike ride");

  if (!runWasSkipped) {
    const hasWalk = /\bwalk(?:ing)?\b/i.test(supportText);
    const hasGolf = /\bgolf\b/i.test(supportText);
    if (hasWalk || hasGolf) {
      const activity = hasWalk && hasGolf ? "walk or golf" : hasWalk ? "walk" : "golf";
      tasks.push(`${/\boptional\b/i.test(supportText) ? "optional " : ""}${activity}`);
    }
    supportTask(/\b(?:basketball|hoops)\b/i, "basketball");
    if (/\bpickleball\b/i.test(supportText)) tasks.push("pickleball");
  }

  // Legacy swim sessions used "rest" for rest between lengths.
  if (tasks[0] === "rest" && tasks.includes("swim")) tasks.shift();
  return [...new Set(tasks)].join(" + ") || "rest";
}

/** @param {unknown} value
 * @returns {string[]} */
export function sanitizePlanDetails(value) {
  if (!Array.isArray(value)) return [];
  const forbidden = /(?:whole-body soreness|athlete reports|\b(?:ACWR|HRV|RHR|SpO2|RIR|reps?)\b|injury notes?|right-side asymmetry|\d\s*(?:lbs?|kg|pounds?)\b)/i;
  const liftSet = /\b(?:lift|squats?|bench|curls?|nordics?|RDLs?|deadlifts?|press|raises?)\b.*\d+\s*[x×]\s*\d+\b/i;
  return value
    .filter((detail) => typeof detail === "string")
    .map((detail) => detail.replace(/\*\*/g, "").replace(/\s+/g, " ").trim())
    .filter((detail) =>
      detail.length > 0 && detail.length <= MAX_PLAN_DETAIL_LENGTH && !forbidden.test(detail) && !liftSet.test(detail))
    .slice(0, MAX_PLAN_DETAILS);
}
