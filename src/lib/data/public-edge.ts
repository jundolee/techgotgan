import "server-only";
import { cache } from "react";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getSupabaseServiceHeaders, getSupabaseServiceKey } from "../supabase/service-key";

const EPOCH = "techgotgan:public-generation";
const GENERATION_CACHE_URL = "https://www.techgotgan.co.kr/__internal/public-generation-v1";
const GENERATION_TTL_SECONDS = 30;
const GENERATION_TTL_MS = GENERATION_TTL_SECONDS * 1000;
let memo: { value: string; expires: number } | undefined;

function edgeCache(): Cache | undefined {
  return (globalThis.caches as (CacheStorage & { default?: Cache }) | undefined)?.default;
}

function isGeneration(value: unknown): value is string {
  return typeof value === "string" && value.length <= 80 && Number.isFinite(Date.parse(value));
}

async function readCachedGeneration(): Promise<string | null> {
  try {
    const response = await edgeCache()?.match(GENERATION_CACHE_URL);
    if (!response) return null;
    const value = await response.text();
    return isGeneration(value) ? value : null;
  } catch { return null; }
}

async function readSnapshotGeneration(): Promise<string | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = getSupabaseServiceKey();
  if (!url || !key) return null;
  try {
    const response = await fetch(`${url}/storage/v1/object/techgotgan-maintenance/discovery.json`, {
      headers: getSupabaseServiceHeaders(key),
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
      redirect: "error",
    });
    if (!response.ok) {
      await response.body?.cancel();
      return null;
    }
    const snapshot = await response.json() as { generatedAt?: unknown };
    return isGeneration(snapshot.generatedAt) ? snapshot.generatedAt : null;
  } catch { return null; }
}

async function cacheGeneration(value: string): Promise<boolean> {
  const edge = edgeCache();
  if (!edge) return false;
  try {
    await edge.put(GENERATION_CACHE_URL, new Response(value, {
      headers: {
        "Cache-Control": `public, max-age=${GENERATION_TTL_SECONDS}`,
        "Content-Type": "text/plain; charset=utf-8",
      },
    }));
    return true;
  } catch { return false; }
}

/**
 * The snapshot is committed to Supabase Storage before this runs. Keep the
 * current POP's marker fresh, but do not make a successful snapshot depend on
 * a Cloudflare KV write quota. Other POPs read the snapshot generation on a
 * short cache miss and rotate their public-cache keys from that source.
 */
export async function publishGeneration(value: string): Promise<boolean> {
  if (!isGeneration(value)) return false;
  memo = { value, expires: Date.now() + GENERATION_TTL_MS };
  return cacheGeneration(value);
}

// Cache names are shared across all edge locations only after each POP learns
// the stored snapshot generation. The local Cache API marker is short-lived;
// Supabase Storage is authoritative, and KV is a last-resort stale fallback.
export const generationKey = cache(async () => {
  if (memo && memo.expires > Date.now()) return memo.value;

  const cached = await readCachedGeneration();
  if (cached) {
    memo = { value: cached, expires: Date.now() + GENERATION_TTL_MS };
    return cached;
  }

  const snapshotGeneration = await readSnapshotGeneration();
  if (snapshotGeneration) {
    memo = { value: snapshotGeneration, expires: Date.now() + GENERATION_TTL_MS };
    await cacheGeneration(snapshotGeneration);
    return snapshotGeneration;
  }

  try {
    const store = getCloudflareContext().env.NEXT_INC_CACHE_KV;
    const value = await store?.get(EPOCH, { cacheTtl: GENERATION_TTL_SECONDS });
    if (isGeneration(value)) {
      memo = { value, expires: Date.now() + GENERATION_TTL_MS };
      return value;
    }
  } catch { /* fall through to bounded public-cache expiry */ }
  return memo?.value ?? "initial";
});

// Only public values with no session, request headers or private search terms.
// Avoid KV writes for short-lived, high-frequency reads.
export async function publicEdge<T>(name: string, seconds: number, load: () => Promise<T>): Promise<T> {
  const edge = edgeCache();
  if (!edge) return load();
  const key = "https://www.techgotgan.co.kr/__internal/public-v3/" + await generationKey() + "/" + encodeURIComponent(name);
  try {
    const hit = await edge.match(key);
    if (hit) return await hit.json() as T;
  } catch { /* fetch from origin */ }
  const value = await load();
  try {
    await edge.put(key, Response.json(value, { headers: { "Cache-Control": "public, max-age=" + seconds } }));
  } catch { /* cache misses must not break browsing */ }
  return value;
}
