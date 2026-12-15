import { isTimestamp } from "./fitness-dates.mjs";
import type { PublicTrainingPlan, RunningDashboard } from "./running";

export const RUNNING_DASHBOARD_KEY = "running:dashboard";

export type PlanDecision = "updated" | "kept-newer";
export type DashboardCommit =
  | { status: "stored"; plan: PlanDecision; dashboard: RunningDashboard }
  | { status: "stale"; storedGeneratedAt: string };

function planTime(plan: PublicTrainingPlan): number | null {
  return isTimestamp(plan.publishedAt) ? Date.parse(plan.publishedAt) : null;
}

/**
 * Whether the stored plan must survive an incoming snapshot. A publish run without
 * the coach (`pnpm publish:running`) reuses the committed fallback plan, which can be
 * weeks old, and a publish with no plan at all means "unknown", not "no plan". Neither
 * may replace the live week. Order is week start first, then the plan's own publish
 * time. A plan without a publish time only replaces another without one.
 */
export function keepStoredPlan(
  incoming: PublicTrainingPlan | null | undefined,
  stored: PublicTrainingPlan | null | undefined,
): boolean {
  if (!stored) return false;
  if (!incoming) return true;
  const incomingWeek = incoming.weekStart ?? "";
  const storedWeek = stored.weekStart ?? "";
  if (incomingWeek !== storedWeek) return incomingWeek < storedWeek;
  const storedTime = planTime(stored);
  if (storedTime === null) return false;
  const incomingTime = planTime(incoming);
  return incomingTime === null || incomingTime < storedTime;
}

export function mergeDashboard(
  incoming: RunningDashboard,
  stored: RunningDashboard | null,
): DashboardCommit {
  if (stored && Date.parse(incoming.generatedAt) < Date.parse(stored.generatedAt)) {
    return { status: "stale", storedGeneratedAt: stored.generatedAt };
  }
  if (stored && keepStoredPlan(incoming.trainingPlan, stored.trainingPlan)) {
    return {
      status: "stored",
      plan: "kept-newer",
      dashboard: { ...incoming, trainingPlan: stored.trainingPlan },
    };
  }
  return { status: "stored", plan: "updated", dashboard: incoming };
}

// Write only if the snapshot read for the comparison is still the stored one, so two
// publishers racing cannot let the older one land last.
export const COMMIT_RUNNING_DASHBOARD = `
local raw = redis.call('GET', KEYS[1])
if ARGV[1] == 'missing' then
  if raw then return -1 end
else
  if not raw then return -1 end
  local generated = cjson.decode(raw).generatedAt
  if type(generated) ~= 'string' then generated = '' end
  if generated ~= ARGV[2] then return -1 end
end
redis.call('SET', KEYS[1], ARGV[3])
return 1
`;

export interface DashboardStorage {
  get<T>(key: string): Promise<T | null>;
  eval(script: string, keys: string[], args: string[]): Promise<unknown>;
}

export async function commitRunningDashboard(
  storage: DashboardStorage,
  incoming: RunningDashboard,
): Promise<DashboardCommit> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const stored = await storage.get<RunningDashboard>(RUNNING_DASHBOARD_KEY);
    const current = stored?.schemaVersion === 2 ? stored : null;
    const result = mergeDashboard(incoming, current);
    if (result.status === "stale") return result;
    const written = await storage.eval(COMMIT_RUNNING_DASHBOARD, [RUNNING_DASHBOARD_KEY], [
      stored ? "present" : "missing", typeof stored?.generatedAt === "string" ? stored.generatedAt : "", JSON.stringify(result.dashboard),
    ]);
    if (Number(written) === 1) return result;
  }
  throw new Error("Dashboard publish contention; retry");
}
