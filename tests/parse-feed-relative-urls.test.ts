import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { parseFeed } from "../src/lib/ingestion/parse-feed";

test("parseFeed resolves root-relative RSS item links against the feed host", async (t) => {
  const server = createServer((_request, response) => {
    response.setHeader("content-type", "application/rss+xml");
    response.end('<rss version="2.0"><channel><title>Publisher</title><item><title>Post</title><link>/posts/article/</link></item></channel></rss>');
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const feedUrl = `http://127.0.0.1:${address.port}/index.xml`;
  const result = await parseFeed(feedUrl);

  assert.equal(result.articles[0]?.url, `http://127.0.0.1:${address.port}/posts/article/`);
});
