import { generationKey } from "./public-edge";
import "server-only";
import { cache } from "react";
import { z } from "zod";
import { getSupabaseServiceHeaders, getSupabaseServiceKey } from "../supabase/service-key";
import { MAX_PUBLIC_TECHNOLOGY_ARTICLES, MIN_PUBLIC_TECHNOLOGY_INDEX_ARTICLES } from "./technology-index";

const date = z.iso.datetime({ offset: true });
export const discoverySchema = z.object({
  version: z.literal(1),
  generatedAt: date,
  fingerprint: z.string().optional(),
  blogs: z.array(z.object({
    source_id: z.string(), latest_article_title: z.string().nullable(),
    has_articles: z.boolean(), last_modified: date.nullable(),
  })).optional(),
  categories: z.array(z.object({
    category_id: z.string(), article_count: z.number(), last_modified: date.nullable(),
  })).optional(),
  technologies: z.record(z.string(), z.object({
    articleCount: z.int().min(MIN_PUBLIC_TECHNOLOGY_INDEX_ARTICLES).max(MAX_PUBLIC_TECHNOLOGY_ARTICLES),
    lastModified: date.nullable(),
    representative: z.object({ id: z.string(), title: z.string() }),
  })),
  sources: z.record(z.string(), z.object({
    total: z.int().nonnegative(),
    latest: date.nullable(),
    week: z.int().nonnegative(),
  })),
});

export type DiscoverySnapshot = z.infer<typeof discoverySchema>;

// A single private object contains only public aggregates. Do not cache the
// authenticated response in a browser or expose the storage key to clients.
export const getDiscoverySnapshot = cache(async (): Promise<DiscoverySnapshot | null> => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = getSupabaseServiceKey();
  if (!url || !key) return null;
  // Use the local edge cache for validated public aggregates only. KV has
  // a daily write quota and a miss must never block the directory.
  const edge = (globalThis.caches as (CacheStorage & { default?: Cache }) | undefined)?.default;
  const cacheKey = "https://www.techgotgan.co.kr/__internal/discovery-v2/" + await generationKey();
  try {
    const hit = await edge?.match(cacheKey);
    if (hit) return discoverySchema.parse(await hit.json());
  } catch { /* fetch from storage */ }
  try {
    const result = await fetch(`${url}/storage/v1/object/techgotgan-maintenance/discovery.json`, {
      headers: getSupabaseServiceHeaders(key),
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
      redirect: "manual",
    });
    if (!result.ok) {
      await result.body?.cancel();
      console.warn("Discovery snapshot unavailable", result.status);
      return null;
    }
    const snapshot = discoverySchema.safeParse(await result.json());
    if (snapshot.success) {
      try {
        await edge?.put(cacheKey, Response.json(snapshot.data, { headers: { "Cache-Control": "public, max-age=300" } }));
      } catch { /* the current request can use the validated data */ }
      return snapshot.data;
    }
    console.warn("Discovery schema issue", snapshot.error.issues[0]?.code);
  } catch (error) {
    console.warn("Discovery request failed", error instanceof Error ? error.name : "unknown");
    // No token-bearing headers or upstream response bodies in public logs.
  }
  console.warn("Discovery snapshot invalid or timed out");
  return null;
});
