import { formatPace, formatRunDate } from "@/lib/running";
import type { HealthSummary } from "@/lib/types";
import { SportIcon, activitySport } from "./FitnessMetric";
import styles from "./fitness.module.css";

type Activity = HealthSummary["recentActivities"][number];

function activityStats({ ride, swim, paceSecondsPerMile }: Activity): string {
  if (ride) {
    return [
      ride.watts && `${ride.watts} W avg`,
      ride.normalizedWatts && `${ride.normalizedWatts} W NP`,
      ride.rpm && `${ride.rpm} rpm`,
    ].filter(Boolean).join(" · ");
  }
  if (swim) {
    return [
      swim.pacePer100Sec && `${formatPace(swim.pacePer100Sec)}/100 ${swim.unit}`,
      swim.continuous && `${swim.continuous} ${swim.unit} continuous`,
      swim.swolf && `SWOLF ${swim.swolf}`,
    ].filter(Boolean).join(" · ");
  }
  return paceSecondsPerMile ? `${formatPace(paceSecondsPerMile)}/mi` : "";
}

function activityDistance({ distanceMi, swim, sport }: Activity): string {
  if (swim) return `${swim.distance.toLocaleString("en-US")} ${swim.unit}`;
  if (distanceMi <= 0) return "—";
  if (sport === "Swim") return `~${Math.round(distanceMi * 1760)} yd`;
  return `${distanceMi.toFixed(1)} mi`;
}

export function RecentActivities({ activities }: { activities: Activity[] }) {
  return (
    <section id="activity" className={styles.section} aria-labelledby="activity-title">
      <div className={styles.sectionHeading}>
        <div>
          <h2 id="activity-title">Recent workouts</h2>
        </div>
        <p className={styles.sectionNote}>Swim pace excludes wall rests. Indoor ride distances are virtual.</p>
      </div>
      <table className={styles.runTable}>
        <caption className="sr-only">Ten most recent activities</caption>
        <thead>
          <tr className={`${styles.runRow} ${styles.runTableHead}`}>
            <th scope="col">date</th>
            <th scope="col">activity</th>
            <th scope="col">duration</th>
            <th scope="col">distance</th>
            <th scope="col">avg HR</th>
          </tr>
        </thead>
        <tbody>
          {activities.slice(0, 10).map((activity, index) => {
            const stats = activityStats(activity);
            const name = activity.ride?.indoor ? "Indoor ride" : activity.name;
            const hr = activity.averageHeartRate;
            return (
              <tr data-sport={activitySport(activity.sport)} className={styles.runRow} key={`${activity.date}-${activity.sport}-${index}`}>
                <td className={styles.runDate}>{formatRunDate(activity.date)}</td>
                <td className={styles.runPrimary}>
                  <SportIcon sport={activitySport(activity.sport)} />
                  <div><strong>{name}</strong>
                    {stats ? <small>{stats}</small> : null}
                  </div>
                </td>
                <td>{activity.movingMins} min</td>
                <td>{activityDistance(activity)}</td>
                <td>{hr && hr > 0 ? `${Math.round(hr)} bpm` : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
