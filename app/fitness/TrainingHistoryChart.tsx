"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatRunDate } from "@/lib/fitness-dates.mjs";
import type { RunningMonth, RunningWeek, RunningYear } from "@/lib/running";
import styles from "./fitness.module.css";

type Range = "recent" | "ride" | "swim" | "year" | "all";
type Point = {
  key: string;
  label: string;
  distance: number;
  longest: number;
  detail: string;
};

function monthLabel(month: string): string {
  return new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" })
    .format(new Date(`${month}-15T12:00:00Z`));
}

function Chart({ points, sport, unit }: { points: Point[]; sport: string; unit: string }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(900);
  useEffect(() => {
    const area = scroller.current;
    if (!area) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(260, entry.contentRect.width)));
    observer.observe(area);
    return () => observer.disconnect();
  }, []);
  const height = 250;
  const baseline = 196;
  const chartHeight = 160;
  const left = 40;
  const right = 12;
  const plotWidth = width - left - right;
  const band = plotWidth / Math.max(points.length, 1);
  const step = Math.max(1, Math.ceil(57 / band));
  const barWidth = Math.min(82, band * 0.58);
  const maxValue = Math.max(...points.map((point) => point.distance), 1);
  const tickSize = Math.max(1, Math.ceil(maxValue / 4));
  const scaleMax = Math.max(tickSize, Math.ceil(maxValue / tickSize) * tickSize);
  const y = (distance: number) => baseline - (distance / scaleMax) * chartHeight;
  const ticks = Array.from(
    { length: Math.floor(scaleMax / tickSize) + 1 },
    (_, index) => index * tickSize,
  );
  const linePoints = points
    .map((point, index) => `${left + index * band + band / 2},${y(point.longest)}`)
    .join(" ");

  return (
    <div ref={scroller} className={styles.chartScroller} data-sport={sport === "ride" ? "bike" : sport}>
      <svg
        className={styles.volumeChart}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Total ${unit} and longest ${sport} in each period`}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line className={styles.gridLine} x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} />
            <text className={styles.axisLabel} x={0} y={y(tick) + 4}>{tick}</text>
          </g>
        ))}
        {points.map((point, index) => {
          const x = left + index * band + (band - barWidth) / 2;
          const barHeight = Math.max(point.distance > 0 ? 3 : 0, baseline - y(point.distance));
          return (
            <g key={point.key}>
              <rect
                className={styles.volumeBar}
                x={x}
                y={baseline - barHeight}
                width={barWidth}
                height={barHeight}
                rx={4}
              >
                <title>{point.detail}</title>
              </rect>
              {(points.length - 1 - index) % step === 0 && <text
                className={styles.weekLabel}
                x={Math.min(width - 22, left + index * band + band / 2)}
                y={225}
                textAnchor="middle"
              >
                {point.label}
              </text>}
            </g>
          );
        })}
        <polyline className={styles.longRunLine} points={linePoints} />
        {points.map((point, index) => (
          <circle
            key={`long-${point.key}`}
            className={styles.longRunDot}
            cx={left + index * band + band / 2}
            cy={y(point.longest)}
            r={point.longest > 0 ? 3.5 : 2}
          >
            <title>{`${point.longest.toFixed(unit === "yd" ? 0 : 1)} ${unit} longest ${sport}`}</title>
          </circle>
        ))}
      </svg>
    </div>
  );
}

export default function TrainingHistoryChart({
  weeks,
  months,
  years,
  dataThrough,
  weekThrough,
  peakWeekMiles,
}: {
  weeks: RunningWeek[];
  months: RunningMonth[];
  years: RunningYear[];
  dataThrough: string;
  weekThrough: string;
  peakWeekMiles: number;
}) {
  const [range, setRange] = useState<Range>("recent");
  const currentYear = dataThrough.slice(0, 4);
  const sport = range === "ride" || range === "swim" ? range : "run";
  const unit = sport === "swim" ? "yd" : "mi";
  const digits = sport === "swim" ? 0 : 1;
  const ranges: [Range, string][] = [["recent", "Run"]];
  if (weeks.some((week) => week.crossTraining)) {
    ranges.push(["ride", "Bike"], ["swim", "Swim"]);
  }
  ranges.push(["year", currentYear + " runs"], ["all", "All runs"]);
  const points = useMemo<Point[]>(() => {
    if (range === "swim" || range === "ride") {
      return weeks.slice(-8).flatMap(({ weekStart, crossTraining }) => {
        if (!crossTraining) return [];
        const swim = range === "swim";
        const distance = swim ? crossTraining.swimYards : crossTraining.rideMiles;
        const minutes = swim ? crossTraining.swimMinutes : crossTraining.rideMinutes;
        return [{
          key: weekStart,
          label: formatRunDate(weekStart),
          distance,
          longest: swim ? crossTraining.longestSwimYards : crossTraining.longestRideMiles,
          detail: `Week of ${formatRunDate(weekStart)} · ${distance} ${unit} · ${minutes} min`,
        }];
      });
    }
    if (range === "recent") {
      return weeks.slice(-8).map((week) => ({
        key: week.weekStart,
        label: formatRunDate(week.weekStart),
        distance: week.runMiles,
        longest: week.longRunMiles,
        detail: `Week of ${formatRunDate(week.weekStart)}: ${week.runMiles.toFixed(1)} miles across ${week.runDays} run days`,
      }));
    }
    if (range === "year") {
      return months.filter((month) => month.month.startsWith(currentYear)).map((month) => ({
        key: month.month,
        label: monthLabel(month.month),
        distance: month.runMiles,
        longest: month.longestRunMiles,
        detail: `${monthLabel(month.month)} ${currentYear}: ${month.runMiles.toFixed(1)} miles across ${month.runs} runs`,
      }));
    }
    return years.map((year) => ({
      key: year.year,
      label: year.year,
      distance: year.runMiles,
      longest: year.longestRunMiles,
      detail: `${year.year}: ${year.runMiles.toFixed(1)} miles across ${year.runs} runs and ${year.activities} total activities`,
    }));
  }, [currentYear, months, range, unit, weeks, years]);
  const total = points.reduce((sum, point) => sum + point.distance, 0);
  const periodLabel = range === "year" ? currentYear : range === "all" ? "lifetime" : "last 8 weeks";
  const peak = sport === "run" ? peakWeekMiles : Math.max(0, ...points.map((point) => point.distance));

  return (
    <>
      <div className={styles.chartHeader}>
        <div>
          <span>{periodLabel} · {sport} distance</span>
          <strong>{total.toLocaleString("en-US", {maximumFractionDigits: digits})}</strong>
          <small> {unit}</small>
        </div>
        <div className={styles.chartActions}>
          <div className={styles.legend} data-sport={sport === "ride" ? "bike" : sport} aria-hidden="true">
            <span><i className={styles.barKey} />total {unit}</span>
            <span><i className={styles.lineKey} />longest {sport}</span>
          </div>
          <fieldset className={styles.rangeControls}>
            <legend className="sr-only">Training history</legend>
            {ranges.map(([value, label]) => (
              <button
                type="button"
                key={value}
                className={`${styles.rangeButton} ${range === value ? styles.rangeButtonActive : ""}`}
                aria-pressed={range === value}
                onClick={() => setRange(value)}
              >
                {label}
              </button>
            ))}
          </fieldset>
        </div>
      </div>
      <Chart points={points} sport={sport} unit={unit} />
      <table className="sr-only">
        <caption>{periodLabel} {sport} history</caption>
        <thead>
          <tr><th scope="col">Period</th><th scope="col">Total {unit}</th><th scope="col">Longest {sport}</th></tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={`table-${point.key}`}>
              <th scope="row">{point.label}</th>
              <td>{point.distance.toFixed(digits)}</td>
              <td>{point.longest.toFixed(digits)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className={styles.chartFooter}>
        <span>{points[0]?.label} → {points.at(-1)?.label}</span>
        <span>{sport === "run" ? "all-time peak week" : "peak week"} · {peak.toFixed(digits)} {unit}</span>
        <span>through {formatRunDate(sport === "run" ? dataThrough : weekThrough, true)}</span>
      </div>
    </>
  );
}
