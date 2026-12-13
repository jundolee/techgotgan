import { getVerifiedUserId } from "@/lib/supabase/current-user";
import { getFeedPage } from "@/lib/data/feed-page";
import { parseFeedRequest } from "@/lib/feed-page";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const params = parseFeedRequest(new URL(request.url).searchParams);
  try {
    const result = await getFeedPage(params, await getVerifiedUserId(), request.signal);
    return Response.json(result, { headers });
  } catch {
    return Response.json({ error: "글 목록을 불러오지 못했어요." }, { status: 503, headers });
  }
}
