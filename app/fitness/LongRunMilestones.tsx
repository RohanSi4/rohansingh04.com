import type { RunningWeek } from "@/lib/running";
import styles from "./fitness.module.css";

type LongRunMilestonesProps = {
  weeks: RunningWeek[];
  trainingStart: string;
  raceMiles: number;
};

const HALF = [8, 9, 10, 11, 12];
const MARATHON = [12, 14, 16, 18, 20];

export function LongRunMilestones({ weeks, trainingStart, raceMiles }: LongRunMilestonesProps) {
  const checkpoints = [...(raceMiles > 20 ? MARATHON : HALF), raceMiles];
  const buildWeeks = weeks.filter((week) => week.weekStart >= trainingStart);
  const currentLongest = Math.max(0, ...buildWeeks.map((week) => week.longRunMiles));
  const nextCheckpoint = checkpoints.find((distance) => distance > currentLongest);

  return (
    <section className={styles.milestones} aria-labelledby="milestones-title">
      <div className={styles.milestoneIntro}>
        <h3 id="milestones-title">Long run milestones</h3>
        <span>
          <strong>{currentLongest.toFixed(1)} miles</strong> is the longest run of this build.
        </span>
      </div>
      <ol className={styles.milestoneTrack} aria-label="Long run milestones">
        {checkpoints.map((distance) => {
          const complete = currentLongest >= distance;
          const current = distance === nextCheckpoint;
          return (
            <li
              key={distance}
              className={complete ? styles.milestoneComplete : current ? styles.milestoneCurrent : ""}
            >
              <i aria-hidden="true" />
              <strong>{distance}</strong>
              <span>{distance === raceMiles ? "race day" : "miles"}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
