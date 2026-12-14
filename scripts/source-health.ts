import { sanitizeDiagnosticError } from "../src/lib/ingestion/error-message";
import { readMaintenanceJson, writeMaintenanceJson } from "./maintenance-storage";

const DAY = 86_400_000;
const HISTORY = "health-history.json";
type Counters = { attempts: number; success: number; inserted: number };
type Entry = {
  failures: number;
  empty: number;
  lastFailure?: string;
  lastError?: string;
  lastRecovery?: string;
  feedHash?: string;
  days: Record<string, Counters>;
};

type Result = {
  sourceId: string;
  ok: boolean;
  error?: string;
  infrastructureFailure?: boolean;
  found?: number;
  inserted?: number;
  notModified?: boolean;
  feedHash?: string;
};
type History = { version: 1; sources: Record<string, Entry> };

function kstDay(ms: number) {
  return new Date(ms + 9 * 3600_000).toISOString().slice(0, 10);
}

// Keep aggregates, never URLs or full feed contents. A day with a failed first
// pass and a successful retry represents two attempts, one success.
export function mergeSweep(history: History | null, results: Result[], now = Date.now()): History {
  const next: History = history ?? { version: 1, sources: {} };
  if (next.version !== 1 || !next.sources) throw new Error("Unexpected source health schema");
  const day = kstDay(now);
  const oldest = kstDay(now - 29 * DAY);
  const time = new Date(now).toISOString();
  for (const [id, entry] of Object.entries(next.sources)) {
    for (const date of Object.keys(entry.days)) if (date < oldest) delete entry.days[date];
    if (!Object.keys(entry.days).length) delete next.sources[id];
  }
  for (const result of results) {
    const entry = next.sources[result.sourceId] ??= { failures: 0, empty: 0, days: {} };
    const counters = entry.days[day] ??= { attempts: 0, success: 0, inserted: 0 };
    counters.attempts++;
    if (!result.ok) {
      if (!result.infrastructureFailure) entry.failures++;
      entry.lastFailure = time;
      entry.lastError = sanitizeDiagnosticError(result.error ?? "수집 실패")?.slice(0, 160);
      continue;
    }
    counters.success++;
    counters.inserted += result.inserted ?? 0;
    if (entry.lastFailure && (!entry.lastRecovery || entry.lastRecovery < entry.lastFailure)) {
      entry.lastRecovery = time;
    }
    entry.failures = 0;
    if (!result.notModified && result.found !== undefined) {
      entry.empty = result.found === 0 ? entry.empty + 1 : 0;
      entry.feedHash = result.feedHash;
    }
  }
  return next;
}

export async function recordSweep(summaries: Result[]) {
  if (!summaries.length) return;
  const history = mergeSweep(await readMaintenanceJson<History>(HISTORY), summaries);
  await writeMaintenanceJson(HISTORY, history);
  console.log("Updated source health", { attempted: summaries.length, tracked: Object.keys(history.sources).length });
}

type Snapshot = { generatedAt: string; sources: Record<string, {week:number}> };
export function selectFrequent(snapshot: Snapshot | null, now = Date.now()): string[] {
  // Publication time, not discovery time, prevents a one-off archive import
  // from triggering extra sweeps. The shard still enforces is_active.
  if (!snapshot || !(Date.parse(snapshot.generatedAt) >= now - 2 * DAY)) return [];
  return Object.entries(snapshot.sources).filter(([, stats]) => stats.week >= 7).map(([id]) => id);
}

export async function frequentSourceIds(): Promise<string[]> {
  return selectFrequent(await readMaintenanceJson<Snapshot>("discovery.json"));
}
