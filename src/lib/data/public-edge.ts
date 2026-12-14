import "server-only";
import { cache } from "react";
import { getCloudflareContext } from "@opennextjs/cloudflare";

const EPOCH = "techgotgan:public-generation";
let memo: { value: string; expires: number } | undefined;

export async function publishGeneration(value: string) {
  const store = getCloudflareContext().env.NEXT_INC_CACHE_KV;
  if (!store) throw new Error("No edge generation store");
  await store.put(EPOCH, value);
  memo = { value, expires: Date.now() + 30000 };
}

// Cache names are shared across all edge locations. Deleting a Workers Cache
// entry from the refresh request would only invalidate the runner's region.
export const generationKey = cache(async () => {
  if (memo && memo.expires > Date.now()) return memo.value;
  try {
    const store = getCloudflareContext().env.NEXT_INC_CACHE_KV;
    const value = await store?.get(EPOCH, { cacheTtl: 30 }) ?? "initial";
    memo = { value, expires: Date.now() + 30000 };
    return value;
  } catch { return memo?.value ?? "initial"; }
});

// Only public values with no session, request headers or private search terms.
// Avoid KV writes for short-lived, high-frequency reads.
export async function publicEdge<T>(name: string, seconds: number, load: () => Promise<T>): Promise<T> {
  const edge = (globalThis.caches as (CacheStorage & { default?: Cache }) | undefined)?.default;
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
