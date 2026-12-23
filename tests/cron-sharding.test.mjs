import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CRON_SHARD_COUNT, ingestionCycleStart, needsIngestion, sourceShard } from "../src/lib/ingestion/cron-sharding.ts";
import {
  getIngestionSweepPlan,
  isCompletedWithRecordedSourceFailures,
  isSuccessfulIngestionShardResult,
  shouldFailIngestionSweep,
} from "../scripts/ingestion-sweep-plan.ts";

test("every source has one stable shard in the configured range", () => {
  const seen = new Set();
  for (let index = 0; index < 1000; index++) {
    const id = `source-${index}`;
    const shard = sourceShard(id);
    assert.equal(shard, sourceShard(id));
    assert.ok(shard >= 0 && shard < CRON_SHARD_COUNT);
    seen.add(shard);
    assert.equal(Array.from({ length: CRON_SHARD_COUNT }, (_, candidate) => candidate)
      .filter((candidate) => candidate === shard).length, 1);
  }
  assert.equal(seen.size, CRON_SHARD_COUNT);
});

test("delayed midnight retries cannot consume the next 07:15 KST sweep", () => {
  const midnight = "2026-12-12T15:08:37.503+00:00";
  const previous = "2026-12-11T22:15:00.000Z";
  const current = "2026-12-12T22:15:00.000Z";
  assert.equal(ingestionCycleStart(new Date(midnight)), previous);
  assert.equal(ingestionCycleStart(new Date("2026-12-12T22:14:59.999Z")), previous);
  assert.equal(ingestionCycleStart(new Date(current)), current);
  assert.equal(ingestionCycleStart(new Date("2027-01-01T01:00Z")), "2026-12-31T22:15:00.000Z");
  assert.equal(needsIngestion(midnight, previous), false);
  assert.equal(needsIngestion(midnight, current), true);
  assert.equal(needsIngestion("2026-12-13T07:15:00+09:00", current), false);
  assert.equal(needsIngestion(null, current), true);
});

test("a shard with fully attempted, recorded publisher failures is partial rather than infrastructure failure", () => {
  assert.equal(isCompletedWithRecordedSourceFailures({
    ok: false,
    selected: 2,
    attempted: 2,
    succeeded: 1,
    failed: 1,
    recordedSourceFailures: 1,
    infrastructureFailures: 0,
    remaining: [],
  }, 503), true);
  assert.equal(isCompletedWithRecordedSourceFailures({
    ok: false,
    selected: 3,
    attempted: 2,
    succeeded: 0,
    failed: 1,
    recordedSourceFailures: 1,
    infrastructureFailures: 0,
    remaining: ["source-2"],
  }, 503), false);
  assert.equal(isCompletedWithRecordedSourceFailures({
    ok: false,
    selected: 1,
    attempted: 1,
    succeeded: 0,
    failed: 1,
    recordedSourceFailures: 0,
    infrastructureFailures: 1,
    remaining: [],
  }, 500), false);
  assert.equal(isCompletedWithRecordedSourceFailures({
    ok: false,
    selected: 1,
    attempted: 1,
    succeeded: 0,
    failed: 1,
    recordedSourceFailures: 0,
    infrastructureFailures: 1,
    remaining: [],
  }, 503), false);
  assert.equal(isCompletedWithRecordedSourceFailures({
    ok: false,
    selected: 2,
    attempted: 1,
    succeeded: -1,
    failed: 2,
    recordedSourceFailures: 2,
    infrastructureFailures: 0,
    remaining: [],
  }, 503), false);
  assert.equal(isSuccessfulIngestionShardResult({
    ok: true,
    selected: 2,
    attempted: 2,
    succeeded: 2,
    failed: 0,
    recordedSourceFailures: 0,
    infrastructureFailures: 0,
    remaining: [],
  }, 200), true);
  assert.equal(isSuccessfulIngestionShardResult({ ok: true }, 200), false);
  assert.equal(shouldFailIngestionSweep("first", 0, 85, 81), false);
  assert.equal(shouldFailIngestionSweep("first", 0, 4, 0), true);
  assert.equal(shouldFailIngestionSweep("retry", 0, 2, 0), false);
  assert.equal(shouldFailIngestionSweep("retry", 1, 2, 0), true);
  assert.equal(shouldFailIngestionSweep("first", 1, 85, 81), true);
});

test("pg_cron owns all six ingestion dispatches without duplicate GitHub schedules", () => {
  const workflow = readFileSync(new URL("../.github/workflows/techgotgan-maintenance.yml", import.meta.url), "utf8");
  const sql = readFileSync(new URL("../supabase/operations/techgotgan-ingestion-cron.sql", import.meta.url), "utf8");
  for (const slot of ["15 22", "15 23", "47 0", "17 1", "17 2", "17 3"]) {
    assert.ok(sql.includes(`'${slot} * * *'`));
    assert.ok(!workflow.includes(`cron: "${slot} * * *"`));
  }
  for (const task of ["ingest-first", "ingest-retry", "ingest-catchup"]) {
    assert.ok(workflow.includes(`- ${task}\n`));
    assert.ok(sql.includes(`dispatch_ingestion_task('${task}')`));
  }
  assert.match(workflow, /scripts\/build-discovery-snapshot.ts/);
  assert.match(workflow, /scripts\/backfill-feed-thumbnails.ts/);
  const first = getIngestionSweepPlan("first");
  const retry = getIngestionSweepPlan("retry");

  assert.equal(first.shards.length, CRON_SHARD_COUNT);
  assert.equal(retry.shards.length, CRON_SHARD_COUNT);
  assert.deepEqual(first.shards, Array.from({ length: CRON_SHARD_COUNT }, (_, index) => index));
  assert.equal(first.delayBetweenShards, 180_000);
  assert.equal(retry.delayBetweenShards, 60_000);
  assert.match(workflow, /cron: "45 23 \* \* \*"/);
  assert.match(workflow, /cron: "45 5 \* \* \*"/);
  assert.match(workflow, /cron: "45 11 \* \* \*"/);
  assert.match(workflow, /cron: "45 17 \* \* \*"/);
  assert.match(workflow, /cron: "15 0 \* \* \*"/);
  assert.match(workflow, /cron: "30 0 \* \* \*"/);
  assert.match(workflow, /steps\.select-task\.outputs\.task == 'ingest-catchup'/);
  const installAndSelect = workflow
    .split("      - run: npm ci")[1]
    .split("      - name: Run first or 30-minute ingestion sweep")[0];
  assert.doesNotMatch(installAndSelect, /SUPABASE_SERVICE_ROLE_KEY|OPENAI_API_KEY|PINECONE_API_KEY/);
  const ingestionSteps = workflow
    .split("      - name: Run first or 30-minute ingestion sweep")[1]
    .split("      - name: Process summaries from this ingestion run")[0];
  assert.doesNotMatch(ingestionSteps, /OPENAI_API_KEY/);
  assert.match(ingestionSteps, /OPENAI_SUMMARY_ENABLED: \$\{\{ vars\.OPENAI_SUMMARY_ENABLED \|\| 'false' \}\}/);
  assert.match(ingestionSteps, /MIRROR_THUMBNAILS_ENABLED: "false"/);
  const immediateSummaryStep = workflow
    .split("      - name: Process summaries from this ingestion run")[1]
    .split("      - name: Skip ingestion summary worker when disabled")[0];
  assert.match(immediateSummaryStep, /startsWith\(steps\.select-task\.outputs\.task, 'ingest-'\)/);
  assert.match(immediateSummaryStep, /OPENAI_API_KEY: \$\{\{ secrets\.OPENAI_API_KEY \}\}/);
  assert.match(immediateSummaryStep, /npm run cron:summaries/);
  assert.match(workflow, /SUPABASE_SECRET_KEY: \$\{\{ secrets\.SUPABASE_SECRET_KEY \}\}/);
  assert.match(workflow, /OPENAI_SUMMARY_ENABLED: "true"/);
  assert.match(workflow, /steps\.select-task\.outputs\.task == 'summaries' && vars\.OPENAI_SUMMARY_ENABLED == 'true'/);
  assert.match(workflow, /steps\.select-task\.outputs\.task == 'indexnow' && vars\.INDEXNOW_ENABLED == 'true'/);
  assert.match(workflow, /cleanup-thumbnails/);
  assert.match(workflow, /cleanup-thumbnails-audit/);
  assert.match(workflow, /inspect-source-errors/);
  assert.match(workflow, /repair-d2-source/);
  assert.match(workflow, /SOURCE_DIAGNOSTIC_IDS: "d489e2a3-d227-4bf0-ab1d-894cb8eac51a/);
  assert.match(workflow, /SOURCE_REPAIR_APPROVED: "true"/);
  assert.match(workflow, /ORPHAN_THUMBNAIL_EXPECTED_COUNT: "214"/);
  assert.match(workflow, /ORPHAN_THUMBNAIL_EXPECTED_DIGEST: \$\{\{ vars\.ORPHAN_THUMBNAIL_EXPECTED_DIGEST \}\}/);
  assert.match(workflow, /ORPHAN_THUMBNAIL_EXPECTED_INVENTORY_DIGEST: \$\{\{ vars\.ORPHAN_THUMBNAIL_EXPECTED_INVENTORY_DIGEST \}\}/);
  assert.match(workflow, /ORPHAN_THUMBNAIL_DRY_RUN: "true"/);
  assert.match(workflow, /npm run cleanup:orphan-thumbnails/);
  assert.match(workflow, /--proto '=https' --proto-redir '=https'/);
  const vercelConfig = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.equal("crons" in vercelConfig, false);
});
