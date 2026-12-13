import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServiceClient } from "../src/lib/supabase/service";
import { fetchOgImage } from "../src/lib/ingestion/fetch-og-image";
import { readMaintenanceJson, writeMaintenanceJson } from "./maintenance-storage";

const STATE = "thumbnail-state.json";
const LIMIT = 40;
const CONCURRENCY = 4;
const RETRY_DELAYS = [60 * 60_000, 12 * 60 * 60_000];
type Failures = Record<string, { attempts: number; retryAt: number }>;
type Candidate = { id: string; url: string };
type Client = ReturnType<typeof createServiceClient>;

// Missing thumbnails themselves are the durable queue. Read before writing so
// that filling one page never shifts the offsets of the next page in this run.
async function findCandidates(client: Client, failures: Failures, now: number) {
  const pending = new Map<string, Candidate>();
  const missing = new Set<string>();
  const page = 500;
  for (let offset = 0; ; offset += page) {
    const { data, error } = await client.from("articles")
      .select("id,url,source:sources!inner(is_active)")
      .eq("source.is_active", true)
      .is("thumbnail_url", null)
      .order("discovered_at", { ascending: false })
      .order("id")
      .range(offset, offset + page - 1)
      .abortSignal(AbortSignal.timeout(10_000));
    if (error) throw new Error("Could not list missing feed thumbnails");
    for (const { id, url } of data) {
      missing.add(id);
      const previous = failures[id];
      if (previous && (previous.attempts > RETRY_DELAYS.length || previous.retryAt > now)) continue;
      pending.set(id, { id, url });
      if (pending.size === LIMIT) return [...pending.values()];
    }
    if (data.length < page) break;
  }
  // Only prune after a complete scan. Never forget a failure beyond the run limit.
  for (const id of Object.keys(failures)) if (!missing.has(id)) delete failures[id];
  return [...pending.values()];
}

export async function backfillFeedThumbnails(
  client: Client,
  failures: Failures,
  lookup = fetchOgImage,
  now = Date.now(),
) {
  const candidates = await findCandidates(client, failures, now);
  let updated = 0;
  let missing = 0;
  let writeErrors = 0;
  const workers = Array.from({ length: Math.min(CONCURRENCY, candidates.length) }, async () => {
    for (let article = candidates.shift(); article; article = candidates.shift()) {
      const { id, url } = article;
      const thumbnail = await lookup(url);
      if (!thumbnail) {
        const attempts = (failures[id]?.attempts ?? 0) + 1;
        failures[id] = { attempts, retryAt: now + (RETRY_DELAYS[attempts - 1] ?? 0) };
        missing++;
        continue;
      }

      // A manual edit or a second worker may have supplied a cover in the meantime.
      const { data, error } = await client.from("articles")
        .update({ thumbnail_url: thumbnail })
        .eq("id", id)
        .eq("url", url)
        .is("thumbnail_url", null)
        .select("id")
        .abortSignal(AbortSignal.timeout(10_000));
      if (error) {
        writeErrors++;
        continue;
      }
      delete failures[id];
      updated += data.length;
    }
  });
  await Promise.all(workers);
  return { updated, missing, writeErrors };
}

async function main() {
  const failures = await readMaintenanceJson<Failures>(STATE) ?? {};
  const before = JSON.stringify(failures);
  const result = await backfillFeedThumbnails(createServiceClient(), failures);
  if (JSON.stringify(failures) !== before) await writeMaintenanceJson(STATE, failures);
  console.log(JSON.stringify({ event: "feed_thumbnails", ...result }));
  if (result.writeErrors) throw new Error("Could not update some feed thumbnails");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => {
    console.error("Feed thumbnail maintenance failed. Missing covers remain queued.");
    process.exitCode = 1;
  });
}
