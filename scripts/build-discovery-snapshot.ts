import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { discoverySchema, type DiscoverySnapshot } from "../src/lib/data/discovery-snapshot";
import {
  PUBLIC_TECHNOLOGY_TERMS,
  summarizeTechnology,
  technologyIndexCandidateFilter,
  type PublicTechnologyIndexCandidateRow,
} from "../src/lib/data/technology-index";
import { createServiceClient } from "../src/lib/supabase/service";
import { writeMaintenanceJson } from "./maintenance-storage";

type Client = ReturnType<typeof createServiceClient>;
type SourceStats = DiscoverySnapshot["sources"];

export function addPublication(stats: SourceStats, sourceId: string, published: string | null, now: number) {
  const source = stats[sourceId] ??= { total: 0, latest: null, week: 0 };
  source.total++;
  // Discovery of an old post during a backfill is not a new publication.
  if (!published) return;
  const time = Date.parse(published);
  if (!Number.isFinite(time) || time > now) return;
  if (!source.latest || time > Date.parse(source.latest)) source.latest = published;
  if (time >= now - 7 * 86400_000) source.week++;
}

async function collectSourceStats(client: Client, now: number) {
  const stats: SourceStats = {};
  const { data: sources, error } = await client.from("sources").select("id");
  if (error || !sources.length) throw new Error("Could not load source IDs");
  for (const { id } of sources) stats[id] = { total: 0, latest: null, week: 0 };

  // Keyset pagination avoids the default 1,000-row ceiling and large offsets.
  let after: string | undefined;
  while (true) {
    const query = client.from("articles").select("id,source_id,published_at").order("id").limit(1000);
    if (after) query.gt("id", after);
    const { data, error } = await query;
    if (error) throw new Error("Could not read publication dates");
    if (!data.length) break;
    for (const row of data) addPublication(stats, row.source_id, row.published_at, now);
    after = data[data.length - 1].id;
  }
  return stats;
}

// Retain the same per-term candidate query, aliases and thresholds as the
// original live index, but run the fan-out once after ingestion.
async function collectTechnologies(client: Client) {
  const technologies: DiscoverySnapshot["technologies"] = {};
  const concurrency = 4;
  for (let index = 0; index < PUBLIC_TECHNOLOGY_TERMS.length; index += concurrency) {
    const batch = PUBLIC_TECHNOLOGY_TERMS.slice(index, index + concurrency);
    await Promise.all(batch.map(async (term) => {
      const { data, error } = await client.from("articles")
        .select("id,title,excerpt,published_at,discovered_at,tags,source:sources!inner(is_active)")
        .eq("source.is_active", true)
        .or(technologyIndexCandidateFilter(term))
        .order("discovered_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(1000)
        .returns<PublicTechnologyIndexCandidateRow[]>();
      if (error) throw new Error(`Could not index ${term.slug} (${error.code})`);
      const summary = summarizeTechnology(term, data);
      if (summary) technologies[term.slug] = summary;
    }));
  }
  return technologies;
}

async function main() {
  const now = Date.now();
  const client = createServiceClient(AbortSignal.timeout(240_000));
  const [sources, technologies] = await Promise.all([
    collectSourceStats(client, now),
    collectTechnologies(client),
  ]);
  // Only replace a good snapshot after every query and validation succeeds.
  const articles = Object.values(sources).reduce((count, source) => count + source.total, 0);
  const terms = Object.keys(technologies).length;
  if (!articles || !terms) throw new Error("Refusing to publish an empty discovery snapshot");
  const snapshot = discoverySchema.parse({ version: 1, generatedAt: new Date(now).toISOString(), sources, technologies });
  await writeMaintenanceJson("discovery.json", snapshot);
  console.log("Discovery snapshot published", { articles, terms, sources: Object.keys(sources).length });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Discovery build failed");
    process.exitCode = 1;
  });
}
