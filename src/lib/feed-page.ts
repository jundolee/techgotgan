import { ARTICLE_PAGE_SIZE_OPTIONS, type ArticlePageSize } from "./article-feed-constants";
import { CATEGORY_MAP, type CategoryId } from "./categories";
import type { ArticleFilter, ArticleListItem } from "./data/articles";
import { MAX_SELECTED_SOURCES } from "./source-selection";

export const FEED_PREFERENCE = "techgotgan-feed";
export const MAX_SEARCH_LENGTH = 120;
export type FeedRequest = {
  filter: ArticleFilter;
  sourceId: string;
  category: CategoryId;
  query: string;
  pageSize: ArticlePageSize;
  page: number;
};
export type FeedPage = { articles: ArticleListItem[]; total: number };

const sourceIdPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

export function parseFeedRequest(params: URLSearchParams): FeedRequest {
  const query = (params.get("q") ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, MAX_SEARCH_LENGTH);
  const rawFilter = params.get("filter");
  const filter = rawFilter === "read" || rawFilter === "favorite" || rawFilter === "unread" || rawFilter === "all"
    ? rawFilter : query ? "all" : "unread";
  const ids = (params.get("source") ?? "").toLowerCase().split(",").filter(id => sourceIdPattern.test(id));
  const sourceId = [...new Set(ids)].slice(0, MAX_SELECTED_SOURCES).join(",") || "all";
  const category = params.get("category") as CategoryId;
  const pageSize = Number(params.get("pageSize")) as ArticlePageSize;
  const page = Number(params.get("page"));
  return {
    query, filter, sourceId,
    category: CATEGORY_MAP.has(category) ? category : "all",
    pageSize: ARTICLE_PAGE_SIZE_OPTIONS.includes(pageSize) ? pageSize : 30,
    page: Number.isInteger(page) && page >= 1 && page <= 100000 ? page : 1,
  };
}

export function feedParams(request: FeedRequest): string {
  const params = new URLSearchParams();
  if (request.filter !== (request.query ? "all" : "unread")) params.set("filter", request.filter);
  if (request.sourceId !== "all") params.set("source", request.sourceId);
  if (request.category !== "all") params.set("category", request.category);
  if (request.pageSize !== 30) params.set("pageSize", String(request.pageSize));
  if (request.page !== 1) params.set("page", String(request.page));
  if (request.query) params.set("q", request.query);
  return params.toString();
}

// Store only browsing preferences. Never persist search text or account-specific results.
export function feedPreference(request: FeedRequest): string {
  return feedParams({ ...request, page: 1, query: "" });
}

export function initialFeedRequest(params: URLSearchParams, saved?: string): FeedRequest {
  // A shared link specifies the complete filter set, independent of the recipient's cookie.
  if (!saved || ["q", "source", "category", "filter", "page", "pageSize"].some(key => params.has(key))) {
    return parseFeedRequest(params);
  }
  const prefs = new URLSearchParams(saved);
  prefs.delete("q");
  prefs.delete("page");
  return parseFeedRequest(prefs);
}

export class FeedPageCache {
  private readonly entries = new Map<string, { value: FeedPage; expires: number }>();
  set(key: string, value: FeedPage) {
    this.entries.delete(key);
    if (this.entries.size >= 12) this.entries.delete(this.entries.keys().next().value!);
    this.entries.set(key, { value, expires: Date.now() + 60_000 });
  }
  get(key: string) {
    const entry = this.entries.get(key);
    if (!entry) return;
    this.entries.delete(key);
    if (entry.expires <= Date.now()) return;
    this.entries.set(key, entry);
    return entry.value;
  }
  clear() {
    this.entries.clear();
  }
}

// Page-local hints only. Never serialize these in shared URLs or persist them.
export type FeedContinuation = { total: number; after?: Pick<ArticleListItem, "id" | "published_at" | "discovered_at"> };
export const FEED_CONTINUATION = "x-feed-continuation";

export function validFeedPage(request: FeedRequest, total: number) {
  return Math.min(request.page, Math.max(1, Math.ceil(total / request.pageSize)));
}

// A total expires independently of the page cache. Paging through a large
// archive must not extend the lifetime of a stale count indefinitely.
export class FeedCounts {
  private readonly counts = new Map<string, { total: number; expires: number }>();
  private key(request: FeedRequest) {
    return feedParams({ ...request, page: 1, pageSize: 30 });
  }
  remember(request: FeedRequest, total: number) {
    const key = this.key(request);
    this.counts.delete(key);
    if (this.counts.size >= 12) this.counts.delete(this.counts.keys().next().value!);
    this.counts.set(key, { total, expires: Date.now() + 60_000 });
  }
  continuation(request: FeedRequest, cache: FeedPageCache): FeedContinuation | undefined {
    if (request.page <= 1) return;
    const count = this.counts.get(this.key(request));
    if (!count || count.expires <= Date.now() || validFeedPage(request, count.total) !== request.page) return;
    const previous = cache.get(feedParams({ ...request, page: request.page - 1 }));
    // Shallow offsets are cheap. For deep sequential navigation, use the
    // exact last row of the adjacent page, including database microseconds.
    const last = request.page > 10 && previous?.articles.length === request.pageSize
      ? previous.articles.at(-1) : undefined;
    if (!last) return { total: count.total };
    const { id, published_at, discovered_at } = last;
    return { total: count.total, after: { id, published_at, discovered_at } };
  }
  clear() { this.counts.clear(); }
}
