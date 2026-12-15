import { getVerifiedUserId } from "@/lib/supabase/current-user";
import { getFeedPage, parseContinuation } from "@/lib/data/feed-page";
import { FEED_CONTINUATION, parseFeedRequest, validFeedPage } from "@/lib/feed-page";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const params = parseFeedRequest(new URL(request.url).searchParams);
  try {
    const hint = parseContinuation(request.headers.get(FEED_CONTINUATION), params);
    const result = await getFeedPage(params, await getVerifiedUserId(), request.signal, hint);
    return Response.json({ ...result, page: validFeedPage(params, result.total) }, { headers });
  } catch {
    return Response.json({ error: "글 목록을 불러오지 못했어요." }, { status: 503, headers });
  }
}
