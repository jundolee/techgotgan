import { publicEdge } from "./public-edge";
import "server-only";
import type { ArticleListItem } from "./articles";
import { validFeedPage, type FeedPage, type FeedRequest, type FeedContinuation } from "../feed-page";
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

// The browser hint affects only paging and presentation. It must never
// supply a PostgREST expression, a projection or the account identifier.
export function parseContinuation(raw: string | null, request: FeedRequest): FeedContinuation | undefined {
  if (!raw || raw.length > 320 || request.page <= 1) return;
  try {
    const { total, after } = JSON.parse(raw);
    if (!Number.isSafeInteger(total) || total > 100000000 || validFeedPage(request, total) !== request.page) return;
    if (!after) return { total };
    if (typeof after.id !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(after.id)) return;
    for (const date of [after.published_at, after.discovered_at]) {
      if (date !== null && (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2})$/.test(date) || !Number.isFinite(Date.parse(date)))) return;
    }
    return { total, after };
  } catch { return; }
}

function cursorPredicate({ id, published_at, discovered_at }: NonNullable<FeedContinuation["after"]>) {
  // Lexicographic descending order, NULLS LAST on both timestamps.
  const next = (column: string, date: string | null, tie: string) => date === null
    ? `and(${column}.is.null,${tie})`
    : `or(${column}.is.null,${column}.lt.${date},and(${column}.eq.${date},${tie}))`;
  return next("published_at", published_at, next("discovered_at", discovered_at ?? null, "id.lt." + id));
}

export function buildFeedQuery(request: FeedRequest, userId: string | null, after?: FeedContinuation["after"]) {
  const { query, category, sourceId, filter, page, pageSize } = request;
  const columns = "id,title,url,excerpt,thumbnail_url,published_at,discovered_at,click_count,category,tags,source:sources(id,title,site_url,favicon_url)";
  const params = new URLSearchParams({
    select: columns + (userId ? ",reads:read_status(article_id),saved:favorites(article_id)" : ""),
    order: "published_at.desc.nullslast,discovered_at.desc.nullslast,id.desc",
    limit: String(pageSize),
    offset: String((page - 1) * pageSize),
  });
  if (after) {
    params.delete("offset");
    params.set("and", "(" + cursorPredicate(after) + ")");
  }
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

export async function getFeedPage(request: FeedRequest, userId: string | null, signal?: AbortSignal, hint?: FeedContinuation): Promise<FeedPage> {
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
  const result = await readPage(request, userId, signal, hint);
  const page = validFeedPage(request, result.total);
  if (page === request.page || result.total === 0) return result;
  return readPage({ ...request, page }, userId, signal, { total: result.total });
}

async function readPage(request: FeedRequest, userId: string | null, signal?: AbortSignal, hint?: FeedContinuation): Promise<FeedPage> {
  const host = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = getSupabaseServiceKey();
  if (!host || !key) throw new Error("Missing feed configuration");
  const params = buildFeedQuery(request, userId, hint?.after);
  const response = await fetch(`${host}/rest/v1/articles?${params}`, {
    headers: { ...getSupabaseServiceHeaders(key), ...(hint ? {} : { Prefer: "count=exact" }) },
    cache: "no-store",
    signal,
  });
  const exact = Number(response.headers.get("content-range")?.split("/")[1]);
  if (hint && response.status === 416) return readPage(request, userId, signal);
  const total = hint?.total ?? exact;
  if (response.status === 416 && Number.isSafeInteger(total)) return { articles: [], total };
  if (!response.ok || !Number.isSafeInteger(total)) throw new Error(`Feed request failed (${response.status})`);
  const rows: Row[] = await response.json();
  const expected = Math.min(request.pageSize, total - (request.page - 1) * request.pageSize);
  // A stale adjacent page, filtered-out article or changed count merits a
  // single authoritative retry, without a cursor or a count hint.
  if (hint && rows.length !== expected) return readPage(request, userId, signal);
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
