import {
  formatRunDate,
  getPlanWeekDays,
  type PublicTrainingPlan,
} from "@/lib/running";
import type { HealthSummary } from "@/lib/types";
import { WeeklyPlanTable } from "./WeeklyPlanTable";
import { buildWeekPlanRows } from "./weekly-plan";
import styles from "./fitness.module.css";

type WeeklyPlanProps = {
  today: string;
  plan: PublicTrainingPlan | null;
  activities: HealthSummary["recentActivities"];
};

function planRange(plan: PublicTrainingPlan): string {
  if (plan.weekStart && plan.weekEnd) {
    return `${formatRunDate(plan.weekStart)} to ${formatRunDate(plan.weekEnd, true)}`;
  }
  return "the latest week from my coach bot";
}

export function WeeklyPlan({ today, plan, activities }: WeeklyPlanProps) {
  // The phone also gets today as a bridge when next week's plan arrives early.
  // Display that day on the Today card, outside the week's completion count.
  const days = plan
    ? getPlanWeekDays(plan).filter((day) => !plan.weekStart || day.date >= plan.weekStart)
    : [];
  const archived = plan?.weekEnd && plan.weekEnd < today;
  const rows = buildWeekPlanRows(days, activities, today, plan?.completions ?? {});

  return (
    <section id="plan" className={styles.weekPlanSection} aria-labelledby="week-plan-title">
      <div className={styles.todayHeading}>
        <div>
          <p>{plan?.weekStart && plan.weekStart > today ? "up next" : "training plan"}</p>
          <h2 id="week-plan-title">{archived ? "Last published week." : "Weekly schedule."}</h2>
        </div>
        <p>Each session checks off when it syncs from HealthFit, Zwift, Garmin or Today.</p>
      </div>

      {plan && days.length > 0 ? (
        <WeeklyPlanTable
          range={planRange(plan)}
          prescribedMiles={plan.prescribedMiles}
          rows={rows}
        />
      ) : (
        <div className={styles.weekPlanEmpty}>
          <strong>The next week isn&apos;t up yet.</strong>
          <p>It will show here the next time the coach bot publishes a plan.</p>
        </div>
      )}
    </section>
  );
}
