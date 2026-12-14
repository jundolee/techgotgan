import assert from "node:assert/strict";
import test from "node:test";
import { shouldPublish } from "../scripts/discovery-change";
test("skip empty retries, retry publication on changes, force and morning rollover", () => {
  const prev = { generatedAt: "2026-12-13T22:17:01Z", fingerprint: "a" };
  const now = new Date("2026-12-14T00:47:01Z");
  assert.equal(shouldPublish(prev,"a",now,false),false);
  assert.equal(shouldPublish(prev,"b",now,false),true);
  assert.equal(shouldPublish(prev,"a",now,true),true);
  assert.equal(shouldPublish(prev,"a",new Date("2026-12-14T22:15:00Z"),false),true);
});
