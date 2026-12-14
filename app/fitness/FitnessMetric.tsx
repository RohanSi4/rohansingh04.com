import styles from "./fitness.module.css";

type Sport = "swim" | "bike" | "run" | "strength";

export function activitySport(text: string): Sport | "other" {
  if (/run|miles|shakeout/i.test(text)) return "run";
  if (/swim/i.test(text)) return "swim";
  if (/bike|ride|spin/i.test(text)) return "bike";
  if (/weighttraining|strength|lift|circuit/i.test(text)) return "strength";
  return "other";
}

export function SportIcon({ sport }: { sport: Sport | "other" }) {
  const symbols = {
    swim: <>
      <circle cx="17.6" cy="9.3" r="2.1" />
      <path d="m4 14 7-5 4 4m-4-4L8 5h6M2 16q2.5-2 5 0t5 0 5 0 5 0M2 20q2.5-2 5 0t5 0 5 0 5 0" />
    </>,
    bike: <>
      <circle cx="5" cy="16.5" r="3.8" /><circle cx="19" cy="16.5" r="3.8" />
      <circle cx="15" cy="4" r="1.5" />
      <path d="m5 16.5 4-6.5 3-3 4 3.5h3m-10-.5 4 3-2.5 5" />
    </>,
    run: <>
      <circle cx="16" cy="4" r="1.8" />
      <path d="m5.5 10 3-3 5 .8 3.2 4.2 4.3-1.5M13.5 8 10 13.5l5 2.5 1 5.5M10 13.5l-3 4H2" />
    </>,
    strength: <g transform="rotate(-40 12 12)">
      <path d="M2 10v4m2-7v10m3-12v14m0-7h10m0-7v14m3-12v10m2-7v4" />
    </g>,
    other: <path d="M2 12h5l3-8 4 16 3-8h5" />,
  };
  return <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"
    fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8">{symbols[sport]}</svg>;
}

type Props = {
  sport: Sport;
  value: string;
  unit: string;
  detail: string;
  history: number[];
};

export function FitnessMetric({ sport, value, unit, detail, history }: Props) {
  const peak = Math.max(1, ...history);
  return (
    <div className={styles.metric} data-sport={sport}>
      <p><SportIcon sport={sport} />{sport}</p>
      <div className={styles.metricValue}>
        <strong>{value}</strong> <span>{unit}</span>
      </div>
      <span>{detail}</span>
      {history.length > 1 && (
        <div className={styles.spark} role="img" title="Last eight weeks"
          aria-label={`Weekly ${unit}, oldest first: ${history.join(", ")}`}>
          {history.map((n, i) => (
            <i key={i} style={{ height: Math.max(5, 100 * n / peak) + "%" }} data-empty={n === 0} />
          ))}
        </div>
      )}
    </div>
  );
}
