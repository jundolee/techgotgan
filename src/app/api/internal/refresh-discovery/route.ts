import { revalidateTag } from "next/cache";
import { verifyRefresh } from "@/lib/refresh-signature";
import { publishGeneration } from "@/lib/data/public-edge";

export async function POST(request: Request) {
  const signature = request.headers.get("x-discovery-signature");
  if (!signature || Number(request.headers.get("content-length")) > 256) return new Response(null, { status: 401 });
  const generation = verifyRefresh(await request.text(), signature, process.env.DISCOVERY_REFRESH_SECRET);
  if (!generation) return new Response(null, { status: 401 });
  const edgeGenerationCached = await publishGeneration(generation);
  const revalidatedTags: string[] = [];
  const deferredTags: string[] = [];
  for (const tag of ["articles", "sources"]) {
    try {
      revalidateTag(tag, { expire: 0 });
      revalidatedTags.push(tag);
    } catch (error) {
      // The discovery snapshot is already committed to Supabase Storage.
      // Versioned public-edge keys and their TTLs provide a bounded fallback.
      deferredTags.push(tag);
      console.warn("Discovery tag revalidation deferred to cache TTL", tag, error instanceof Error ? error.name : "unknown");
    }
  }
  if (!edgeGenerationCached) {
    console.warn("Discovery generation marker will be loaded from the stored snapshot");
  }
  return Response.json(
    { generation, edgeGenerationCached, revalidatedTags, deferredTags },
    { headers: { "Cache-Control": "no-store" } },
  );
}
