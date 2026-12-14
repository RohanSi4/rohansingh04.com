import { formatRunDate } from "@/lib/running";
import {
  strengthWeekSummary,
  type PublicStrengthSession,
} from "@/lib/fitness-sync";
import styles from "./fitness.module.css";

type StrengthSnapshotProps = {
  sessions: PublicStrengthSession[];
  weekStart: string;
  today: string;
};

function kindLabel(kind: PublicStrengthSession["kind"]): string {
  return kind === "other" ? "open workout" : `${kind} day`;
}

export function StrengthSnapshot({ sessions, weekStart, today }: StrengthSnapshotProps) {
  const week = strengthWeekSummary(sessions, weekStart);
  const cutoff = new Date(`${today}T12:00:00Z`);
  cutoff.setUTCDate(cutoff.getUTCDate() - 27);
  const recent = sessions.filter((session) => session.date >= cutoff.toISOString().slice(0, 10));
  const latest = sessions[0];

  return (
    <section id="strength" className={styles.strengthSection} aria-labelledby="strength-title">
      <div className={styles.sectionHeading}>
        <div>
          <h2 id="strength-title">Strength training</h2>
        </div>
        <p className={styles.sectionNote}>
          I log sets in Today, an app I built for my phone. Lifts recorded only on my watch count toward weekly activity.
        </p>
      </div>

      <div className={styles.strengthGrid}>
        <article className={styles.strengthLeadCard}>
          <div className={styles.strengthCardTop}>
            <span>{latest ? "latest lift in Today" : "waiting for first sync"}</span>
            <span>{latest ? formatRunDate(latest.date, true) : "Today app"}</span>
          </div>
          {latest ? (
            <>
              <h3>{kindLabel(latest.kind)}</h3>
              <div className={styles.strengthNumbers}>
                <div><strong>{latest.workingSets}</strong><span>working sets</span></div>
                <div><strong>{latest.durationMinutes}</strong><span>minutes</span></div>
                <div><strong>{recent.length}</strong><span>lifts in 28 days</span></div>
              </div>
              <div className={styles.musclePills} aria-label="Main muscles trained">
                {latest.muscleGroups.slice(0, 6).map((muscle) => <span key={muscle}>{muscle}</span>)}
              </div>
            </>
          ) : (
            <div className={styles.strengthEmpty}>
              <h3>Today is ready to connect.</h3>
              <p>The next finished workout will fill this in automatically.</p>
            </div>
          )}
        </article>

        <article className={styles.strengthWeekCard}>
          <span>this week in Today</span>
          <div><strong>{week.days}</strong><small>lift days</small></div>
          <div><strong>{week.workingSets}</strong><small>working sets</small></div>
          <p>{week.topMuscles.length > 0 ? week.topMuscles.join(" · ") : "No sets recorded this week."}</p>
        </article>
      </div>
    </section>
  );
}
