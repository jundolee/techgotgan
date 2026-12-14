import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import {
  feedParams, FeedCounts, FeedPageCache, parseFeedRequest, validFeedPage,
} from "../src/lib/feed-page";
import { buildFeedQuery, getFeedPage, parseContinuation } from "../src/lib/data/feed-page";

const source = "af4885ef-4794-4488-be72-5cd726f75643";
const query = parseFeedRequest(new URLSearchParams({ source, page: "2" }));

function mockRest(t: TestContext, responses: Response[]) {
  const previous = { ...process.env };
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.test";
  process.env.SUPABASE_SECRET_KEY = "test-key";
  t.after(() => {
    for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY"]) {
      if (previous[k] === undefined) delete process.env[k];
      else process.env[k] = previous[k];
    }
  });
  const calls: { params: URLSearchParams; count: string | null }[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    calls.push({ params: new URL(url).searchParams, count: new Headers(init.headers).get("prefer") });
    const response = responses.shift();
    assert.ok(response, "unexpected query");
    return response;
  });
  return calls;
}

test("WATCHA page 2 recovers all 11 rows without a second exact count", async t => {
  const calls = mockRest(t, [
    new Response(null, { status: 416, headers: { "Content-Range": "*/11" } }),
    Response.json(Array.from({ length: 11 }, (_, i) => ({ id: String(i) }))),
  ]);
  const feed = await getFeedPage(query, null);
  assert.equal(feed.total, 11);
  assert.equal(validFeedPage(query, feed.total), 1);
  assert.equal(feed.articles.length, 11);
  assert.deepEqual(calls.map(c => [c.params.get("offset"), c.count]), [["30", "count=exact"], ["0", null]]);
  assert.ok(calls.every(c => c.params.get("source_id") === "in.(" + source + ")"));
});

test("expired totals, changed sources and read state cannot share a continuation", t => {
  const counts = new FeedCounts();
  const cache = new FeedPageCache();
  let time = 0;
  t.mock.method(Date, "now", () => time);
  counts.remember({ ...query, page: 1 }, 44);
  assert.deepEqual(counts.continuation(query, cache), { total: 44 });
  assert.equal(counts.continuation({ ...query, sourceId: "all" }, cache), undefined);
  assert.equal(counts.continuation({ ...query, filter: "favorite" }, cache), undefined);
  assert.equal(counts.continuation({ ...query, query: "react" }, cache), undefined);
  time = 60_001;
  assert.equal(counts.continuation(query, cache), undefined);
});

test("stale count on a shrinking filtered feed retries once then loads the real last page", async t => {
  const calls = mockRest(t, [
    Response.json([]),
    new Response(null, { status: 416, headers: { "Content-Range": "*/31" } }),
    Response.json([{ id: source, saved: [{article_id: source}] }]),
  ]);
  const request = { ...query, page: 9, filter: "favorite" as const };
  const result = await getFeedPage(request, "owner", undefined, { total: 250 });
  assert.equal(validFeedPage(request, result.total), 2);
  assert.equal(result.articles[0].is_favorite, true);
  assert.deepEqual(calls.map(c => c.count), [null, "count=exact", null]);
  assert.ok(calls.every(c => c.params.get("saved.user_id") === "eq.owner" && c.params.get("saved") === "not.is.null"));
});

test("deep adjacent pages use a validated cursor with microseconds and NULL dates, jumps retain offset", async t => {
  const after = { id: source, published_at: null, discovered_at: "2026-12-14T01:23:45.678912+00:00" };
  const request = { ...query, page: 11 };
  const counts = new FeedCounts();
  const cache = new FeedPageCache();
  counts.remember(request, 350);
  assert.deepEqual(counts.continuation(request, cache), { total: 350 });
  const calls = mockRest(t, [Response.json(Array(30).fill(after)), Response.json(Array(30).fill(after))]);
  const previous = { ...query, page: 10 };
  cache.set(feedParams(previous), await getFeedPage(previous, null, undefined, { total: 350 }));
  const hint = parseContinuation(JSON.stringify(counts.continuation(request, cache)), request);
  assert.deepEqual(hint, { total: 350, after });
  await getFeedPage(request, null, undefined, hint);
  assert.equal(calls[0].params.get("offset"), "270");
  assert.equal(calls[1].params.has("offset"), false);
  assert.match(calls[1].params.get("and")!, /published_at.is.null.*discovered_at.lt.2026-12-14T01:23:45.678912\+00:00.*id.lt/);
  assert.ok(calls.every(c => c.count === null));
  assert.equal(parseContinuation(JSON.stringify({total:350,after:{...after,id:"junk"}}), request),undefined);
  assert.equal(parseContinuation(JSON.stringify({total:350,after:{...after,published_at:"2026),id.gt.1"}}), request),undefined);
  assert.equal(parseContinuation("{}", request), undefined);
  assert.equal(buildFeedQuery(request, null).has("and"), false);
});
