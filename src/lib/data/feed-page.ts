import { publicEdge } from "./public-edge";
import "server-only";
import type { ArticleListItem } from "./articles";
import type { FeedPage, FeedRequest } from "../feed-page";
import { SEARCH_ARTICLE_QUERY_GROUPS } from "../search-aliases";
import { getSupabaseServiceHeaders, getSupabaseServiceKey } from "../supabase/service-key";

type Row = Omit<ArticleListItem, "is_read" | "is_favorite"> & {
  reads?: { article_id: string }[];
  saved?: { article_id: string }[];
};

// Escape the value at both the Postgres and PostgREST grammar boundaries.
// No raw input becomes a column name, operator, or regular expression.
function quote(value: string) {
  return '"' + value.replaceAll("\\", "\\\\").replaceAll('"', '\\"') + '"';
}

function termFilter(term: string) {
  const aliases = Object.hasOwn(SEARCH_ARTICLE_QUERY_GROUPS, term) ? SEARCH_ARTICLE_QUERY_GROUPS[term] : [term];
  const clauses = aliases.flatMap(alias => {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = /^[a-z0-9]{1,2}$/.test(alias) ? `(^|[^a-z0-9])${escaped}([^a-z0-9]|$)` : escaped;
    return [`title.imatch.${quote(pattern)}`, `excerpt.imatch.${quote(pattern)}`];
  });
  const tags = aliases.filter(value => /^[\p{L}\p{N}.+#_-]+$/u.test(value));
  if (tags.length) clauses.push(`tags.ov.{${tags.join(",")}}`);
  return `(${clauses.join(",")})`;
}

export function buildFeedQuery(request: FeedRequest, userId: string | null) {
  const { query, category, sourceId, filter, page, pageSize } = request;
  const columns = "id,title,url,excerpt,thumbnail_url,published_at,discovered_at,click_count,category,tags,source:sources(id,title,site_url,favicon_url)";
  const params = new URLSearchParams({
    select: columns + (userId ? ",reads:read_status(article_id),saved:favorites(article_id)" : ""),
    order: "published_at.desc.nullslast,discovered_at.desc.nullslast,id.desc",
    limit: String(pageSize),
    offset: String((page - 1) * pageSize),
  });
  if (sourceId !== "all") params.set("source_id", `in.(${sourceId})`);
  if (category !== "all") params.set("category", `eq.${category}`);
  if (userId) {
    params.set("reads.user_id", `eq.${userId}`);
    params.set("saved.user_id", `eq.${userId}`);
    if (filter === "unread") params.set("reads", "is.null");
    if (filter === "read") params.set("reads", "not.is.null");
    if (filter === "favorite") params.set("saved", "not.is.null");
  }
  // Apply all constraints before pagination. The old search_articles RPC limits
  // its results to 200 before source, category and read-state filters can run.
  for (const term of new Set(query.toLowerCase().split(/\s+/).filter(Boolean))) {
    params.append("or", termFilter(term));
  }
  return params;
}

export async function getFeedPage(request: FeedRequest, userId: string | null, signal?: AbortSignal): Promise<FeedPage> {
  if (!userId && (request.filter === "read" || request.filter === "favorite")) return { articles: [], total: 0 };
  if (!userId && request.sourceId === "all" && request.category === "all" && request.page === 1) {
    // Only finite, public aliases may share cache entries. Arbitrary searches
    // and all authenticated requests stay out of the shared edge cache.
    const term = request.query.toLowerCase();
    if (!term || Object.hasOwn(SEARCH_ARTICLE_QUERY_GROUPS, term)) {
      const group = term ? SEARCH_ARTICLE_QUERY_GROUPS[term].join("|") : "landing";
      return publicEdge(group + "-" + request.pageSize, 60, () => readPage(request, null, signal));
    }
  }
  return readPage(request, userId, signal);
}

async function readPage(request: FeedRequest, userId: string | null, signal?: AbortSignal): Promise<FeedPage> {
  const host = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = getSupabaseServiceKey();
  if (!host || !key) throw new Error("Missing feed configuration");
  const params = buildFeedQuery(request, userId);
  const response = await fetch(`${host}/rest/v1/articles?${params}`, {
    headers: { ...getSupabaseServiceHeaders(key), Prefer: "count=exact" },
    cache: "no-store",
    signal,
  });
  const total = Number(response.headers.get("content-range")?.split("/")[1]);
  if (response.status === 416 && Number.isSafeInteger(total)) return { articles: [], total };
  if (!response.ok || !Number.isSafeInteger(total)) throw new Error(`Feed request failed (${response.status})`);
  const rows: Row[] = await response.json();
  return {
    total,
    articles: rows.map(({ reads, saved, ...article }) => ({
      ...article,
      // Cards render just a few lines. Keep full text and inline images on detail pages.
      excerpt: article.excerpt ? Array.from(article.excerpt).slice(0, 220).join("") : null,
      thumbnail_url: article.thumbnail_url?.startsWith("data:") ? null : article.thumbnail_url,
      is_read: Boolean(reads?.length), is_favorite: Boolean(saved?.length),
    })),
  };
}
