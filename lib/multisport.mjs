// Shared by the local FIT exporter and the public ingest route. Keep the public
// projection explicit: raw FIT records and private coaching context stay local.
const METERS_PER_YARD = 0.9144;
const METERS_PER_MILE = 1609.344;
const positive = (value) => Number.isFinite(value) && value > 0;
const rounded = (value) => positive(value) && value >= 0.5 ? Math.round(value) : undefined;

export function sportMetrics(activity) {
  if (activity.type === "Ride") {
    return {
      ride: {
        indoor: activity.trainer === true,
        watts: rounded(activity.average_watts),
        normalizedWatts: rounded(activity.weighted_average_watts),
        rpm: rounded(activity.average_cadence),
      },
    };
  }
  if (activity.type === "Swim") {
    const pool = activity.swim;
    const hasLengths = (pool?.unit === "yd" || pool?.unit === "m") && positive(pool.distance);
    if (!hasLengths && !positive(activity.distance)) return {};
    // No pace from elapsed pool time. It includes rest at the wall.
    return {
      swim: {
        unit: hasLengths ? pool.unit : "m",
        distance: Math.round(hasLengths ? pool.distance : activity.distance),
        pacePer100Sec: hasLengths ? rounded(pool.pacePer100Sec) : undefined,
        continuous: hasLengths ? rounded(pool.longestContinuous) : undefined,
        swolf: hasLengths ? rounded(pool.swolf) : undefined,
      },
    };
  }
  if (activity.type === "Run" && positive(activity.distance) && positive(activity.moving_time)) {
    return { paceSecondsPerMile: Math.round(activity.moving_time * METERS_PER_MILE / activity.distance) };
  }
  return {};
}

// Use complete weeks from the archive, never the short "recent activities" list.
// Convert mixed pools once, before rounding, and retain native units on each swim.
export function crossTrainingWeek(activities) {
  const rides = activities.filter((activity) => activity.type === "Ride");
  const swims = activities.filter((activity) => activity.type === "Swim");
  const minutes = (sessions) => Math.round(sessions.reduce((sum, a) => sum + (a.moving_time ?? 0), 0) / 60);
  const distance = (sessions, unit) => sessions.reduce((sum, a) => sum + (a.distance || 0), 0) / unit;
  const longest = (sessions, unit) => Math.max(0, ...sessions.map((a) => a.distance || 0)) / unit;
  return {
    rides: rides.length,
    rideMinutes: minutes(rides),
    rideMiles: Number(distance(rides, METERS_PER_MILE).toFixed(2)),
    longestRideMiles: Number(longest(rides, METERS_PER_MILE).toFixed(2)),
    swims: swims.length,
    swimMinutes: minutes(swims),
    swimYards: Math.round(distance(swims, METERS_PER_YARD)),
    longestSwimYards: Math.round(longest(swims, METERS_PER_YARD)),
  };
}

function numericFields(value, fields) {
  return value && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).every((field) => fields.includes(field)
      && Number.isFinite(value[field]) && value[field] >= 0);
}

export function isPublicLoad(load) {
  if (!load || typeof load.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(load.date)) return false;
  const { date, tsb, ...scores } = load;
  const fields = ["tss7d", "ctl", "atl", "scored", "total"];
  return Number.isFinite(tsb) && numericFields(scores, fields)
    && fields.every((field) => Object.hasOwn(scores, field))
    && Number.isInteger(scores.scored) && Number.isInteger(scores.total)
    && scores.scored <= scores.total;
}

// Charts share the summary's units and add only the daily score. Contiguous
// local dates keep missing imports distinct from a genuine day off.
export function validLoadHistory(rows, summary) {
  if (!Array.isArray(rows) || rows.length > 84 || !isPublicLoad(summary)) return false;
  const end = Date.parse(summary.date);
  if (!Number.isFinite(end) || !rows.length) return false;
  return rows.every((row, i) => {
    if (!row || typeof row !== "object" || "tss7d" in row) return false;
    const { tss, ...rest } = row;
    const day = new Date(end - (rows.length - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return rest.date === day && isPublicLoad({ ...rest, tss7d: tss });
  }) && ["ctl", "atl", "tsb"].every(key => rows.at(-1)[key] === summary[key]);
}

export function validCrossTraining(week) {
  if (week == null) return false;
  if (week.crossTraining === undefined) return true;
  const fields = [
    "rides", "rideMinutes", "rideMiles", "longestRideMiles",
    "swims", "swimMinutes", "swimYards", "longestSwimYards",
  ];
  return numericFields(week.crossTraining, fields)
    && fields.every((field) => Object.hasOwn(week.crossTraining, field));
}

export function validSportMetrics(activity) {
  if (!activity || typeof activity !== "object" || Array.isArray(activity)) return false;
  const fields = [
    "sport", "name", "date", "movingMins", "distanceMi", "averageHeartRate",
    "calories", "paceSecondsPerMile", "ride", "swim",
  ];
  if (!Object.keys(activity).every((key) => fields.includes(key))) return false;
  if (activity.ride !== undefined) {
    if (activity.sport !== "Ride" || typeof activity.ride?.indoor !== "boolean") return false;
    const { indoor, ...metrics } = activity.ride;
    if (!numericFields(metrics, ["watts", "normalizedWatts", "rpm"])) return false;
  }
  if (activity.swim !== undefined) {
    if (activity.sport !== "Swim" || !positive(activity.swim?.distance)) return false;
    const { unit, ...metrics } = activity.swim;
    if (unit !== "yd" && unit !== "m") return false;
    if (!numericFields(metrics, ["distance", "pacePer100Sec", "continuous", "swolf"])) return false;
  }
  return activity.paceSecondsPerMile === undefined
    || (activity.sport === "Run" && positive(activity.paceSecondsPerMile));
}
