import { kv } from "@vercel/kv";
import type { Place, StateEntry, HealthSummary } from "./types";
import type { RunningDashboard } from "./running";
import placesJson from "../content/places.json";
import statesJson from "../content/states.json";
import { addSeedPhotos } from "./travel";
import {
  isPublicStrengthSession,
  normalizePublicStrengthSessions,
  type EncryptedFitnessBatch,
  type PublicStrengthSession,
} from "./fitness-sync";
import { commitFitnessBatch, FITNESS_KEYS } from "./fitness-storage";
import { commitRunningDashboard, RUNNING_DASHBOARD_KEY, type DashboardCommit } from "./running-storage";
import { isTimestamp } from "./fitness-dates.mjs";

const PLACE_PHOTO_SEED_KEY = "places:photo-seed:v1";
const [PRIVATE_FITNESS_BATCH_KEY, PUBLIC_STRENGTH_KEY, PUBLIC_WEIGHT_KEY, STRENGTH_SYNCED_AT_KEY] = FITNESS_KEYS;

export async function getPlacesKV(): Promise<Place[]> {
  const seed = placesJson as Place[];
  try {
    const data = await kv.get<Place[]>("places");
    if (data) {
      const seeded = await kv.get<boolean>(PLACE_PHOTO_SEED_KEY);
      if (seeded) return data;

      const merged = addSeedPhotos(data, seed);
      if (merged.changed) await kv.set("places", merged.places);
      await kv.set(PLACE_PHOTO_SEED_KEY, true);
      return merged.places;
    }
    await kv.set("places", seed);
    await kv.set(PLACE_PHOTO_SEED_KEY, true);
    return seed;
  } catch {
    return seed;
  }
}

export async function setPlacesKV(places: Place[]): Promise<void> {
  await kv.set("places", places);
}

export async function getStatesKV(): Promise<StateEntry[]> {
  const seed = statesJson as StateEntry[];
  try {
    const data = await kv.get<StateEntry[]>("states");
    if (data) return data;
    await kv.set("states", seed);
    return seed;
  } catch {
    return seed;
  }
}

export async function setStatesKV(states: StateEntry[]): Promise<void> {
  await kv.set("states", states);
}

export async function getHealthKV(): Promise<HealthSummary | null> {
  const data = await kv.get<HealthSummary>("health");
  // discard if it's an old schema (missing new fields)
  if (!data || !("lastActivity" in data) || !("recentActivities" in data)) return null;
  return data;
}

export async function setHealthKV(data: HealthSummary): Promise<void> {
  await kv.set("health", data);
}

export async function getRunningDashboardKV(): Promise<RunningDashboard | null> {
  return kv.get<RunningDashboard>(RUNNING_DASHBOARD_KEY);
}

export async function commitRunningDashboardKV(data: RunningDashboard): Promise<DashboardCommit> {
  return commitRunningDashboard(kv, data);
}

export async function getBestStreakKV(): Promise<number> {
  return (await kv.get<number>("health:bestStreak")) ?? 0;
}

export async function setBestStreakKV(n: number): Promise<void> {
  await kv.set("health:bestStreak", n);
}

export async function setPrivateFitnessBatchIfNewer(
  batch: EncryptedFitnessBatch,
): Promise<boolean> {
  return commitFitnessBatch(kv, batch);
}

export async function getPrivateFitnessBatches(_limit = 1): Promise<EncryptedFitnessBatch[]> {
  const latest = await kv.get<EncryptedFitnessBatch>(PRIVATE_FITNESS_BATCH_KEY);
  return latest ? [latest] : [];
}

export type PublicStrengthFeed = {
  sessions: PublicStrengthSession[];
  // When the phone's last accepted upload was created, or null before its first.
  syncedAt: string | null;
};

/**
 * The public strength projection, or null when it cannot be read. Callers must show
 * null as "unavailable" rather than as a week with no lifts.
 */
export async function getPublicStrengthFeedKV(): Promise<PublicStrengthFeed | null> {
  try {
    const [rows, synced] = await kv.mget<[PublicStrengthSession[] | null, string | null]>(
      PUBLIC_STRENGTH_KEY,
      STRENGTH_SYNCED_AT_KEY,
    );
    const sessions = rows ?? [];
    if (!Array.isArray(sessions) || !sessions.every(isPublicStrengthSession)) return null;
    let syncedAt = isTimestamp(synced) ? synced : null;
    if (!syncedAt && rows) {
      // Uploads accepted before the sync-time key existed: derive it once from the
      // stored batch. NX keeps a newer upload that commits meanwhile.
      const latest = await kv.get<EncryptedFitnessBatch>(PRIVATE_FITNESS_BATCH_KEY);
      if (latest && isTimestamp(latest.createdAt)) {
        syncedAt = latest.createdAt;
        await kv.set(STRENGTH_SYNCED_AT_KEY, syncedAt, { nx: true }).catch(() => undefined);
      }
    }
    return { sessions: normalizePublicStrengthSessions(sessions), syncedAt };
  } catch {
    return null;
  }
}
