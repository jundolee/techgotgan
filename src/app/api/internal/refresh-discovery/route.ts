import { revalidateTag } from "next/cache";
import { verifyRefresh } from "@/lib/refresh-signature";
import { publishGeneration } from "@/lib/data/public-edge";

export async function POST(request: Request) {
  const signature = request.headers.get("x-discovery-signature");
  if (!signature || Number(request.headers.get("content-length")) > 256) return new Response(null, { status: 401 });
  const generation = verifyRefresh(await request.text(), signature, process.env.DISCOVERY_REFRESH_SECRET);
  if (!generation) return new Response(null, { status: 401 });
  await publishGeneration(generation);
  for (const tag of ["articles", "sources"]) revalidateTag(tag, { expire: 0 });
  return Response.json({ generation }, { headers: { "Cache-Control": "no-store" } });
}
