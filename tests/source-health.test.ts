import { test } from "node:test";
import assert from "node:assert/strict";
import { healthRows } from "../src/app/sources/health-summary";

const now = Date.parse("2026-12-14T00:00:00+09:00");
const source = {
  id:"a", title:"A", site_url:"https://example.com", feed_url:"https://example.com/rss",
  last_checked_at:new Date(now).toISOString(), last_success_at:new Date(now).toISOString(),
  is_active:true, last_error:null,
};

test("health dashboard distinguishes missing history, current errors and stale publications", () => {
  const rows = healthRows([source,{...source, id:"b", feed_url:null, last_error:"timeout"}],null,null,
    {a:{week:0,latest:"2026-08-01"}},now);
  assert.equal(rows[0].status, "장애");
  assert.equal(rows[0].month, "—");
  assert.equal(rows[1].status, "장기 미발행");
  assert.equal(rows[1].today, undefined);
});

test("health table computes KST rates and detects mirrored feeds on different domains", () => {
  const entry = { failures:0,empty:0,feedHash:"common",days:{
    "2026-12-14":{attempts:2,success:1,inserted:3},
    "2026-12-07":{attempts:2,success:2,inserted:1},
    "2026-11-14":{attempts:1,success:0,inserted:0},
  }};
  const rows = healthRows([source,{...source,id:"b",title:"B",feed_url:"https://another.example/feed"}],
    {version:1,sources:{a:entry,b:entry}}, {a:{checkedAt:new Date(now).toISOString(),status:"repaired"}},
    {a:{week:7,latest:new Date(now).toISOString()}},now);
  assert.equal(rows[0].status, "주의");
  assert.deepEqual(rows[0].duplicateNames, ["B"]);
  assert.equal(rows[0].today, 3);
  assert.equal(rows[0].week, "50% (1/2)");
  assert.equal(rows[0].month, "75% (3/4)");
  assert.equal(rows[0].repair?.label, "피드 주소 변경");
  assert.equal(rows[0].frequent, true);
});
