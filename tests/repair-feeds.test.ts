import test from "node:test";
import assert from "node:assert/strict";
import { findReplacement, needsRepair } from "../scripts/repair-feeds";

const source = {
  id:"test", site_url:"https://blog.example/", feed_url:"https://blog.example/rss",
  feed_type:"rss", is_active:true, last_success_at:"2026-12-01T10:00:00Z",
  last_checked_at:"2026-12-04T10:00:00Z", last_error:"Status code 404",
};
const now = Date.parse(source.last_checked_at);
const failed = { attempts:3, success:0 };
const health = { failures:6, days:{ "2026-12-03":failed,"2026-12-04":failed } };

test("repair requires persistent multi-day failures, active status, and a previous working feed", () => {
  assert.ok(needsRepair(source,health,undefined,now));
  for (const override of [{is_active:false},{last_error:null},{last_success_at:null},{feed_type:"scrape"},{last_success_at:source.last_checked_at}]) {
    assert.equal(needsRepair({...source,...override},health,undefined,now),false);
  }
  assert.equal(needsRepair(source,{...health,failures:2},undefined,now),false);
  assert.equal(needsRepair(source,{failures:6,days:{"2026-12-04":failed}},undefined,now),false);
  assert.equal(needsRepair(source,health,{checkedAt:source.last_checked_at,status:"unreachable",matched:0},now),false);
});

const urls = ["https://blog.example/a", "https://blog.example/b"];
const candidate = "https://blog.example/new.xml";
function reader(link = candidate, status = 410, articles = urls) {
  return async (url:string) => {
    if (url === source.feed_url) return {url,status,body:""};
    if (url === source.site_url) return {url,status:200,body:
      `<html><head><link rel="alternate" type="application/rss+xml" href="${link}"/></head></html>`};
    assert.equal(url,candidate);
    return {url,status:200,body:`<rss version="2.0"><channel><title>Blog</title>${articles.map(a=>
      `<item><title>Article</title><link>${a}</link></item>`).join("")}</channel></rss>`};
  };
}

test("new same-publisher URL is accepted only with distinct, matching archived posts", async () => {
  assert.deepEqual(await findReplacement(source,urls,new Set(),reader("/new.xml")), {
    status:"repaired",matched:2,feed_url:candidate,feed_type:"rss",
  });
  for (const items of [[urls[0],urls[0]], [...urls,"https://different.example/foo"], [...urls,...["c","d","e"].map(x=>source.site_url+x)]]) {
    assert.equal((await findReplacement(source,urls,new Set(),reader(candidate,404,items))).status,"manual-review");
  }
  assert.equal((await findReplacement(source,urls,new Set([candidate]),reader())).status,"duplicate");
});

test("untrusted advertised destinations and transient errors never become replacement feeds", async () => {
  for (const link of ["https://other.example/rss","https://127.0.0.1/","http://blog.example/rss","https://user@blog.example/feed","/rss?token=private"]) {
    assert.equal((await findReplacement(source,urls,new Set(),reader(link))).status,"manual-review");
  }
  for (const status of [403,429,500,502,503]) {
    assert.equal((await findReplacement(source,urls,new Set(),reader(candidate,status))).status,"unreachable");
  }
  assert.equal((await findReplacement(source,urls,new Set(),reader(candidate,200))).status,"unchanged");
});
