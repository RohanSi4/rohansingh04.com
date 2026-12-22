import type { Metadata } from "next";
import Link from "next/link";
import { Barlow_Condensed } from "next/font/google";
import { LoadChart } from "./LoadChart";
import {
  formatDuration,
  formatPace,
  formatRunDate,
  fitnessDate,
  getRunningDashboard,
  mondayFor,
} from "@/lib/running";
import { RecentActivities } from "./RecentActivities";
import { FitnessMetric } from "./FitnessMetric";
import { LongRunMilestones } from "./LongRunMilestones";
import { RaceResults } from "./RaceResults";
import { raceStatus } from "./race-status";
import { SyncStatus } from "./SyncStatus";
import { TodayPlan } from "./TodayPlan";
import TrainingHistoryChart from "./TrainingHistoryChart";
import { WeeklyPlan } from "./WeeklyPlan";
import styles from "./fitness.module.css";
import { socialImage } from "@/lib/metadata";
import { getPublicStrengthFeedKV } from "@/lib/kv-data";
import { getRaces } from "@/lib/content";
import { strengthWeekSummary } from "@/lib/fitness-sync";
import { StrengthSnapshot } from "./StrengthSnapshot";
import { FitnessAutoRefresh } from "./FitnessAutoRefresh";

const display = Barlow_Condensed({ weight: "800", style: "italic", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: "fitness",
  description:
    "Rohan’s marathon and triathlon training log, weekly plan and race results.",
  alternates: { canonical: "/fitness" },
  openGraph: {
    title: "fitness in progress",
    description: "Swimming, cycling, running and strength training.",
    url: "/fitness",
    images: [socialImage],
  },
  twitter: {
    card: "summary_large_image",
    title: "fitness in progress",
    description: "Swimming, cycling, running and strength training.",
    images: [socialImage],
  },
};

export const dynamic = "force-dynamic";

const DAY_MS = 86_400_000;

function daysBetween(start: string, end: string): number {
  return Math.max(
    0,
    Math.ceil(
      (new Date(`${end}T12:00:00Z`).getTime() -
        new Date(`${start}T12:00:00Z`).getTime()) /
        DAY_MS,
    ),
  );
}

// Stays beside the next race until the coach feed reaches it.
const A_RACE = { name: "IRONMAN 70.3 Eagleman", date: "2027-06-13", goal: "First 70.3" };

export default async function FitnessPage() {
  const [data, strengthFeed] = await Promise.all([
    getRunningDashboard(),
    getPublicStrengthFeedKV(),
  ]);
  // Null means the Today feed could not be read. Count nothing from it, and say so
  // instead of presenting the gap as a week without lifts.
  const strength = strengthFeed?.sessions ?? [];
  const latestRun = data.recentRuns[0];
  const featuredRun = data.recentRuns.find(
    (run) => run.distanceMi >= Math.max(8, data.currentWeek.longRunMiles - 0.25),
  ) ?? latestRun;
  const today = fitnessDate();
  const current = data.currentWeek.weekStart === mondayFor(today);
  const week = data.currentWeek;
  const weekEnd = new Date(Date.parse(week.weekStart) + 6 * DAY_MS).toISOString().slice(0, 10);
  const cross = week.crossTraining;
  const strengthWeek = strengthWeekSummary(strength, week.weekStart);
  const healthFitStrengthDates = new Set(
    data.health.recentActivities
      .filter((activity) => activity.sport === "WeightTraining")
      .map((activity) => activity.date),
  );
  const todayStrengthActivities = strength
    .filter((session) => !healthFitStrengthDates.has(session.date))
    .map((session) => ({
      date: session.date,
      sport: "WeightTraining",
      name: `${session.kind} strength training`,
      movingMins: session.durationMinutes,
      distanceMi: 0,
      averageHeartRate: null,
    }));
  const combinedActivities = [...data.health.recentActivities, ...todayStrengthActivities]
    .sort((a, b) => b.date.localeCompare(a.date));
  const healthWithToday = { ...data.health, recentActivities: combinedActivities };
  const benchmarks = data.benchmarks ?? [];
  const races = getRaces();
  const liftDates = new Set(combinedActivities
    .filter((activity) => activity.sport === "WeightTraining" && mondayFor(activity.date) === week.weekStart)
    .map((activity) => activity.date));
  const liftDays = Math.max(liftDates.size, week.liftDays);
  const race = data.race;
  const status = raceStatus(today, race.date, races);
  const result = status.phase === "finished" ? status.result : null;
  const roadRace = race.goalTime !== "Finish";
  const upcoming = status.phase === "upcoming";
  const load = data.load;
  const history = data.weeks.slice(-8);
  const totals = history.flatMap(w => w.crossTraining ? [w.crossTraining] : []);
  const targets = [{ name: race.name, date: race.date,
    goal: roadRace ? `Sub ${race.goalTime.replace(/:00$/, "")} · ${race.goalPace}`
      : race.date === A_RACE.date ? A_RACE.goal : "First triathlon" }];
  if (upcoming && race.date < A_RACE.date) targets.push(A_RACE);

  return (
    <div className={styles.page}>
      <FitnessAutoRefresh />
      <section className={styles.hero} aria-label="Race calendar">
        <div className={styles.eyebrow}>
          <SyncStatus generatedAt={data.generatedAt} />
          <span>{formatRunDate(today, true)}</span>
        </div>
        <h1 className={display.className}>Training <em>log</em></h1>
        <div className={styles.races}>
          {targets.map(({ name, date, goal }) => {
            const days = daysBetween(today, date);
            return (
              <div key={date} className={styles.countdown}>
                <div><strong>{days || (date === today ? "Today" : result?.chipTime ?? "Past")}</strong>
                  {days > 0 && <span>{days === 1 ? "day" : "days"}</span>}
                </div>
                <h2>{name}</h2>
                <p><time dateTime={date}>{formatRunDate(date)}</time>{upcoming && <> · {goal}</>}</p>
              </div>
            );
          })}
        </div>
      </section>

      <div className={styles.weekHeading}>
        <h2>{current ? "This week" : "Last synced week"} <time dateTime={week.weekStart}>{formatRunDate(week.weekStart)} – {formatRunDate(weekEnd)}</time></h2>
        <nav aria-label="Training log">
          <a href="#plan">Plan</a>
          <a href="#activity">Workouts</a>
          <a href="#history">History</a>
        </nav>
      </div>
      <section className={styles.metrics} aria-label="Weekly training totals">
        <FitnessMetric sport="swim" value={cross ? cross.swimYards.toLocaleString("en-US") : "—"} unit="yd"
          history={totals.map(w => w.swimYards)}
          detail={cross ? `${cross.swims} ${cross.swims === 1 ? "swim" : "swims"} · ${cross.swimMinutes} min` : "No swim summary"} />
        <FitnessMetric sport="bike" value={cross ? cross.rideMiles.toFixed(1) : "—"} unit="mi"
          history={totals.map(w => w.rideMiles)}
          detail={cross ? `${cross.rides} ${cross.rides === 1 ? "ride" : "rides"} · ${cross.rideMinutes} min` : "No ride summary"} />
        <FitnessMetric sport="run" value={week.runMiles.toFixed(1)} unit="mi" history={history.map(w => w.runMiles)}
          detail={`${week.runDays} run ${week.runDays === 1 ? "day" : "days"} · ${week.longRunMiles.toFixed(1)} mi longest`} />
        <FitnessMetric sport="strength" value={strengthFeed || liftDays > 0 ? String(liftDays) : "—"}
          unit={liftDays === 1 ? "day" : "days"}
          history={history.map(w => w.weekStart === week.weekStart ? liftDays : Math.max(w.liftDays, strengthWeekSummary(strength, w.weekStart).days))}
          detail={!strengthFeed ? "Set counts unavailable"
            : strengthWeek.workingSets > 0 ? `${strengthWeek.workingSets} working sets` : "No sets logged"} />
      </section>

      <div className={styles.overview}>
        <div className={styles.analysis}>
          {load && (load.scored > 0 || data.loadHistory?.length) ? (
            <LoadChart load={load} history={data.loadHistory ?? []} />
          ) : null}
          <TodayPlan today={today} health={healthWithToday} week={{ ...week, liftDays }} plan={data.trainingPlan} />
        </div>
        <WeeklyPlan today={today} plan={data.trainingPlan} activities={combinedActivities} />
      </div>

      <RecentActivities activities={combinedActivities} />

      <StrengthSnapshot
        feed={strengthFeed}
        weekStart={mondayFor(today)}
        today={today}
      />

      <section id="history" className={styles.section} aria-labelledby="progress-title">
        <div className={styles.sectionHeading}>
          <div>
            <h2 id="progress-title">Distance history</h2>
          </div>
          <p className={styles.sectionNote}>
            The bars show total distance. The line tracks the longest session in each period.
          </p>
        </div>
        <div className={styles.chartCard}>
          <TrainingHistoryChart
            weeks={data.weeks}
            months={data.monthlyHistory}
            years={data.yearlyHistory}
            dataThrough={data.dataThrough}
            weekThrough={data.health.lastActivity?.date ?? data.dataThrough}
            peakWeekMiles={data.totals.peakWeekMiles}
          />
        </div>
        {roadRace && upcoming ? <LongRunMilestones weeks={data.weeks} trainingStart={race.trainingStart} raceMiles={race.distanceMi} /> : null}
      </section>

      <RaceResults races={races} />

      {benchmarks.length > 0 ? (
        <section className={styles.section} aria-labelledby="benchmarks-title">
          <div className={styles.sectionHeading}>
            <div>
              <h2 id="benchmarks-title">Running benchmarks</h2>
            </div>
            <p className={styles.sectionNote}>
              Race times, time trials and solo efforts.
            </p>
          </div>
          <ul className={styles.benchmarkGrid}>
            {benchmarks.map((benchmark) => (
              <li className={styles.benchmarkCard} key={`${benchmark.date}-${benchmark.distanceName}`}>
                <div className={styles.benchmarkTop}>
                  <span>{benchmark.distanceName}</span>
                  <span>{benchmark.kind}</span>
                </div>
                <strong className={styles.benchmarkTime}>{formatDuration(benchmark.timeSeconds)}</strong>
                <div className={styles.benchmarkStats}>
                  <div><span>pace</span><strong>{formatPace(benchmark.paceSecondsPerMile)} /mi</strong></div>
                  <div><span>effort</span><strong>{benchmark.effort}</strong></div>
                  <div><span>date</span><strong>{formatRunDate(benchmark.date, true)}</strong></div>
                </div>
              </li>
            ))}
            <li className={`${styles.benchmarkCard} ${styles.benchmarkLongRun}`}>
              <div className={styles.benchmarkTop}>
                <span>longest run</span>
                <span>all time</span>
              </div>
              <strong className={styles.benchmarkTime}>{data.totals.longestRunMiles.toFixed(1)} mi</strong>
              <div className={styles.benchmarkStats}>
                <div><span>latest long run</span><strong>{featuredRun.distanceMi.toFixed(1)} mi</strong></div>
                <div><span>pace</span><strong>{formatPace(featuredRun.paceSecondsPerMile)} /mi</strong></div>
                <div><span>avg heart rate</span><strong>{featuredRun.averageHeartRate ?? "n/a"} bpm</strong></div>
              </div>
            </li>
          </ul>
        </section>
      ) : null}

      <footer className={styles.dataFooter}>
        <span>{data.totals.totalActivities.toLocaleString("en-US")} workouts since {formatRunDate(data.health.allTime.sinceDate, true)}</span>
        <Link href="/projects/marathon-prep-bot">How this page updates →</Link>
        <a href="https://github.com/RohanSi4/marathon-coach-starter" target="_blank" rel="noreferrer">Coach template ↗</a>
      </footer>
    </div>
  );
}
