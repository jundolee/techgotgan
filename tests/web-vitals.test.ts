import assert from "node:assert/strict";
import test from "node:test";
import { vitalEvent } from "../src/lib/web-vitals";

const site = "https://www.techgotgan.co.kr";
const metric = { name: "CLS", value: 0.09234, rating: "good" };

test("only production public views report valid Core Web Vitals", () => {
  for (const url of [site + "/sources", site + "/auth/login", site + "/api/feed", site + "/admin-login",
    "https://preview.workers.dev/", "https://www.techgotgan.co.kr.test/", "invalid"]) {
    assert.equal(vitalEvent(metric, url), undefined);
  }
  assert.equal(vitalEvent({ ...metric, name: "FCP" }, site), undefined);
  assert.equal(vitalEvent({ ...metric, value: NaN }, site), undefined);
  assert.equal(vitalEvent({ ...metric, navigationURL: "https://example.com/" }, site), undefined);
  assert.equal(vitalEvent(metric, site)?.metric_value, 0.0923);
  for (const name of ["INP", "LCP"]) {
    assert.equal(vitalEvent({ ...metric, name, value: 123.6 }, site)?.metric_value, 124);
  }
});

test("page groups omit private content and use the measured navigation", () => {
  const page = site + "/?q=secret&source=sensitive";
  const navigation = { ...metric, navigationURL: site + "/articles/private-id?ref=hidden" };
  const event = vitalEvent(navigation, page);
  assert.equal(event?.page_group, "articles_detail");
  assert.equal(event?.page_location, site + "/articles");
  assert.equal(vitalEvent(metric, page)?.page_group, "search");
  assert.doesNotMatch(JSON.stringify([event, vitalEvent(metric, page)]), /private-id|sensitive|secret|hidden/);
});
