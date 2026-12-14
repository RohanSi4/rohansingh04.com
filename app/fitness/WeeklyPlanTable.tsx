import { FitnessAutoRefresh } from "./FitnessAutoRefresh";
import { ExpandedWeekPlan } from "./ExpandedWeekPlan";
import { activitySport, SportIcon } from "./FitnessMetric";
import { requiredTask, type WeekPlanRow, type WeekPlanTask } from "./weekly-plan";
import styles from "./fitness.module.css";

function Workout({ task, details }: { task: WeekPlanTask; details: string[] }) {
  const sport = activitySport(task.text);
  const duration = sport === "bike" ? /^(?:Optional )?Ride (?:for )?([\d.]+(?: to \d+)?) minutes/i
    : sport === "swim" ? /^Swim (?:for )?([\d.]+(?: to \d+)?) minutes/i : null;
  const minutes = duration && details.find(line => duration.test(line))?.match(duration)?.[1];
  const label = task.text.replace(" mile ", " mi ").replace(" body lift", " lift");
  return (
    <li data-sport={sport} className={styles.workout} data-done={Boolean(task.actual)}>
      <SportIcon sport={sport} />
      <span>{label}{minutes && !task.isExtra && !task.actual ? ` · ${minutes} min` : null}
        {task.actual && <small>{task.actual}</small>}
      </span>
      {task.actual && <span aria-label="Completed">✓</span>}
    </li>
  );
}

export function WeeklyPlanTable({ range, prescribedMiles, rows }: {
  range: string;
  prescribedMiles: number | null;
  rows: WeekPlanRow[];
}) {
  const tasks = rows.flatMap(row => [...row.runTasks, ...row.otherTasks]).filter(requiredTask);
  const done = tasks.filter(task => task.actual).length;
  return (
    <div className={styles.weekPlanCard}>
      <FitnessAutoRefresh />
      <div className={styles.weekPlanToolbar}>
        <span>{prescribedMiles != null ? `${prescribedMiles} mi planned` : "Week in progress"}</span>
        <span>{done}/{tasks.length} complete</span>
      </div>
      <ul className={styles.schedule} aria-label={`Training plan for ${range}`}>
        {rows.map(row => (
          <li key={row.date} data-current={row.isToday} data-past={row.isPast}>
            <time dateTime={row.date}>
              {row.isToday ? "Today" : row.dayLabel.split(" ")[0]} <b>{Number(row.date.slice(-2))}</b>
              {row.isKeyDay && <small>Key day</small>}
            </time>
            <ul>
              {[...row.runTasks, ...row.otherTasks].map(task => <Workout key={task.id} task={task} details={row.details} />)}
            </ul>
          </li>
        ))}
      </ul>
      <ExpandedWeekPlan rows={rows} />
    </div>
  );
}
