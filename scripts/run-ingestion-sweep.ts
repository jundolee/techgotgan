import { ingestionCycleStart, ingestionWindowStart } from "@/lib/ingestion/cron-sharding";
import { hydrateFeedValidators, snapshotFeedValidators, type FeedValidator } from "@/lib/ingestion/feed-validators";
import { readMaintenanceJson, writeMaintenanceJson } from "./maintenance-storage";
import { setTimeout as delay } from "node:timers/promises";
import { recordSweep, frequentSourceIds } from "./source-health";
import { runCronShard, type SourceResult } from "@/lib/ingestion/run-cron-shard";
import {
  getIngestionSweepPlan,
  isCompletedWithRecordedSourceFailures,
  isSuccessfulIngestionShardResult,
  shouldFailIngestionSweep,
  type IngestionShardResult,
} from "./ingestion-sweep-plan";

async function main() {
  const sweepArg = process.argv[2] ?? "";
  const options = new Set(process.argv.slice(3));
  const dryRun = options.has("--dry-run");
  const fast = options.has("--fast");
  const refresh30m = options.has("--refresh-30m");
  const plan = getIngestionSweepPlan(sweepArg);
  if (refresh30m && options.has("--frequent")) {
    throw new Error("The 30-minute refresh window cannot be combined with --frequent");
  }
  const delayBetweenShards = fast ? 0 : plan.delayBetweenShards;
  if (dryRun) {
    console.log(JSON.stringify({ ...plan, delayBetweenShards, totalSpacingMs: (plan.shards.length - 1) * delayBetweenShards }));
    return;
  }

  const frequent = options.has("--frequent");
  const only = frequent ? new Set(await frequentSourceIds()) : undefined;
  if (only) console.log("High frequency candidates", only.size);
  if (only?.size === 0) return;
  // Manual audit populates the dashboard without clearing successful checks
  // or hammering a publisher on repeated dispatches.
  const interval = frequent ? 4 : options.has("--audit") ? 2 : 0;
  const now = new Date();
  const cycleStart = refresh30m
    ? ingestionWindowStart(now, 30)
    : interval
      ? new Date(now.getTime() - interval * 3600_000).toISOString()
      : ingestionCycleStart(now);
  const summaries: SourceResult[] = [];
  console.log("Ingestion cycle", cycleStart);
  let previous: Record<string, FeedValidator> | undefined;
  try {
    previous = await readMaintenanceJson<Record<string, FeedValidator>>("validators.json") ?? {};
    hydrateFeedValidators(previous);
  } catch {
    console.warn("::warning::Could not load feed validators. Running full requests.");
  }

  let failedShards = 0;
  let partialShards = 0;
  let attemptedSources = 0;
  let succeededSources = 0;
  let recordedSourceFailures = 0;
  for (const shard of plan.shards) {
    const response = await runCronShard(shard, plan.sweep, cycleStart, {cli:true, only});
    const result = await response.json() as IngestionShardResult & { summaries?: SourceResult[] };
    if (result.summaries) summaries.push(...result.summaries);
    const successfulShard = isSuccessfulIngestionShardResult(result, response.status);
    const completedWithSourceFailures = isCompletedWithRecordedSourceFailures(result, response.status);
    const completed = successfulShard || completedWithSourceFailures;
    const failed = !completed;
    if (failed) failedShards += 1;
    if (completed) {
      attemptedSources += result.attempted!;
      succeededSources += result.succeeded!;
      recordedSourceFailures += result.recordedSourceFailures!;
    }
    if (completedWithSourceFailures) {
      partialShards += 1;
      console.warn(`Cron ${plan.sweep} shard ${shard} completed with ${result.failed} recorded source failure(s)`);
    }

    console.log(JSON.stringify({
      sweep: plan.sweep,
      shard,
      status: response.status,
      ok: completed,
      partial: completedWithSourceFailures,
      attempted: result.attempted ?? 0,
      succeeded: result.succeeded ?? 0,
      failed: result.failed ?? 0,
      remaining: result.remaining?.length ?? 0,
      ...(result.error ? { error: result.error } : {}),
    }));

    if (shard < plan.shards.length - 1) await delay(delayBetweenShards);
  }
  if (previous && attemptedSources) {
    const validators = snapshotFeedValidators();
    console.log("Conditional feed validators", Object.keys(validators).length);
    if (JSON.stringify(previous) !== JSON.stringify(validators)) {
      try {
        await writeMaintenanceJson("validators.json", validators);
      } catch {
        console.warn("::warning::Could not save feed validators. Previous validators retained.");
      }
    }
  }
  await recordSweep(summaries);
  if (partialShards > 0) {
    console.warn(`${recordedSourceFailures} source failure(s) were recorded in the database across ${partialShards} completed shard(s)`);
  }
  if (shouldFailIngestionSweep(plan.sweep, failedShards, attemptedSources, succeededSources)) {
    throw new Error(`${failedShards} ${plan.sweep} infrastructure/incomplete shard(s); ${succeededSources}/${attemptedSources} source(s) succeeded`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Ingestion sweep failed");
  process.exitCode = 1;
});
