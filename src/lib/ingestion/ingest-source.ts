import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseFeed, type ParsedFeed } from "./parse-feed";
import { getFeedValidator, setFeedValidator, type FeedValidator } from "./feed-validators";
import { scrapeSource } from "./scrape-source";
import { canonicalizeUrl } from "./dedup";
import { mirrorThumbnail } from "@/lib/storage/thumbnails";
import { isThumbnailMirroringEnabled } from "@/lib/storage/thumbnail-policy";
import { classifyArticlesBatch } from "./category-classifier";
import type { FeedType, NormalizedArticle, ScrapeConfig } from "./types";
import { isArticleSummaryEnabled, isArticleSummaryQueueEnabled } from "./article-summary";
import { enqueuePendingSummaryJobs, getRecentSummaryRetryIds } from "./summary-job-queue";
import { summarizeArticlesDirect } from "./run-summary-jobs";
import { getIngestionErrorMessage, IngestionInfrastructureError } from "./error-message";
import { readWithTransientSupabaseRetry } from "./retry-supabase-read";

const POSTGRES_UNIQUE_VIOLATION = "23505";
const ARTICLE_CONCURRENCY = 4;
// Keep PostgREST `in` filters short enough for feed URLs with long slugs.
const ARTICLE_LOOKUP_BATCH_SIZE = 25;
const INGESTION_TIMING_SOURCE_IDS = new Set(
  (process.env.INGESTION_TIMING_SOURCE_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean),
);

async function withSourceStageTiming<T>(
  sourceId: string,
  stage: string,
  operation: () => Promise<T>,
  summarize?: (result: T) => Record<string, number | string | boolean>,
): Promise<T> {
  if (!INGESTION_TIMING_SOURCE_IDS.has(sourceId)) return operation();

  const startedAt = Date.now();
  console.info(JSON.stringify({ event: "ingestion_stage_start", sourceId, stage }));
  try {
    const result = await operation();
    console.info(JSON.stringify({
      event: "ingestion_stage_done",
      sourceId,
      stage,
      durationMs: Date.now() - startedAt,
      ...summarize?.(result),
    }));
    return result;
  } catch (error) {
    console.info(JSON.stringify({
      event: "ingestion_stage_error",
      sourceId,
      stage,
      durationMs: Date.now() - startedAt,
      errorName: error instanceof Error ? error.name : "UnknownError",
      error: getIngestionErrorMessage(error),
    }));
    throw error;
  }
}

interface ArticleCandidate {
  article: NormalizedArticle;
  index: number;
  canonicalUrl: string;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  const workerCount = Math.min(concurrency, items.length);

  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex++;
      results[index] = await mapper(items[index], index);
    }
  }));

  return results;
}

export interface SourceRow {
  id: string;
  site_url: string;
  feed_url: string | null;
  feed_type: FeedType;
  scrape_config: ScrapeConfig | null;
}

type InsertedArticleRow = { articleId: string; thumbnailUrl: string | null; index: number };

export async function processInsertedArticleMetadata(
  supabase: SupabaseClient,
  insertedRows: readonly InsertedArticleRow[],
  articles: readonly Pick<NormalizedArticle, "title" | "excerpt">[],
  dependencies: {
    mirrorEnabled?: boolean;
    mirror?: typeof mirrorThumbnail;
    classify?: typeof classifyArticlesBatch;
  } = {},
): Promise<void> {
  if (insertedRows.length === 0) return;
  const mirrorEnabled = dependencies.mirrorEnabled ?? isThumbnailMirroringEnabled();
  const mirror = dependencies.mirror ?? mirrorThumbnail;
  const classify = dependencies.classify ?? classifyArticlesBatch;

  await Promise.all([
    (async () => {
      if (!mirrorEnabled) return;
      await mapWithConcurrency(
        insertedRows.filter((row) => row.thumbnailUrl),
        ARTICLE_CONCURRENCY,
        async (row) => {
          const mirroredUrl = await mirror(supabase, row.thumbnailUrl!, row.articleId);
          if (mirroredUrl) {
            const { error } = await supabase.from("articles")
              .update({ thumbnail_url: mirroredUrl })
              .eq("id", row.articleId);
            if (error) throw new IngestionInfrastructureError("Update mirrored article thumbnail", error);
          }
        },
      );
    })(),
    (async () => {
      const classifications = await classify(
        insertedRows.map((row) => ({ title: articles[row.index].title, excerpt: articles[row.index].excerpt })),
      );
      await mapWithConcurrency(
        [...insertedRows],
        ARTICLE_CONCURRENCY,
        async (row, index) => {
          const classification = classifications[index];
          if (!classification) return;
          const { error } = await supabase.from("articles")
            .update({ category: classification.category, tags: classification.tags })
            .eq("id", row.articleId);
          if (error) throw new IngestionInfrastructureError("Update article classification", error);
        },
      );
    })(),
  ]);
}

export async function fetchArticlesForSource(source: SourceRow, signal?: AbortSignal): Promise<NormalizedArticle[]> {
  return (await fetchSourceFeed(source, signal)).articles;
}

async function fetchSourceFeed(source: SourceRow, signal?: AbortSignal, validator?: FeedValidator): Promise<ParsedFeed> {
  if ((source.feed_type === "rss" || source.feed_type === "atom") && source.feed_url) {
    return parseFeed(source.feed_url, signal, validator);
  }
  if (source.feed_type === "scrape" && source.scrape_config) {
    return { title: null, articles: await scrapeSource(source.site_url, source.scrape_config, signal) };
  }
  throw new Error(`소스(${source.id})의 수집 방식을 결정할 수 없습니다 (feed_type=${source.feed_type})`);
}

/**
 * 소스 하나를 수집해 articles 테이블에 삽입한다.
 * 두 종류의 중복을 모두 막는다 (docs/decisions.md 참고):
 *  - unique(source_id, dedup_key): 같은 소스를 재수집할 때 같은 글이 다시 쌓이는 것 방지
 *  - unique(canonical_url): 서로 다른 소스(예: 원본 블로그 + 큐레이션 사이트)가 같은 글을 가리킬 때 중복 방지
 * 두 제약 중 하나라도 걸리면(23505) 실패로 보지 않고 "중복으로 건너뜀"으로 처리한다.
 *
 * 피드에서 얻지 못한 썸네일은 별도 작업에서 보완한다. 원문 응답 속도가 새 글 저장을 막지 않도록 한다.
 */
export function feedFingerprint(articles: Pick<NormalizedArticle, "url">[]) {
  const links = new Set<string>();
  for (const article of articles) {
    try { links.add(canonicalizeUrl(article.url)); } catch { /* ignore malformed URLs */ }
  }
  if (links.size < 3) return undefined;
  return createHash("sha256").update(JSON.stringify([...links].sort())).digest("hex");
}

export async function ingestSource(
  supabase: SupabaseClient,
  source: SourceRow,
  signal?: AbortSignal,
): Promise<{ found: number; inserted: number; duplicates: number; notModified?: boolean; feedHash?: string }> {
  const { articles, validator, notModified } = await withSourceStageTiming(
    source.id,
    "fetch_feed",
    () => fetchSourceFeed(source, signal, getFeedValidator(source.id)),
    (result) => ({ articles: result.articles.length, notModified: Boolean(result.notModified) }),
  );
  // On a partial write, the next sweep still needs the full feed for dedup and
  // summary queue reconciliation. Publish the validator only after all writes.
  const result = await storeSourceArticles(supabase, source, articles, signal);
  signal?.throwIfAborted();
  setFeedValidator(source.id, validator);
  if (notModified) console.info(JSON.stringify({ event: "feed_not_modified", sourceId: source.id }));
  if (notModified) return { ...result, notModified: true };
  const feedHash = feedFingerprint(articles);
  return feedHash ? { ...result, feedHash } : result;
}

async function storeSourceArticles(
  supabase: SupabaseClient,
  source: SourceRow,
  articles: NormalizedArticle[],
  signal?: AbortSignal,
) {
  if (articles.length === 0) {
    return { found: 0, inserted: 0, duplicates: 0 };
  }

  const candidates: ArticleCandidate[] = articles.map((article, index) => {
    let canonicalUrl: string;
    try {
      canonicalUrl = canonicalizeUrl(article.url);
    } catch {
      canonicalUrl = article.url;
    }
    return { article, index, canonicalUrl };
  });
  const existingDedupKeys = new Set<string>();
  const existingCanonicalUrls = new Set<string>();
  const existingSummaryCandidates = new Map<string, string | null>();
  const candidateBatches = Array.from(
    { length: Math.ceil(candidates.length / ARTICLE_LOOKUP_BATCH_SIZE) },
    (_, batchIndex) => candidates.slice(
      batchIndex * ARTICLE_LOOKUP_BATCH_SIZE,
      (batchIndex + 1) * ARTICLE_LOOKUP_BATCH_SIZE
    )
  );

  // Check both unique keys before inserting repeated feed entries.
  await withSourceStageTiming(source.id, "read_existing_articles", () =>
    mapWithConcurrency(candidateBatches, 2, async (batch) => {
      const [dedupRows, canonicalRows] = await Promise.all([
        withSourceStageTiming(
          source.id,
          "read_source_dedup_keys",
          () => readWithTransientSupabaseRetry(
            () => supabase.from("articles")
              .select("id,dedup_key,discovered_at")
              .eq("source_id", source.id)
              .in("dedup_key", batch.map(({ article }) => article.dedupKey)),
            "Read existing article dedup keys",
            undefined,
            signal,
          ),
        ),
        withSourceStageTiming(
          source.id,
          "read_canonical_urls",
          () => readWithTransientSupabaseRetry(
            () => supabase.from("articles")
              .select("id,canonical_url,discovered_at")
              .in("canonical_url", batch.map(({ canonicalUrl }) => canonicalUrl)),
            "Read existing canonical article URLs",
            undefined,
            signal,
          ),
        ),
      ]);

      for (const row of dedupRows ?? []) {
        existingDedupKeys.add(row.dedup_key);
        existingSummaryCandidates.set(row.id, row.discovered_at);
      }
      for (const row of canonicalRows ?? []) {
        existingCanonicalUrls.add(row.canonical_url);
        existingSummaryCandidates.set(row.id, row.discovered_at);
      }
    }),
    () => ({ candidates: candidates.length, batches: candidateBatches.length }),
  );

  const seenDedupKeys = new Set<string>();
  const seenCanonicalUrls = new Set<string>();
  const newCandidates = candidates.filter((candidate) => {
    const isDuplicate = existingDedupKeys.has(candidate.article.dedupKey) ||
      existingCanonicalUrls.has(candidate.canonicalUrl) ||
      seenDedupKeys.has(candidate.article.dedupKey) ||
      seenCanonicalUrls.has(candidate.canonicalUrl);
    seenDedupKeys.add(candidate.article.dedupKey);
    seenCanonicalUrls.add(candidate.canonicalUrl);
    return !isDuplicate;
  });

  if (isArticleSummaryQueueEnabled() && existingSummaryCandidates.size > 0) {
    // Reconcile recent inserts from a failed queue write without backfilling the old feed.
    const retryIds = getRecentSummaryRetryIds(
      [...existingSummaryCandidates].map(([id, discovered_at]) => ({ id, discovered_at })),
    );
    await withSourceStageTiming(
      source.id,
      "reconcile_summary_jobs",
      () => enqueuePendingSummaryJobs(supabase, retryIds),
      (count) => ({ jobs: count }),
    );
  }

  if (newCandidates.length === 0) {
    return { found: articles.length, inserted: 0, duplicates: articles.length };
  }

  const insertResults = await withSourceStageTiming(source.id, "insert_new_articles", () =>
    mapWithConcurrency(
      newCandidates,
      ARTICLE_CONCURRENCY,
      async ({ article: a, index, canonicalUrl }) => {
        const thumbnailUrl = a.thumbnailUrl;

        // category/tags는 DB 기본값('general'/'{}')으로 두고, 새로 삽입된 글만 아래에서 분류해 채운다.
        const { data: insertedRow, error } = await supabase
          .from("articles")
          .insert({
            source_id: source.id,
            title: a.title,
            url: a.url,
            canonical_url: canonicalUrl,
            excerpt: a.excerpt,
            thumbnail_url: thumbnailUrl,
            published_at: a.publishedAt,
            dedup_key: a.dedupKey,
          })
          .select("id")
          .single();

        if (error) {
          if (error.code === POSTGRES_UNIQUE_VIOLATION) {
            return { duplicate: true as const };
          }
          throw new IngestionInfrastructureError("Insert article", error);
        }
        return { duplicate: false as const, articleId: insertedRow.id, thumbnailUrl, index };
      }
    ),
    (result) => ({ inserted: result.filter((row) => !row.duplicate).length }),
  );

  const insertedRows = insertResults.filter(
    (r): r is { duplicate: false; articleId: string; thumbnailUrl: string | null; index: number } => !r.duplicate
  );
  const duplicates = articles.length - insertedRows.length;

  // 새로 들어온 글만(중복 제외) (1) 썸네일을 우리 스토리지로 미러링하고 (2) AI로 카테고리/태그를
  // 분류한다 — 둘 다 새 글에만 필요한 후처리이고 서로 독립적이라 병렬로 진행한다.
  // 2026-08-20 결정: 원래는 매 실행마다 feed 전체(대부분 이미 저장된 중복)를 다시 분류해서 소스당
  // 최대 AI_TIMEOUT_MS(20초)가 삽입 전에 그대로 더해졌음 — 중복 글의 분류 결과는 애초에 insert가
  // 23505로 버려지면서 한 번도 저장되지 않는 완전한 낭비였고, 이 지연이 크론의 소스별 시간 상한과
  // 겹쳐 타임아웃의 실제 원인 중 하나였다(docs/decisions.md 참고). 새 글만 대상으로 하면 평소(중복만
  // 있는 날)엔 이 블록이 API 호출 없이 즉시 끝난다.
  await withSourceStageTiming(source.id, "classify_and_queue_summaries", () => Promise.all([
    processInsertedArticleMetadata(supabase, insertedRows, articles),
    (async () => {
      if (!isArticleSummaryQueueEnabled() || insertedRows.length === 0) return;
      const insertedIds = insertedRows.map((r) => r.articleId);
      if (!isArticleSummaryEnabled()) {
        // Free ingestion workers can enqueue work without receiving an OpenAI key.
        await enqueuePendingSummaryJobs(supabase, insertedIds);
        return;
      }
      // 곳간 목록에 노출되기 전 새로 등록된 글의 본문 추출 및 AI 요약을 즉시 생성
      try {
        await summarizeArticlesDirect(insertedIds, supabase);
      } catch (summaryError) {
        console.error(`Immediate direct summary failed for source ${source.id}:`, summaryError);
        // 직접 실행 중 예외 발생 시 백그라운드 큐로 폴백 등록
        await enqueuePendingSummaryJobs(supabase, insertedIds);
      }
    })(),
  ]));

  return { found: articles.length, inserted: insertedRows.length, duplicates };
}
