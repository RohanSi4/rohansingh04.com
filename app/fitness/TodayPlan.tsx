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
  const nextKeyDay = futureDays.find((day) => day.isKeyDay || /\blong run\b/i.test(day.text));
  const current = week.weekStart === mondayFor(today);
  const weeklyGoal = plan?.weekStart === week.weekStart ? plan.prescribedMiles : null;
  const nextWeekGoal = plan?.weekStart && plan.weekStart > today
    ? plan.prescribedMiles
    : null;
  const progress = weeklyGoal != null && weeklyGoal > 0
    ? Math.min(100, Math.round((week.runMiles / weeklyGoal) * 100))
    : null;
  const activity = summarizeDayActivities(health.recentActivities, today);
  const [row] = buildWeekPlanRows(
    [planned ?? { date: today, dayLabel: today, text: "rest", isKeyDay: false }],
    health.recentActivities,
    today,
    plan?.completions ?? {},
  );
  const tasks = [...row.runTasks, ...row.otherTasks];
  const logged = tasks.filter((task) => task.actual);
  const remaining = tasks.filter((task) => requiredTask(task) && !task.actual);
  const optional = tasks.filter((task) => /^optional\b/i.test(task.text) && !task.actual);
  const display = todayPlanDisplay(planned?.text ?? null);
  const first = logged[0];
  let title = first?.text ?? display.title;
  if (activity.runCount > 0) title = `${activity.runDistanceMi.toFixed(1)} miles run`;
  else if (activity.strengthMinutes > 0 && logged.length === 1) {
    title = `${activity.strengthMinutes} min lifting`;
  }
  const [next, ...later] = [...remaining, ...optional];
  const details = first
    ? logged.map((task) => ({ label: task.text, note: task.actual }))
    : display.details;

  return (
    <section id="today" className={styles.todaySection} aria-labelledby="today-title">
      <div className={styles.todayHeading}>
        <div>
          <p>today</p>
          <h2 id="today-title">{formatRunDate(today, true)}</h2>
        </div>
      </div>
      <div className={styles.todayGrid}>
        <article className={styles.todayPlanCard}>
          <div className={styles.todayCardLabel}>
            <span>{first ? "logged today" : "on the plan"}</span>
            {planned?.isKeyDay ? <strong>key day</strong> : null}
          </div>
          <div className={styles.todayPlanBody}>
            <h3>{title}</h3>
            {details.length > 0 ? (
              <ul className={styles.todayPlanDetails}>
                {details.map((detail) => (
                  <li key={detail.label}>
                    <div>
                      <span>{detail.label}</span>
                      {detail.note ? <small>{detail.note}</small> : null}
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <p className={styles.todayPlanDate}>
            <a href="#plan">View the full week →</a>
          </p>
        </article>

        <div className={styles.todaySideCards}>
          <article className={styles.todaySmallCard}>
            {first && next ? (
              <>
                <span>still on today’s plan</span>
                <strong>{next.text}</strong>
                {later.length > 0 ? <p>{later.map((task) => task.text).join(" + ")}</p> : null}
              </>
            ) : (
              <>
                <span>up next</span>
                <strong>{upNext?.dayLabel ?? "No plan yet"}</strong>
                <p>{upNext?.text}</p>
              </>
            )}
          </article>

          <article className={styles.todaySmallCard}>
            <span>{current ? "running this week" : "week of " + formatRunDate(week.weekStart, true)}</span>
            <strong>{week.runMiles.toFixed(1)} miles</strong>
            <p>
              {weeklyGoal != null
                ? `${week.runDays} run days · ${weeklyGoal} miles planned`
                : nextWeekGoal != null
                  ? `${nextWeekGoal} miles planned next week`
                  : `${week.runDays} run days and ${week.liftDays} lift days`}
            </p>
            {progress != null ? (
              <div
                className={styles.weekProgress}
                role="progressbar"
                aria-label="Weekly running mileage progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
              >
                <span style={{ width: `${progress}%` }} />
              </div>
            ) : null}
          </article>

          <article className={styles.todaySmallCard}>
            <span>next key session</span>
            <strong>{nextKeyDay?.dayLabel ?? "No date yet"}</strong>
            <p>{nextKeyDay?.text}</p>
          </article>
        </div>
      </div>
    </section>
  );
}
