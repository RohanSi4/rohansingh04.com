"use client";

import { useState } from "react";
import type { DailyTrainingLoad, RunningDashboard } from "@/lib/running";
import styles from "./fitness.module.css";

const series = [
  { key: "ctl", label: "Fitness", code: "CTL", name: "Chronic training load" },
  { key: "atl", label: "Fatigue", code: "ATL", name: "Acute training load" },
  { key: "tsb", label: "Form", code: "TSB", name: "Training stress balance" },
] as const;

const tickDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const printDate = (date: string) => tickDate.format(new Date(date));
const signed = (value: number) => (value > 0 ? "+" : "") + value.toFixed(1);

type Props = {
  load: NonNullable<RunningDashboard["load"]>;
  history: DailyTrainingLoad[];
};

export function LoadChart({ load, history }: Props) {
  const [weeks, setWeeks] = useState(8);
  const [focus, setFocus] = useState<number | null>(null);
  const data = history.slice(-weeks * 7);
  const last = data.length - 1;
  const point = focus !== null ? data[focus] : undefined;
  const values = point ?? load;
  const days = data.flatMap(row => [row.ctl, row.atl, row.tsb]);
  const top = Math.max(25, Math.ceil(Math.max(...days) / 25) * 25);
  const bottom = Math.min(0, Math.floor(Math.min(...days) / 25) * 25);
  const ticks = Array.from({ length: (top - bottom) / 25 + 1 }, (_, i) => top - 25 * i);
  const x = (i: number) => 100 * (i + 0.5) / data.length;
  const y = (value: number) => 100 * (top - value) / (top - bottom);
  const peak = Math.max(1, ...data.map(row => row.tss));

  return (
    <section id="load" className={styles.load} aria-labelledby="load-title">
      <header className={styles.panelHeader}>
        <h2 id="load-title">Training load</h2>
        {data.length > 1 && (
          <div className={styles.period} role="group" aria-label="Load history">
            {[4, 8, 12].map(n => (
              <button type="button" key={n} aria-pressed={weeks === n}
                onClick={() => { setWeeks(n); setFocus(null); }}>{n}w</button>
            ))}
          </div>
        )}
      </header>
      <dl className={styles.loadStats}>
        {series.map(({ key, label, code, name }) => (
          <div key={key} data-series={key}>
            <dt><i />{label} <abbr title={name}>{code}</abbr></dt>
            <dd>{key === "tsb" ? signed(values[key]) : values[key].toFixed(1)}</dd>
          </div>
        ))}
        <div data-series="tss">
          <dt><i />{point ? "Daily" : "7-day"} <abbr title="Training stress score">TSS</abbr></dt>
          <dd>{point ? point.total > 0 && !point.scored ? "—" : Math.round(point.tss) : load.tss7d}</dd>
        </div>
      </dl>
      {data.length > 1 && (
        <div className={styles.plot}>
          <div className={styles.lines} aria-hidden="true">
            {ticks.map(t => <div className={styles.tick} data-zero={t === 0} key={t} style={{ top: y(t) + "%" }}><span>{t}</span></div>)}
            <svg viewBox="0 0 1000 200" preserveAspectRatio="none">
              {series.map(({ key }) => (
                <polyline key={key} data-series={key} fill="none" vectorEffect="non-scaling-stroke"
                  points={data.map((row, index) => x(index) * 10 + "," + y(row[key]) * 2).join(" ")} />
              ))}
            </svg>
            {series.map(({ key }) => (
              <i key={key} data-series={key} style={{ left: x(focus ?? last) + "%", top: y(values[key]) + "%" }} />
            ))}
          </div>
          <div className={styles.daily} aria-hidden="true">
            {data.map(row => (
              <span key={row.date} data-gap={row.scored < row.total}
                style={{ height: Math.max(row.total > 0 ? 8 : 0, 100 * row.tss / peak) + "%" }} />
            ))}
          </div>
          {focus !== null && <span className={styles.crosshair} aria-hidden="true" style={{ left: x(focus) + "%" }} />}
          <input type="range" aria-label="Explore daily training load" className={styles.scrub}
            min={0} max={last} value={focus ?? last}
            aria-valuetext={point
              ? `${printDate(point.date)}, fitness ${point.ctl}, fatigue ${point.atl}, form ${point.tsb}, ${point.tss} estimated TSS`
              : printDate(load.date)}
            onChange={event => setFocus(Number(event.currentTarget.value))}
            onFocus={() => setFocus(focus ?? last)}
            onBlur={() => setFocus(null)}
            onPointerMove={event => {
              if (event.pointerType !== "mouse") return;
              const rect = event.currentTarget.getBoundingClientRect();
              setFocus(Math.max(0, Math.min(last, Math.floor((event.clientX - rect.left) * data.length / rect.width))));
            }}
            onPointerLeave={event => { if (event.pointerType === "mouse") setFocus(null); }}
            onKeyDown={event => {
              if (event.key === "Escape") {
                setFocus(null);
                event.currentTarget.blur();
              }
            }}
          />
          <div className={styles.xLabels} aria-hidden="true">
            {[0, 0.25, 0.5, 0.75, 1].map(n => <span key={n}>{printDate(data[Math.round(last * n)].date)}</span>)}
          </div>
        </div>
      )}
      <div className={styles.coverage}>
        <span>{point ? printDate(point.date) : "7 days to " + printDate(load.date)} · {values.total
          ? `${values.scored} of ${values.total} recordings scored` : "No workouts recorded"}</span>
        <details>
          <summary>How it works</summary>
          <p>Daily bars show estimated training stress (TSS). Stripes mark incomplete effort data.
            Fitness averages 42 days of load, fatigue averages 7, and morning form is yesterday’s
            fitness minus fatigue. HR and perceived effort fill in when threshold data is missing.</p>
        </details>
      </div>
    </section>
  );
}
