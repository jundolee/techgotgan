import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeSweep, selectFrequent } from "../scripts/source-health";
import { feedFingerprint } from "../src/lib/ingestion/ingest-source";

const now = Date.parse("2026-12-14T00:00:00+09:00");
const day = 86400000;
const success = { sourceId: "a", ok: true, inserted: 4, found: 10, feedHash: "hash" };
const error = { sourceId: "a", ok: false, error: "failed https://example.org/feed?key=secret" };

test("health tracks failures, recovery, daily counts and sparse KST intervals", () => {
  const history = mergeSweep(null, [success], now - 30*day);
  mergeSweep(history, [success], now - 1);
  mergeSweep(history, [error], now);
  assert.equal(history.sources.a.lastError, "failed https://example.org/feed");
  assert.equal(history.sources.a.failures, 1);
  mergeSweep(history, [success], now + 60_000);
  assert.deepEqual(history.sources.a.days, {
    "2026-12-13": { attempts:1, success:1, inserted:4 },
    "2026-12-14": { attempts:2, success:1, inserted:4 },
  });
  assert.equal(history.sources.a.failures, 0);
  assert.equal(history.sources.a.lastRecovery, new Date(now + 60_000).toISOString());
  mergeSweep(history, [{ ...error, infrastructureFailure: true }], now+120_000);
  assert.equal(history.sources.a.failures, 0);
});

test("304 preserves successful fingerprint and does not register a false empty feed", () => {
  const history = mergeSweep(null, [success], now);
  mergeSweep(history, [{sourceId:"a", ok:true, notModified:true, found:0}], now+1);
  assert.equal(history.sources.a.empty, 0);
  assert.equal(history.sources.a.feedHash, "hash");
  mergeSweep(history, [{sourceId:"a", ok:true, found:0}], now+2);
  assert.equal(history.sources.a.empty, 1);
  assert.equal(history.sources.a.feedHash, undefined);
});
test("duplicate feed detection tolerates tracking differences, not one shared post", () => {
  const urls = ["a","b","c"].map(id => ({url:"https://example.com/" + id}));
  assert.equal(feedFingerprint(urls), feedFingerprint(urls.map(a=>({url:a.url+"?utm_source=x"})).reverse()));
  assert.equal(feedFingerprint([urls[0],urls[0],urls[2]]), undefined);
});
test("frequency selects only recent publishers from a fresh snapshot", () => {
  const snapshot = { generatedAt: new Date(now).toISOString(), sources:{a:{week:7}, b:{week:6}} };
  assert.deepEqual(selectFrequent(snapshot, now), ["a"]);
  assert.deepEqual(selectFrequent(snapshot, now+3*day), []);
  assert.deepEqual(selectFrequent(null, now), []);
});
