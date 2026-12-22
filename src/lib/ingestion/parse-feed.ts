import Parser from "rss-parser";
import * as cheerio from "cheerio";
import type { NormalizedArticle } from "./types";
import { computeDedupKey } from "./dedup";
import { conditionalHeaders, responseValidators, type FeedValidator } from "./feed-validators";
import {
  getProxyFetchOptions,
  getProxyUpstreamUserAgent,
  getProxiedUrl,
  isBlockedDomain,
  isRssProxyUrl,
  toHttpUrl,
  isSslError,
} from "./feed-proxy";

// Fetch separately from rss-parser so a 304 never reaches the XML parser.
// A validator belongs to one source, transport and final URL only.
async function parseUrl(sourceUrl: string, requestUrl: string, signal?: AbortSignal, previous?: FeedValidator) {
  const proxy = isRssProxyUrl(requestUrl) ? getProxyFetchOptions(requestUrl) : null;
  const timeout = AbortSignal.timeout(10_000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  let target = new URL(requestUrl);
  if (target.protocol !== "https:" && target.protocol !== "http:") throw new Error("Invalid feed protocol");
  let redirects = 0;
  let validator = previous?.requestUrl === requestUrl ? previous : undefined;
  while (true) {
    const finalUrl = target.href;
    const matching = validator?.finalUrl === finalUrl ? validator : undefined;
    const response = await fetch(finalUrl, {
      cache: "no-store",
      redirect: "manual",
      headers: {
        "User-Agent": getProxyUpstreamUserAgent(sourceUrl),
        Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
        ...proxy?.headers,
        ...conditionalHeaders(matching),
      },
      signal: requestSignal,
    });

    const baseUrl = proxy ? sourceUrl : finalUrl;
    if (response.status === 304 && matching) return { feed: null, validator: matching, baseUrl };
    if (!response.ok) {
      await response.body?.cancel();
      // Broken conditional request implementations must not poison the next sweep.
      if (matching && response.status === 412) {
        validator = undefined;
        continue;
      }
      const location = response.headers.get("location");
      if (!proxy && location && [301, 302, 303, 307, 308].includes(response.status) && redirects++ < 5) {
        const next = new URL(location, target);
        // Legacy Blogger redirects still advertise plain HTTP. Follow the
        // canonical endpoint over TLS without downgrading a secure request.
        if (next.protocol === "http:" && target.protocol === "https:") next.protocol = "https:";
        if (next.protocol !== "https:" && next.protocol !== "http:") {
          throw new Error("Unsafe feed redirect");
        }
        target = next;
        continue;
      }
      throw new Error(`Status code ${response.status}`);
    }

    const bytes = new Uint8Array(await response.arrayBuffer());
    const xml = decodeFeedResponseBody(bytes, response.headers.get("content-type"));
    const feed = await new Parser().parseString(xml);
    const headers = responseValidators(response.headers);
    const etag = headers.etag;
    const lastModified = headers["last-modified"];
    return {
      feed,
      baseUrl,
      validator: etag || lastModified ? { requestUrl, finalUrl, etag, lastModified } : undefined,
    };
  }
}

export function decodeFeedResponseBody(bytes: Uint8Array, contentType: string | null): string {
  const charset = contentType?.match(/(?:^|;)\s*charset\s*=\s*(?:"([^"]+)"|'([^']+)'|([^;\s]+))/i);
  const label = (charset?.[1] ?? charset?.[2] ?? charset?.[3] ?? "utf-8").trim().toLowerCase();
  const encoding = ["ucs2", "ucs-2", "utf16le"].includes(label) ? "utf-16le" : label;
  try {
    return new TextDecoder(encoding).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

function resolveUrl(raw: string, base: string): string | null {
  try {
    const url = new URL(raw, base);
    // 우아한형제들 기술블로그(techblog.woowahan.com)의 WordPress 피드에서
    // 업로드 이미지 주소가 사내 전용 도메인(techblog.woowa.in, 사설 IP 10.x 바인딩)으로 들어있는 문제 대응.
    // 공개 도메인인 techblog.woowahan.com으로 치환해야 썸네일 수집 및 미러링이 성공한다.
    if (url.hostname === "techblog.woowa.in") {
      url.hostname = "techblog.woowahan.com";
    }
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * 많은 피드가 enclosure/media:content 없이 본문(content:encoded)에만 이미지를 담아둔다
 * (toss.tech, Medium 기반 피드 등에서 확인됨 — docs/decisions.md 참고).
 * 그래서 표준 필드 다음으로, 본문 HTML의 첫 <img> 태그를 폴백으로 사용한다.
 * Gatsby 등 일부 사이트는 이 <img src>가 도메인 없는 상대경로라(예: oliveyoung.tech),
 * 글 URL을 기준으로 절대 URL로 변환해야 우리 사이트에서 깨지지 않는다.
 */
function extractExplicitThumbnail(item: Record<string, unknown>, articleUrl: string): string | null {
  const enclosure = item.enclosure as { url?: string; type?: string } | undefined;
  if (enclosure?.url && enclosure.type?.startsWith("image")) {
    return resolveUrl(enclosure.url, articleUrl);
  }
  const mediaContent = item["media:content"] as { $?: { url?: string } } | undefined;
  if (mediaContent?.$?.url) return resolveUrl(mediaContent.$.url, articleUrl);
  const mediaThumbnail = item["media:thumbnail"] as { $?: { url?: string } } | undefined;
  if (mediaThumbnail?.$?.url) return resolveUrl(mediaThumbnail.$.url, articleUrl);

  return null;
}

function extractThumbnailFromHtml($: cheerio.CheerioAPI, articleUrl: string): string | null {
  // 워드프레스 이모지(<img class="wp-smiley" src=".../s.w.org/...">) 등 아이콘을 제외하고 실제 본문 이미지를 선택
  const imgSrc = $("img:not(.wp-smiley)")
    .toArray()
    .map((el) => $(el).attr("src"))
    .find((src) => src && !src.includes("s.w.org"));
  if (imgSrc) return resolveUrl(imgSrc, articleUrl);
  const preloadHref = $('link[rel="preload"][as="image"]').first().attr("href");
  return preloadHref ? resolveUrl(preloadHref, articleUrl) : null;
}

function getThumbnailHtml(item: Record<string, unknown>): string | null {
  return (item["content:encoded"] as string | undefined) ?? (item.content as string | undefined) ?? null;
}

function getExcerptHtml(item: Record<string, unknown>): string | null {
  return (item["content:encoded"] as string | undefined) ??
    (item.content as string | undefined) ??
    (item.description as string | undefined) ??
    null;
}

function getDirectExcerpt(item: Record<string, unknown>): string | null {
  const directSnippet = typeof item.contentSnippet === "string" ? item.contentSnippet.trim() : "";
  if (directSnippet && directSnippet.length >= 80) {
    return directSnippet.replace(/\s+/g, " ").slice(0, 2000);
  }

  const encodedSnippet = typeof item["content:encodedSnippet"] === "string"
    ? (item["content:encodedSnippet"] as string).trim()
    : "";
  if (encodedSnippet && encodedSnippet.length >= 80) {
    return encodedSnippet.replace(/\s+/g, " ").slice(0, 2000);
  }

  return null;
}

function getFallbackExcerpt(item: Record<string, unknown>): string | null {
  const directSnippet = typeof item.contentSnippet === "string" ? item.contentSnippet.trim() : "";
  const encodedSnippet = typeof item["content:encodedSnippet"] === "string"
    ? (item["content:encodedSnippet"] as string).trim()
    : "";
  const fallback = directSnippet || encodedSnippet || null;
  return fallback ? fallback.slice(0, 2000) : null;
}

function extractExcerptFromHtml($: cheerio.CheerioAPI): string | null {
  $("script,style,noscript,svg,iframe,nav,footer,header,form,button").remove();
  const text = $("body").text().replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  return text.length >= 40 ? text.slice(0, 2000) : null;
}

function extractFeedItemDetails(
  item: Record<string, unknown>,
  articleUrl: string
): { excerpt: string | null; thumbnailUrl: string | null } {
  const directExcerpt = getDirectExcerpt(item);
  const explicitThumbnail = extractExplicitThumbnail(item, articleUrl);
  const excerptHtml = directExcerpt ? null : getExcerptHtml(item);
  const thumbnailHtml = explicitThumbnail ? null : getThumbnailHtml(item);

  let excerpt: string | null = directExcerpt;
  let thumbnailUrl = explicitThumbnail;
  let excerptDocument: cheerio.CheerioAPI | null = null;
  let thumbnailDocument: cheerio.CheerioAPI | null = null;

  if (excerptHtml && thumbnailHtml && excerptHtml === thumbnailHtml) {
    excerptDocument = cheerio.load(excerptHtml);
    thumbnailDocument = excerptDocument;
  } else {
    if (excerptHtml) excerptDocument = cheerio.load(excerptHtml);
    if (thumbnailHtml) thumbnailDocument = cheerio.load(thumbnailHtml);
  }

  if (!thumbnailUrl && thumbnailDocument) thumbnailUrl = extractThumbnailFromHtml(thumbnailDocument, articleUrl);
  if (!excerpt && excerptDocument) excerpt = extractExcerptFromHtml(excerptDocument);
  if (!excerpt) excerpt = getFallbackExcerpt(item);

  return { excerpt, thumbnailUrl };
}

export function extractFeedExcerpt(item: Record<string, unknown>): string | null {
  const directExcerpt = getDirectExcerpt(item);
  if (directExcerpt) return directExcerpt;
  const html = getExcerptHtml(item);
  if (html) {
    try {
      const excerpt = extractExcerptFromHtml(cheerio.load(html));
      if (excerpt) return excerpt;
    } catch {}
  }
  return getFallbackExcerpt(item);
}

export interface ParsedFeed {
  /** 채널(피드) 제목 — 소스 등록 시 블로그 이름으로 사용 */
  title: string | null;
  articles: NormalizedArticle[];
  validator?: FeedValidator;
  notModified?: boolean;
}

/**
 * RSS/Atom 피드 URL을 받아 목록 메타데이터로 정규화한다. architecture.md 3절 "RSS/Atom 파싱" 참고.
 */
export async function parseFeed(feedUrl: string, signal?: AbortSignal, previous?: FeedValidator): Promise<ParsedFeed> {
  const shouldUseProxy = isBlockedDomain(feedUrl);
  const targetUrl = shouldUseProxy ? getProxiedUrl(feedUrl) : feedUrl;

  let response;
  try {
    response = await parseUrl(feedUrl, targetUrl, signal, previous);
  } catch (err) {
    // 1. 프록시 HTTPS 접속 시 SSL 핸드셰이크 오류(Cloudflare 서브도메인 인증서 발급 지연 등) 발생 시 HTTP로 즉시 재시도
    if (targetUrl !== feedUrl && !isRssProxyUrl(targetUrl) && isSslError(err)) {
      const httpUrl = toHttpUrl(targetUrl);
      if (httpUrl) {
        try {
          response = await parseUrl(feedUrl, httpUrl, signal, previous);
        } catch {
          // HTTP 시도도 실패하면 다음 폴백 진행
        }
      }
    }

    if (!response) {
      if (targetUrl !== feedUrl) {
        // 프록시 호출이 실패한 경우(예: 사내망 방화벽의 workers.dev 차단 등) 원본 URL로 폴백 시도
        try {
          response = await parseUrl(feedUrl, feedUrl, signal, previous);
        } catch {
          throw err;
        }
      } else if (String(err).includes("403")) {
        // 직접 호출에서 403 차단이 발생한 경우 프록시로 폴백 시도
        const fallbackUrl = getProxiedUrl(feedUrl);
        if (fallbackUrl !== feedUrl) {
          try {
            response = await parseUrl(feedUrl, fallbackUrl, signal, previous);
          } catch (proxyErr) {
            const httpUrl = isRssProxyUrl(fallbackUrl) ? null : toHttpUrl(fallbackUrl);
            if (httpUrl) {
              response = await parseUrl(feedUrl, httpUrl, signal, previous);
            } else {
              throw proxyErr;
            }
          }
        } else {
          throw err;
        }
      } else {
        throw err;
      }
    }
  }

  const { feed, validator, baseUrl } = response;
  if (!feed) return { title: null, articles: [], notModified: true, validator };

  const articles = (feed.items ?? [])
    .filter((item) => item.link && item.title)
    .map((item) => {
      const url = resolveUrl(item.link as string, baseUrl);
      if (!url) return null;
      const title = item.title as string;
      const publishedAt = item.isoDate ?? (item.pubDate ? new Date(item.pubDate).toISOString() : null);
      const { excerpt, thumbnailUrl } = extractFeedItemDetails(item as Record<string, unknown>, url);
      const guid = (item.guid as string | undefined) ?? (item as Record<string, unknown>).id;

      return {
        title,
        url,
        excerpt,
        thumbnailUrl,
        publishedAt: publishedAt ?? null,
        dedupKey: computeDedupKey({ guid: (guid as string) ?? null, url, title }),
      } satisfies NormalizedArticle;
    })
    .filter((article): article is NormalizedArticle => article !== null);

  return { title: feed.title?.trim() || null, articles, validator };
}
