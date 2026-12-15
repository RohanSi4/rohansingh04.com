import { fitnessDate, formatRunDate, formatSyncTime } from "@/lib/fitness-dates.mjs";
import styles from "./fitness.module.css";

type SyncStatusProps = {
  generatedAt: string;
  now?: number;
};

export function syncStatusLabel(generatedAt: string, now = Date.now()) {
  const syncedAt = new Date(generatedAt);
  const ageMinutes = (now - syncedAt.getTime()) / 60_000;
  if (!Number.isFinite(ageMinutes)) return { tone: "delayed", label: "sync time unknown", exact: null };
  const exact = formatSyncTime(generatedAt);
  const hours = Math.floor(ageMinutes / 60);
  // The date is the athlete's local day, not the UTC day of the timestamp: an
  // evening publish in New York is already tomorrow in UTC.
  const label = ageMinutes < 60
    ? `updated ${Math.max(1, Math.floor(ageMinutes))} min ago`
    : hours < 24
      ? `updated ${hours}h ago`
      : `last updated ${formatRunDate(fitnessDate(syncedAt))}`;
  const tone = hours < 8 ? "fresh" : hours < 30 ? "recent" : "delayed";
  return { tone, label, exact };
}

export function SyncStatus({ generatedAt, now }: SyncStatusProps) {
  const { tone, label, exact } = syncStatusLabel(generatedAt, now);
  return (
    <span className={[styles.syncStatus, styles[`syncStatus_${tone}`]].filter(Boolean).join(" ")}>
      <i aria-hidden="true" />
      {exact ? <time dateTime={generatedAt} title={`Coach data published ${exact}`}>{label}</time> : label}
    </span>
  );
}
