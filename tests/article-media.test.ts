import assert from "node:assert/strict";
import test from "node:test";
import { matchRemotePattern } from "next/dist/shared/lib/match-remote-pattern";
import nextConfig from "../next.config";
import { makeIntentBudget, optimizableThumbnail, transformSource } from "../src/lib/article-media";

test("article thumbnail transformations are limited to specific static paths", () => {
  assert.deepEqual(nextConfig.images?.formats, ["image/avif", "image/webp"]);
  assert.equal(nextConfig.images?.maximumRedirects, 0);
  assert.equal(transformSource("https://cdn-images-1.medium.com/max/1024/a.png"), "https://cdn-images-1.medium.com/v2/resize:fit:1024/a.png");
  assert.equal(optimizableThumbnail("https://static.flex.team/v2/landing-2024/og/main.jpg"), false);
  for (const pattern of nextConfig.images?.remotePatterns ?? []) {
    const src = "https://" + pattern.hostname + pattern.pathname?.replace("*/**", "1024/cover.jpg").replace("**", "cover.jpg");
    assert.ok(matchRemotePattern(pattern, new URL(src)));
    assert.equal(optimizableThumbnail(src), true);
    assert.equal(optimizableThumbnail(src.replace("https:", "http:")), false);
    assert.equal(optimizableThumbnail(src.replace("https://", "https://user@")), false);
    assert.equal(optimizableThumbnail(src + "?signature=private"), false);
    assert.equal(optimizableThumbnail(src.replace("cover.jpg", "image.svg")), false);
    assert.equal(optimizableThumbnail(src.replace("cover.jpg", "animated.gif")), false);
  }
  for (const src of ["invalid", "https://cdn-images-1.medium.com/open", "https://unknown.supabase.co/storage/v1/object/public/thumbnails/a.jpg", "https://designcompass.org.evil.example/wp-content/uploads/a.png"]) {
    assert.equal(optimizableThumbnail(src), false);
  }
});

test("prefetch budget deduplicates article links and expires after thirty seconds", () => {
  const allow = makeIntentBudget();
  const path = (n: number) => "/articles/79eff9ab-675f-4080-a583-7e879b57eee" + n;
  assert.equal(allow("https://example.com", {}, 0), false);
  assert.equal(allow(path(1), { saveData: true }, 0), false);
  assert.equal(allow(path(1), { effectiveType: "3g" }, 0), false);
  assert.equal(allow(path(1), {}, 0), true);
  assert.equal(allow(path(1), {}, 100), false);
  for (const n of [2, 3, 4]) assert.equal(allow(path(n), {}, 1000), true);
  assert.equal(allow(path(5), {}, 29_999), false);
  assert.equal(allow(path(5), {}, 30_000), true);
});
