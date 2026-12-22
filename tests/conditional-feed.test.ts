import assert from "node:assert/strict";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ingestSource, type SourceRow } from "../src/lib/ingestion/ingest-source";
import { hydrateFeedValidators, snapshotFeedValidators } from "../src/lib/ingestion/feed-validators";
import { parseFeed } from "../src/lib/ingestion/parse-feed";
import { handleRssProxyRequest } from "../src/lib/ingestion/rss-proxy-handler";

const url = "https://publisher.example/feed";
const source: SourceRow = { id: "publisher", feed_url: url, site_url: url, feed_type: "rss", scrape_config: null };
const xml = '<rss version="2.0"><channel><title>Publisher</title><item><title>Post</title><link>https://publisher.example/post</link></item></channel></rss>';
const modified = "Sun, 13 Dec 2026 00:00:00 GMT";
const headers = { ETag: 'W/"rev1"', "Last-Modified": modified };
const validator = { requestUrl: url, finalUrl: url, etag: headers.ETag, lastModified: modified };

test("successful checks save validators across sweeps, 304 skips XML and database work, preview stays unconditional", async (t) => {
  hydrateFeedValidators({});
  const empty = '<rss version="2.0"><channel><title>Publisher</title></channel></rss>';
  let requests = 0;
  t.mock.method(globalThis, "fetch", async (_: unknown, init: RequestInit) => {
    const request = new Headers(init.headers);
    if (++requests === 2) {
      assert.equal(request.get("if-none-match"), headers.ETag);
      assert.equal(request.get("if-modified-since"), modified);
      return new Response(null, { status: 304 });
    }
    assert.equal(request.has("if-none-match"), false);
    assert.equal(request.has("if-modified-since"), false);
    return new Response(empty, { headers: requests === 1 ? headers : {} });
  });
  const noDb = {} as SupabaseClient;
  await ingestSource(noDb, source);
  assert.deepEqual(snapshotFeedValidators(), { publisher: validator });
  hydrateFeedValidators(JSON.parse(JSON.stringify(snapshotFeedValidators())));
  assert.deepEqual(await ingestSource(noDb, source), { found: 0, inserted: 0, duplicates: 0, notModified: true });
  assert.deepEqual(snapshotFeedValidators(), { publisher: validator });
  assert.equal((await parseFeed(url)).title, "Publisher");
  await ingestSource(noDb, { ...source, feed_url: url + "-changed" });
  assert.deepEqual(snapshotFeedValidators(), {});
  assert.equal(requests, 4);
});

test("relative RSS item links resolve against the feed publisher instead of the Techgotgan host", async (t) => {
  const feedUrl = "https://tech.kakaobank.com/index.xml";
  const relativeXml = '<rss version="2.0"><channel><title>KakaoBank</title><item><title>신입 개발자 이야기</title><link>/posts/2612-junior-sessak-growth/</link><enclosure url="/images/cover.png" type="image/png"/></item></channel></rss>';
  t.mock.method(globalThis, "fetch", async () => new Response(relativeXml, {
    headers: { "content-type": "application/rss+xml" },
  }));

  const result = await parseFeed(feedUrl);

  assert.equal(result.articles[0].url, "https://tech.kakaobank.com/posts/2612-junior-sessak-growth/");
  assert.equal(result.articles[0].thumbnailUrl, "https://tech.kakaobank.com/images/cover.png");
  assert.equal(
    result.articles[0].dedupKey,
    "url:https://tech.kakaobank.com/posts/2612-junior-sessak-growth",
  );
});

test("a failed write or invalid XML never advances the committed validator", async (t) => {
  hydrateFeedValidators({ publisher: validator });
  let body = xml;
  t.mock.method(globalThis, "fetch", async () => new Response(body, { headers: { ETag: '"rev2"' } }));
  const failingClient = {
    from() {
      return {
        select() { return this; }, eq() { return this; }, in() { return { data: [], error: null }; },
        insert() { return this; }, single() { return { error: { message: "write failed" } }; },
      };
    },
  } as unknown as SupabaseClient;
  await assert.rejects(ingestSource(failingClient, source), /write failed/);
  assert.deepEqual(snapshotFeedValidators(), { publisher: validator });
  body = "<bad/>";
  await assert.rejects(ingestSource(failingClient, source));
  assert.deepEqual(snapshotFeedValidators(), { publisher: validator });
});

test("conditional fetch retries 412 without validators, never forwards them across redirects or accepts unsolicited 304", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (_: unknown, init: RequestInit) => {
    const request = new Headers(init.headers);
    if (++calls === 1) {
      assert.equal(request.get("if-none-match"), validator.etag);
      return new Response(null, { status: 412 });
    }
    assert.equal(request.has("if-none-match"), false);
    assert.equal(request.has("if-modified-since"), false);
    if (calls === 2) return new Response(null, { status: 302, headers: { location: "http://another.example/feed" } });
    if (calls === 3) return new Response(xml, { headers });
    return new Response(null, { status: 304 });
  });
  const result = await parseFeed(url, undefined, validator);
  assert.equal(result.articles.length, 1);
  assert.equal(result.validator?.finalUrl, "https://another.example/feed");
  await assert.rejects(parseFeed(url), /304/);
});

test("the authenticated proxy passes only validators to the original host and returns a bodyless 304", async () => {
  const proxyUrl = "https://proxy.example/api/rss-proxy?url=https://medium.com/feed/blog";
  const request = new Request(proxyUrl, {
    headers: { Authorization: "Bearer test", "If-None-Match": headers.ETag, "If-Modified-Since": modified },
  });
  const unchanged = await handleRssProxyRequest(request, "test", async (_, init) => {
    const upstream = new Headers(init?.headers);
    assert.equal(upstream.get("if-none-match"), headers.ETag);
    assert.equal(upstream.get("if-modified-since"), modified);
    assert.equal(upstream.has("authorization"), false);
    return new Response(null, { status: 304 });
  });
  assert.equal(unchanged.status, 304);
  assert.equal(unchanged.body, null);
  const changed = await handleRssProxyRequest(request, "test", async () => new Response(xml, { headers }));
  assert.equal(changed.headers.get("etag"), headers.ETag);
  assert.equal(changed.headers.get("last-modified"), modified);
  let calls = 0;
  const redirected = await handleRssProxyRequest(request, "test", async (_, init) => {
    if (++calls === 1) return new Response(null, { status: 302, headers: { location: "https://blog.kmong.com/feed" } });
    const upstream = new Headers(init?.headers);
    assert.equal(upstream.has("if-none-match"), false);
    assert.equal(upstream.has("if-modified-since"), false);
    return new Response(xml, { headers });
  });
  assert.equal(redirected.status, 200);
  assert.equal(redirected.headers.has("etag"), false);
});

test("Last-Modified alone works without ETag and authenticated proxy failures fall back without credentials", async (t) => {
  const previousProxy = process.env.RSS_PROXY_URL;
  const previousToken = process.env.RSS_PROXY_TOKEN;
  const feedUrl = "https://medium.com/feed/blog";
  process.env.RSS_PROXY_URL = "https://worker.example/api/rss-proxy";
  process.env.RSS_PROXY_TOKEN = "fixture";
  try {
    const calls: { url: string; headers: Headers }[] = [];
    t.mock.method(globalThis, "fetch", async (target: string, init: RequestInit) => {
      const request = new Headers(init.headers);
      calls.push({ url: target, headers: request });
      if (target !== feedUrl) return new Response(null, { status: 302, headers: { Location: "https://another.example/" } });
      if (request.has("if-modified-since")) return new Response(null, { status: 304 });
      return new Response(xml, { headers: { "Last-Modified": modified } });
    });
    const first = await parseFeed(feedUrl);
    const second = await parseFeed(feedUrl, undefined, first.validator);
    assert.equal(second.notModified, true);
    assert.equal(calls.length, 4);
    assert.equal(calls[2].headers.get("authorization"), "Bearer fixture");
    assert.equal(calls[2].headers.has("if-modified-since"), false);
    assert.equal(calls[3].url, feedUrl);
    assert.equal(calls[3].headers.get("if-modified-since"), modified);
    assert.equal(calls[3].headers.has("authorization"), false);
    assert.equal(calls[3].headers.has("if-none-match"), false);
  } finally {
    if (previousProxy === undefined) delete process.env.RSS_PROXY_URL;
    else process.env.RSS_PROXY_URL = previousProxy;
    if (previousToken === undefined) delete process.env.RSS_PROXY_TOKEN;
    else process.env.RSS_PROXY_TOKEN = previousToken;
  }
});
