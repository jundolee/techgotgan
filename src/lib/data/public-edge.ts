import "server-only";

// Only public values with no session, request headers or private search terms.
// Avoid KV writes for short-lived, high-frequency reads.
export async function publicEdge<T>(name: string, seconds: number, load: () => Promise<T>): Promise<T> {
  const edge = (globalThis.caches as (CacheStorage & { default?: Cache }) | undefined)?.default;
  if (!edge) return load();
  const key = "https://www.techgotgan.co.kr/__internal/public-v2/" + encodeURIComponent(name);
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
