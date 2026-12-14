import type { HealthSummary } from "@/lib/types";
import {
  formatRunDate,
  getPlanWeekDays,
  mondayFor,
  type PublicTrainingPlan,
  type RunningWeek,
} from "@/lib/running";
import { summarizePlanDayText } from "@/lib/plan-summary";
import { buildWeekPlanRows, requiredTask } from "./weekly-plan";
import styles from "./fitness.module.css";

type TodayPlanProps = {
  today: string;
  health: HealthSummary;
  week: RunningWeek;
  plan: PublicTrainingPlan | null;
};

type PlanDetail = {
  label: string;
  note: string | null;
};

type DayActivitySummary = {
  runCount: number;
  runDistanceMi: number;
  runMinutes: number;
  strengthMinutes: number;
};

function cleanPlanText(value: string): string {
  return value.trim().replace(/[.!?]+$/, "");
}

function planDetail(value: string): PlanDetail {
  const clean = cleanPlanText(value);
  const parenthetical = clean.match(/^(.+?)\s*\((.+)\)$/);
  return parenthetical
    ? { label: cleanPlanText(parenthetical[1]), note: cleanPlanText(parenthetical[2]) }
    : { label: clean.replace(/^at an\s+/i, ""), note: null };
}

export function todayPlanDisplay(text: string | null): {
  title: string;
  details: PlanDetail[];
} {
  if (!text) {
    return { title: "Nothing specific is planned today.", details: [] };
  }

  text = summarizePlanDayText(text);

  const chunks = text
    .split(/\s+\+\s+|(?<=[.!?])\s+/)
    .map(cleanPlanText)
    .filter(Boolean);
  const first = chunks.shift() ?? text;
  const workout = first.match(/^((?:easy|recovery|long run)\s+\d+(?:\.\d+)?\s+miles)\b(.*)$/i);
  const title = cleanPlanText(workout?.[1] ?? first);
  const remainder = cleanPlanText(workout?.[2] ?? "");
  const details = [remainder, ...chunks].filter(Boolean).map(planDetail);

  return {
    title: title.charAt(0).toUpperCase() + title.slice(1),
    details,
  };
}

export function summarizeDayActivities(
  activities: HealthSummary["recentActivities"],
  date: string,
): DayActivitySummary {
  const dayActivities = activities.filter((activity) => activity.date === date);
  const runs = dayActivities.filter((activity) => activity.sport === "Run");
  const runDistanceMi = runs.reduce((sum, activity) => sum + activity.distanceMi, 0);

  return {
    runCount: runs.length,
    runDistanceMi: Math.round(runDistanceMi * 10) / 10,
    runMinutes: runs.reduce((sum, activity) => sum + activity.movingMins, 0),
    strengthMinutes: dayActivities
      .filter((activity) => activity.sport === "WeightTraining")
      .reduce((sum, activity) => sum + activity.movingMins, 0),
  };
}

export function TodayPlan({ today, health, week, plan }: TodayPlanProps) {
  const planDays = plan ? getPlanWeekDays(plan) : [];
  const planned = planDays.find((day) => day.date === today);
  const futureDays = planDays.filter((day) => day.date > today);
  const upNext = futureDays[0];
  const current = week.weekStart === mondayFor(today);
  const goal = current && plan?.weekStart === week.weekStart ? plan.prescribedMiles : null;
  const activity = summarizeDayActivities(health.recentActivities, today);
  const [row] = buildWeekPlanRows(
    [planned ?? { date: today, dayLabel: today, text: "rest", isKeyDay: false }],
    health.recentActivities, today, plan?.completions ?? {},
  );
  const tasks = [...row.runTasks, ...row.otherTasks];
  const logged = tasks.filter(task => task.actual);
  const remaining = tasks.filter(task => requiredTask(task) && !task.actual);
  const display = todayPlanDisplay(planned?.text ?? null);
  let title = logged.length ? logged.map(task => task.text).join(" + ") : display.title;
  if (activity.runCount && logged.length === 1) title = `${activity.runDistanceMi.toFixed(1)} miles run`;
  else if (activity.strengthMinutes && logged.length === 1) title = `${activity.strengthMinutes} min lifting`;
  const next = logged.length && remaining.length ? remaining.map(task => task.text).join(" + ") : upNext?.text;
  const todayDetail = logged.length === 1 && activity.runCount
    ? [`${activity.runMinutes} min`, logged[0].isExtra ? "Extra run" : `${logged[0].text} planned`].join(" · ")
    : logged.length
      ? logged.map(task => task.actual).join(" · ")
      : display.details.map(detail => detail.label).join(" + ");

  return (
    <section id="today" className={styles.todaySection} aria-label="Today and next session">
      <div>
        <span>Today · {formatRunDate(today)}</span>
        <h3>{title}</h3>
        {todayDetail && <p>{todayDetail}</p>}
        {goal != null && <p>{week.runMiles.toFixed(1)} / {goal} mi this week</p>}
      </div>
      <div>
        <span>{logged.length && remaining.length ? "Left today" : "Next up"}</span>
        <h3>{next ?? "No session scheduled"}</h3>
        {next && !(logged.length && remaining.length) && upNext && <p>{[formatRunDate(upNext.date), upNext.details?.[0]].filter(Boolean).join(" · ")}</p>}
      </div>
    </section>
  );
}
