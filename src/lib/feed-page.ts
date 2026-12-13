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
