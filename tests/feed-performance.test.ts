import assert from "node:assert/strict";
import test from "node:test";
import { feedParams, feedPreference, initialFeedRequest, parseFeedRequest, FeedPageCache } from "../src/lib/feed-page";
import { buildFeedQuery } from "../src/lib/data/feed-page";
import { addPublication } from "../scripts/build-discovery-snapshot";
import type { DiscoverySnapshot } from "../src/lib/data/discovery-snapshot";

test("multi-source archive and user filters precede pagination", () => {
  const ids = ["af4885ef-4794-4488-be72-5cd726f75643", "79eff9ab-675f-4080-a583-7e879b57eee0"];
  const req = parseFeedRequest(new URLSearchParams({ source: ids.join(",") + ",junk", page:"3", q:"리액트", filter:"favorite" }));
  const params = buildFeedQuery(req, "owner");
  assert.equal(params.get("source_id"),"in.(" + ids.join(",") + ")");
  assert.equal(params.get("saved.user_id"),"eq.owner");
  assert.equal(params.get("offset"),"60");
  assert.match(params.get("or")!, /react/);
  assert.deepEqual(parseFeedRequest(new URLSearchParams(feedParams(req))),req);
  const restored = initialFeedRequest(new URLSearchParams(),feedPreference(req));
  assert.equal(restored.query,"");
  assert.equal(restored.page,1);
  assert.equal(restored.sourceId,ids.join(","));
  assert.equal(initialFeedRequest(new URLSearchParams("q=SQL"),feedPreference(req)).sourceId,"all");
});
test("client result cache evicts least recently used pages", () => {
  const cache = new FeedPageCache();
  for (let i=0;i<12;i++) cache.set(String(i),{articles:[],total:i});
  cache.get("0");
  cache.set("new",{articles:[],total:100});
  assert.equal(cache.get("1"),undefined);
  assert.equal(cache.get("0")?.total,0);
});
test("publication stats distinguish old imports from the last seven days", () => {
  const stats: DiscoverySnapshot["sources"] = {};
  for (const date of [null,"2026-10-01","2026-12-11","2027-01-01"]) addPublication(stats,"a",date,Date.parse("2026-12-13"));
  assert.deepEqual(stats.a,{total:4,latest:"2026-12-11",week:1});
});

test("shared aliases have identical PostgREST filters and never embed user data", () => {
  const params = (q: string) => buildFeedQuery(parseFeedRequest(new URLSearchParams({q})), null);
  assert.equal(params("React").toString(), params("리액트").toString());
  assert.doesNotMatch(params("react").get("select")!, /favorites|read_status/);
});
