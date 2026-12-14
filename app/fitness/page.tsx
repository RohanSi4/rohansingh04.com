import type { Metadata } from "next";
import Link from "next/link";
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
import { MarathonMilestones } from "./MarathonMilestones";
import { RaceResults } from "./RaceResults";
import { raceStatus } from "./race-status";
import { SyncStatus } from "./SyncStatus";
import { TodayPlan } from "./TodayPlan";
import TrainingHistoryChart from "./TrainingHistoryChart";
import { WeeklyPlan } from "./WeeklyPlan";
import styles from "./fitness.module.css";
import { socialImage } from "@/lib/metadata";
import { getPublicStrengthKV } from "@/lib/kv-data";
import { getRaces } from "@/lib/content";
import { strengthWeekSummary } from "@/lib/fitness-sync";
import { StrengthSnapshot } from "./StrengthSnapshot";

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

export default async function FitnessPage() {
  const [data, strength] = await Promise.all([
    getRunningDashboard(),
    getPublicStrengthKV(),
  ]);
  const latestRun = data.recentRuns[0];
  const featuredRun = data.recentRuns.find(
    (run) => run.distanceMi >= Math.max(8, data.currentWeek.longRunMiles - 0.25),
  ) ?? latestRun;
  const today = fitnessDate();
  const current = data.currentWeek.weekStart === mondayFor(today);
  const week = data.currentWeek;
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
  const marathon = race.distanceMi === 26.2;
  const upcoming = status.phase === "upcoming";
  const firstTri = marathon && upcoming && race.name === "Charlottesville Marathon";
  const lastRace = races.find((item) => item.date < today);
  const daysToRace = daysBetween(today, race.date);
  const load = data.load;

  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <div className={styles.eyebrow}>
            <span>fitness log</span>
            <span className={styles.eyebrowRule} />
            <SyncStatus generatedAt={data.generatedAt} />
          </div>
          <h1>
            {firstTri ? <>A marathon,<br /><em>then my first tri.</em></>
              : <>Training <em>log.</em></>}
          </h1>
          <p className={styles.heroIntro}>
            {lastRace ? (
              <>
                {lastRace.name} · {lastRace.chipTime}
                {lastRace.noteSlug ? <> · <Link href={`/notes/${lastRace.noteSlug}`}>race recap →</Link></> : null}
              </>
            ) : "Swimming, cycling, running and strength training."}
          </p>
          <nav className={styles.goalStrip} aria-label="Training log">
            <a href="#today">Today</a>
            <a href="#plan">Weekly plan</a>
            <a href="#history">History</a>
            <a href="#activity">Activities</a>
          </nav>
        </div>

        <aside className={styles.raceCard} aria-label="Race calendar">
          <div className={styles.raceCardTop}>
            <span>{upcoming ? "next race" : "last target"}</span>
            <time dateTime={race.date}>{formatRunDate(race.date, true)}</time>
          </div>
          <p className={styles.raceName}>{race.name}</p>
          <div className={styles.countdown}>
            {upcoming ? (
              <>
                <strong>{daysToRace}</strong>
                <span>{daysToRace === 1 ? "day" : "days"} to go</span>
              </>
            ) : result ? <strong>{result.chipTime}</strong> : null}
          </div>
          {upcoming && (
            <div className={styles.raceCardBottom}>
              <span>goal</span>
              <strong>{marathon ? `sub ${race.goalTime.replace(/:00$/, "")} · ${race.goalPace}` : race.goalTime}</strong>
            </div>
          )}
          {firstTri ? (
            <div className={styles.raceCardBottom}>
              <span>then</span>
              <strong>Rock Hall Olympic · Jun 5, 2027</strong>
            </div>
          ) : null}
        </aside>
      </section>

      <div className={styles.weekHeading}>
        <h2>{current ? "This week" : "Last synced week"}</h2>
        <span>Week of {formatRunDate(week.weekStart, true)}</span>
      </div>
      <section className={styles.metrics} aria-label="Weekly training totals">
        <FitnessMetric
          label="swim"
          value={cross ? `${cross.swimYards.toLocaleString("en-US")} yd` : "—"}
          detail={cross ? `${cross.swims} ${cross.swims === 1 ? "swim" : "swims"} · ${cross.swimMinutes} min` : "No swim summary"}
        />
        <FitnessMetric
          label="bike"
          value={cross ? `${cross.rideMiles.toFixed(1)} mi` : "—"}
          detail={cross ? `${cross.rides} ${cross.rides === 1 ? "ride" : "rides"} · ${cross.rideMinutes} min` : "No ride summary"}
        />
        <FitnessMetric
          label="run"
          value={`${week.runMiles.toFixed(1)} mi`}
          detail={`${week.runDays} run ${week.runDays === 1 ? "day" : "days"} · ${week.longRunMiles.toFixed(1)} mi longest`}
        />
        <FitnessMetric
          label="strength"
          value={`${liftDays} ${liftDays === 1 ? "day" : "days"}`}
          detail={strengthWeek.workingSets > 0 ? `${strengthWeek.workingSets} working sets` : "No sets logged"}
        />
      </section>
      {load && load.scored > 0 ? (
        <section className={styles.load} aria-label="Estimated training load">
          <div>
            <h3>Training load</h3>
            <p>7 days through {formatRunDate(load.date)} · {load.scored} of {load.total} recordings scored</p>
          </div>
          <dl>
            <div><dt>Est. TSS</dt><dd>{Math.round(load.tss7d)}</dd></div>
            <div><dt>CTL · 42d</dt><dd>{load.ctl.toFixed(1)}</dd></div>
            <div><dt>ATL · 7d</dt><dd>{load.atl.toFixed(1)}</dd></div>
            <div><dt>AM TSB</dt><dd>{load.tsb.toFixed(1)}</dd></div>
          </dl>
        </section>
      ) : null}

      <TodayPlan
        today={today}
        health={healthWithToday}
        week={{ ...week, liftDays }}
        plan={data.trainingPlan}
      />

      <WeeklyPlan
        today={today}
        plan={data.trainingPlan}
        activities={combinedActivities}
      />

      <StrengthSnapshot
        sessions={strength}
        weekStart={mondayFor(today)}
        today={today}
      />

      <section id="history" className={styles.section} aria-labelledby="progress-title">
        <div className={styles.sectionHeading}>
          <div>
            <p>training history</p>
            <h2 id="progress-title">Distance over time.</h2>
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
        {marathon && upcoming ? <MarathonMilestones weeks={data.weeks} trainingStart={race.trainingStart} /> : null}
      </section>

      <RaceResults races={races} />

      {benchmarks.length > 0 ? (
        <section className={styles.section} aria-labelledby="benchmarks-title">
          <div className={styles.sectionHeading}>
            <div>
              <p>benchmarks</p>
              <h2 id="benchmarks-title">What the clock says.</h2>
            </div>
            <p className={styles.sectionNote}>
              These timed efforts set my running paces.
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

      <RecentActivities activities={combinedActivities} />

      <section className={`${styles.pipeline} ${styles.pipelineSingle}`} aria-labelledby="template-title">
        <div className={styles.pipelineIntro}>
          <p>try it yourself</p>
          <h2 id="template-title">Want to try the coach yourself?</h2>
          <p>
            This page runs on the same setup I use for my own training. I made a
            public version so anyone can use it without getting any of my personal
            data. Tell it what you&apos;re training for, your goals, and the shoes you
            run in. It&apos;ll build your first week and start coaching from there.
          </p>
          <a
            href="https://github.com/RohanSi4/marathon-coach-starter"
            target="_blank"
            rel="noreferrer"
          >
            get the template on GitHub →
          </a>
        </div>
      </section>

      <footer className={styles.dataFooter}>
        <SyncStatus generatedAt={data.generatedAt} />
        <span>last activity {data.health.lastActivity ? formatRunDate(data.health.lastActivity.date, true) : "not available"}</span>
        {current ? <span>{data.health.thisMonth.activeDays} active days this month · {data.health.thisYear.activeDays} this year</span> : null}
        <span>{data.health.allTime.activeDays.toLocaleString()} active days tracked</span>
        <Link href="/projects/marathon-prep-bot">how this page updates →</Link>
      </footer>
    </div>
  );
}
