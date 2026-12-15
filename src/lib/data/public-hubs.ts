import "server-only";
import { cache } from "react";
import { CATEGORIES, type ArticleCategory } from "@/lib/categories";
import { getCachedArticlesForSource, type ArticleListItem } from "@/lib/data/articles";
import type { Source } from "./sources";
import { listPublicSourceRows, type PublicSourceRow } from "./source-options";
import { getDiscoverySnapshot } from "./discovery-snapshot";
import {
  matchesTechnologyTermText,
  MAX_PUBLIC_TECHNOLOGY_ARTICLES,
  MAX_PUBLIC_TECHNOLOGY_CANDIDATES,
  MIN_TAGGED_ARTICLES_BEFORE_TEXT_FALLBACK,
  PUBLIC_TECHNOLOGY_TERMS,
  summarizeTechnology,
  type PublicTechnologyIndexCandidateRow,
  type PublicTechnologyTermMeta,
  type TechnologySummary,
} from "./technology-index";
import {
  fetchCachedFromSupabase,
  fetchCachedRpcFromSupabase,
} from "@/lib/supabase/cached-rest";
import { SITE_URL } from "@/app/seo";

const MAX_HUB_ARTICLES = 20;

export { SITE_URL };
export {
  matchesPublicTechnologyFallbackQuery,
  matchesTechnologyTermText,
  MIN_PUBLIC_TECHNOLOGY_INDEX_ARTICLES,
  PUBLIC_TECHNOLOGY_TERMS,
  TITLE_REQUIRED_TECHNOLOGY_TERMS,
  type PublicTechnologyTermMeta,
} from "./technology-index";

export const PUBLIC_CATEGORY_IDS = CATEGORIES.filter((category) => category.id !== "all").map(
  (category) => category.id
) as ArticleCategory[];

export interface PublicCategoryMeta {
  label: string;
  title: string;
  description: string;
}

export interface PublicTechnologyHub {
  term: PublicTechnologyTermMeta;
  articles: PublicHubArticle[];
  sourceCount: number;
  relatedTags: PublicTechnologyTagSummary[];
  lastModified: string | null;
}

export interface PublicTechnologyTagSummary {
  label: string;
  articleCount: number;
}

export interface PublicTechnologyIndexItem extends TechnologySummary {
  term: PublicTechnologyTermMeta;
}

// 검색어가 가리키는 주제와 페이지의 실제 내용을 맞추기 위해 카테고리별 설명을 따로 둔다.
// id는 수집 파이프라인이 저장하는 표준 category 값과 동일하다.
export const PUBLIC_CATEGORY_META: Record<ArticleCategory, PublicCategoryMeta> = {
  frontend: {
    label: "Frontend",
    title: "프론트엔드 기술 블로그 최신 글",
    description: "기업 기술 블로그에서 React, 웹 플랫폼, 디자인 시스템과 프론트엔드 개발 경험에 관한 최신 글을 모았습니다.",
  },
  backend: {
    label: "Backend",
    title: "백엔드 기술 블로그 최신 글",
    description: "기업 기술 블로그에서 서버, API, 데이터베이스와 안정적인 서비스 운영을 다루는 최신 백엔드 글을 모았습니다.",
  },
  ai_ml: {
    label: "AI / ML",
    title: "AI·머신러닝 기술 블로그 최신 글",
    description: "기업 테크 블로그에서 생성형 AI, 머신러닝 모델과 데이터 기반 제품 개발에 관한 최신 글을 모았습니다.",
  },
  devops: {
    label: "DevOps",
    title: "DevOps 기술 블로그 최신 글",
    description: "기업 기술 블로그에서 클라우드, 인프라, 배포 자동화와 신뢰성 있는 운영에 관한 최신 글을 모았습니다.",
  },
  mobile: {
    label: "Mobile",
    title: "모바일 개발 관련 기술 블로그 최신 글",
    description: "기업 기술 블로그에서 iOS, Android, 크로스 플랫폼과 모바일 제품 개발에 관한 최신 글을 모았습니다.",
  },
  data: {
    label: "Data",
    title: "데이터 기술 블로그 최신 글",
    description: "기업 기술 블로그에서 데이터 엔지니어링, 분석, 실험과 데이터 플랫폼에 관한 최신 글을 모았습니다.",
  },
  culture: {
    label: "Culture",
    title: "개발 문화 관련 기술 블로그 최신 글",
    description: "팀의 일하는 방식, 커리어, 협업과 기술 조직 문화에 관한 최신 글을 모았습니다.",
  },
  general: {
    label: "General",
    title: "테크 블로그 최신 글",
    description: "특정 주제로 분류되지 않은 기업 기술 블로그의 기술 소식과 개발 이야기를 모았습니다.",
  },
};

export interface PublicHubArticle {
  id: string;
  title: string;
  url: string;
  excerpt: string | null;
  publishedAt: string | null;
  discoveredAt: string | null;
  category: ArticleCategory;
  tags?: string[];
  source: {
    title: string;
    slug: string;
  } | null;
}

export interface PublicCategoryHub {
  category: ArticleCategory;
  meta: PublicCategoryMeta;
  articles: PublicHubArticle[];
  lastModified: string | null;
}

export interface PublicCategoryIndexItem {
  category: ArticleCategory;
  meta: PublicCategoryMeta;
  articleCount: number;
  lastModified: string | null;
}

export interface PublicBlogHub {
  source: PublicSourceRow;
  slug: string;
  host: string;
  displayName: string;
  articles: PublicHubArticle[];
  categories: ArticleCategory[];
  relatedTechnologies: Array<{ term: PublicTechnologyTermMeta; articleCount: number }>;
}

export interface PublicBlogIndexItem {
  id: string;
  slug: string;
  displayName: string;
  host: string;
  latestArticleTitle: string | null;
  hasArticles: boolean;
  lastModified: string | null;
}

function hostFromUrl(value: string): string {
  try {
    return new URL(value).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return value.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split("/")[0].toLowerCase();
  }
}

function publicSourceDisplayName(source: Pick<Source, "title" | "site_url">): string {
  const host = hostFromUrl(source.site_url);
  if (host === "yozm.wishket.com") return "요즘IT";
  return source.title?.trim() || host;
}

function slugPart(value: string): string {
  const normalized = value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "blog";
}

/**
 * UUID처럼 관리용 식별자를 URL에 노출하지 않고, 방문자가 이해할 수 있는 제목과 호스트만으로
 * 같은 소스에 언제나 같은 공개 주소를 만든다. 호스트가 함께 들어가 제목이 같은 블로그도 구분된다.
 */
export function getPublicSourceSlug(source: Pick<Source, "title" | "site_url">): string {
  const host = hostFromUrl(source.site_url);
  const title = source.title?.trim() || host;
  const titlePart = slugPart(title);
  const hostPart = slugPart(host);
  return titlePart === hostPart ? hostPart : `${titlePart}-${hostPart}`;
}

function matchesPublicSourceSlug(source: PublicSourceRow, requestedSlug: string): boolean {
  const publicSlug = getPublicSourceSlug(source);
  if (publicSlug === requestedSlug) return true;

  // Vercel may pass a percent-encoded dynamic path parameter through to the page.
  // Compare its decoded form too so non-ASCII slugs (for example Korean blog names)
  // resolve consistently with the URLs emitted by the sitemap and blog index.
  if (!/%[\da-f]{2}/i.test(requestedSlug)) return false;
  try {
    return publicSlug === decodeURIComponent(requestedSlug);
  } catch {
    return false;
  }
}

export function isPublicCategory(value: string): value is ArticleCategory {
  return PUBLIC_CATEGORY_IDS.includes(value as ArticleCategory);
}

function toPublicArticle(
  article: Omit<ArticleListItem, "is_read" | "is_favorite">,
  sourceSlugs: Map<string, string>
): PublicHubArticle {
  const category = isPublicCategory(article.category) ? article.category : "general";
  const sourceTitle = article.source
    ? publicSourceDisplayName({ title: article.source.title, site_url: article.source.site_url })
    : null;

  return {
    id: article.id,
    title: article.title,
    url: article.url,
    excerpt: article.excerpt,
    publishedAt: article.published_at,
    discoveredAt: article.discovered_at ?? null,
    category,
    source:
      article.source && sourceTitle
        ? {
            title: sourceTitle,
            slug: sourceSlugs.get(article.source.id) ?? getPublicSourceSlug(article.source),
          }
        : null,
  };
}

interface PublicBlogIndexRow {
  source_id: string;
  latest_article_title: string | null;
  has_articles: boolean;
  last_modified: string | null;
}

interface PublicCategoryIndexRow {
  category_id: string;
  article_count: number;
  last_modified: string | null;
}

interface PublicCategoryArticleRow {
  id: string;
  title: string;
  url: string;
  excerpt: string | null;
  published_at: string | null;
  discovered_at: string | null;
  category: string;
  source_id: string;
  source_title: string | null;
  source_site_url: string;
}

export async function getPublicBlogIndex(): Promise<PublicBlogIndexItem[]> {
  const [allSources, articleIndex] = await Promise.all([
    listPublicSourceRows(),
    getDiscoverySnapshot().then(snapshot => snapshot?.blogs ?? fetchCachedRpcFromSupabase<PublicBlogIndexRow[]>("get_public_blog_index", {}, {
      revalidate: 60,
      tags: ["articles", "sources"],
    })),
  ]);
  const sources = allSources.filter((source) => source.is_active);
  const latestBySource = new Map(articleIndex.map((row) => [row.source_id, row]));

  return sources
    .map((source) => {
      const latestArticle = latestBySource.get(source.id);
      return {
        id: source.id,
        slug: getPublicSourceSlug(source),
        displayName: publicSourceDisplayName(source),
        host: hostFromUrl(source.site_url),
        latestArticleTitle: latestArticle?.latest_article_title ?? null,
        hasArticles: latestArticle?.has_articles ?? false,
        lastModified: latestArticle?.last_modified ?? null,
      };
    })
    .sort((a, b) => a.displayName.localeCompare(b.displayName, "ko"));
}

export async function getPublicCategoryIndex(): Promise<PublicCategoryIndexItem[]> {
  const rows = (await getDiscoverySnapshot())?.categories ?? await fetchCachedRpcFromSupabase<PublicCategoryIndexRow[]>("get_public_category_index", {}, {
    revalidate: 60,
    tags: ["articles", "sources"],
  });
  const byCategory = new Map(rows.map((row) => [row.category_id, row]));

  return PUBLIC_CATEGORY_IDS.flatMap((category) => {
    const row = byCategory.get(category);
    return row
      ? [{ category, meta: PUBLIC_CATEGORY_META[category], articleCount: Number(row.article_count), lastModified: row.last_modified }]
      : [];
  });
}

interface PublicTechnologyArticleRow {
  id: string;
  title: string;
  url: string;
  excerpt: string | null;
  published_at: string | null;
  discovered_at: string | null;
  category: string;
  tags: string[] | null;
  source: {
    id: string;
    title: string | null;
    site_url: string;
  };
}

interface PublicTechnologySearchRow {
  id: string;
  title: string;
  url: string;
  excerpt: string | null;
  published_at: string | null;
  category: string;
  tags: string[] | null;
  source_id: string;
  source_title: string | null;
  source_site_url: string;
}

const GENERIC_PUBLIC_ARTICLE_TAGS = new Set([
  "ai_ml", "backend", "culture", "data", "devops", "frontend", "general", "mobile",
  "blog", "development", "engineering", "tech", "technology", "개발", "기술", "기술블로그",
]);

function summarizePublicTechnologyTags(articles: PublicHubArticle[], termSlug: string): PublicTechnologyTagSummary[] {
  const counts = new Map<string, { label: string; articleCount: number }>();
  for (const article of articles) {
    const articleTags = new Set(article.tags ?? []);
    for (const rawTag of articleTags) {
      const label = rawTag.normalize("NFKC").trim();
      const key = label.toLowerCase();
      if (!key || GENERIC_PUBLIC_ARTICLE_TAGS.has(key) || matchesTechnologyTermText(label, null, termSlug)) continue;
      const current = counts.get(key);
      counts.set(key, { label: current?.label ?? label, articleCount: (current?.articleCount ?? 0) + 1 });
    }
  }

  return [...counts.values()]
    .filter((item) => item.articleCount >= 2)
    .sort((a, b) => b.articleCount - a.articleCount || a.label.localeCompare(b.label, "ko"))
    .slice(0, 8);
}

export function isPublicTechnologyTerm(value: string): boolean {
  return PUBLIC_TECHNOLOGY_TERMS.some((term) => term.slug === value);
}

export async function getPublicTechnologyHub(slug: string): Promise<PublicTechnologyHub | null> {
  const term = PUBLIC_TECHNOLOGY_TERMS.find((item) => item.slug === slug);
  if (!term) return null;

  const rows = await fetchCachedFromSupabase<PublicTechnologyArticleRow[]>(
    "articles",
    {
      select: "id,title,url,excerpt,published_at,discovered_at,category,tags,source:sources!inner(id,title,site_url)",
      tags: `cs.{${term.tag}}`,
      "source.is_active": "eq.true",
      // Choose recently discovered rows before filtering so a large backlog of
      // dated articles cannot hide newly ingested sources with no publish date.
      order: "discovered_at.desc",
      limit: String(MAX_PUBLIC_TECHNOLOGY_CANDIDATES),
    },
    { revalidate: 300, tags: ["articles", "sources"] }
  );

  let articles = rows
    .filter(
      (row) =>
        row.tags?.some((tag) => tag.toLowerCase() === term.tag) &&
        matchesTechnologyTermText(row.title, row.excerpt, term.slug)
    )
    .map((row) => ({
      id: row.id,
      title: row.title,
      url: row.url,
      excerpt: row.excerpt,
      publishedAt: row.published_at,
      discoveredAt: row.discovered_at,
      category: isPublicCategory(row.category) ? row.category : "general",
      tags: row.tags ?? [],
      source: {
        title: publicSourceDisplayName(row.source),
        slug: getPublicSourceSlug(row.source),
      },
    } satisfies PublicHubArticle));

  // Three tagged matches make a term eligible for indexing, but a page with only a
  // handful of posts is a weak landing page. Fill sparse hubs with title/excerpt
  // search results from active sources, then apply the same term-text check below.
  if (articles.length < MIN_TAGGED_ARTICLES_BEFORE_TEXT_FALLBACK) {
    const [searchRows, sources] = await Promise.all([
      fetchCachedRpcFromSupabase<PublicTechnologySearchRow[]>("search_articles", { search_query: term.query }, {
        revalidate: 300,
        tags: ["articles", "sources"],
      }),
      listPublicSourceRows(),
    ]);
    const activeSourceIds = new Set(sources.filter((source) => source.is_active).map((source) => source.id));
    const existingIds = new Set(articles.map((article) => article.id));
    const textMatches = searchRows
      .filter((row) => activeSourceIds.has(row.source_id) && matchesTechnologyTermText(row.title, row.excerpt, term.slug))
      .filter((row) => !existingIds.has(row.id))
      .map((row) => ({
        id: row.id,
        title: row.title,
        url: row.url,
        excerpt: row.excerpt,
        publishedAt: row.published_at,
        discoveredAt: null,
        category: isPublicCategory(row.category) ? row.category : "general",
        tags: row.tags ?? [],
        source: {
          title: publicSourceDisplayName({ title: row.source_title, site_url: row.source_site_url }),
          slug: getPublicSourceSlug({ title: row.source_title, site_url: row.source_site_url }),
        },
      } satisfies PublicHubArticle));

    articles = [...articles, ...textMatches];
  }

  // Some sources do not expose publication dates. Keep those articles fresh
  // using their discovery time without presenting that time as the publish date.
  articles = articles
    .sort((a, b) => {
      const aDate = a.publishedAt ?? a.discoveredAt;
      const bDate = b.publishedAt ?? b.discoveredAt;
      return (Date.parse(bDate ?? "") || 0) - (Date.parse(aDate ?? "") || 0);
    })
    .slice(0, MAX_PUBLIC_TECHNOLOGY_ARTICLES);

  const lastModified = articles.reduce<string | null>((latest, article) => {
    const candidate = article.discoveredAt ?? article.publishedAt;
    return candidate && (!latest || Date.parse(candidate) > Date.parse(latest)) ? candidate : latest;
  }, null);

  return {
    term,
    articles,
    sourceCount: new Set(articles.map((article) => article.source?.slug).filter(Boolean)).size,
    relatedTags: summarizePublicTechnologyTags(articles, term.slug),
    lastModified,
  };
}

export const getPublicTechnologyIndex = cache(async (): Promise<PublicTechnologyIndexItem[]> => {
  const snapshot = await getDiscoverySnapshot();
  if (snapshot) {
    return PUBLIC_TECHNOLOGY_TERMS.flatMap((term) => {
      const summary = snapshot.technologies[term.slug];
      return summary ? [{ term, ...summary }] : [];
    });
  }

  // A missing snapshot must not trigger all per-term queries in the request path.
  // Only show verifiable recent tagged matches while the index is being rebuilt.
  const rows = await fetchCachedFromSupabase<PublicTechnologyIndexCandidateRow[]>(
    "articles",
    {
      select: "id,title,excerpt,published_at,discovered_at,tags,source:sources!inner(is_active)",
      "source.is_active": "eq.true",
      order: "discovered_at.desc,id.desc",
      limit: "500",
    },
    { revalidate: 300, tags: ["articles", "sources"] }
  );
  return PUBLIC_TECHNOLOGY_TERMS.flatMap((term) => {
    const summary = summarizeTechnology(term, rows.filter((row) => row.tags?.includes(term.tag)));
    return summary ? [{ term, ...summary }] : [];
  });
});

export async function getPublicCategoryHub(category: string): Promise<PublicCategoryHub | null> {
  if (!isPublicCategory(category)) return null;

  const [rows, sources] = await Promise.all([
    fetchCachedRpcFromSupabase<PublicCategoryArticleRow[]>("get_public_category_articles", {
      category_id: category,
      requested_limit: String(MAX_HUB_ARTICLES),
    }, { revalidate: 60, tags: ["articles", "sources"] }),
    listPublicSourceRows(),
  ]);
  const sourceSlugs = new Map(
    sources.filter((source) => source.is_active).map((source) => [source.id, getPublicSourceSlug(source)])
  );
  const articles = rows.map((article) => {
    const categoryId = isPublicCategory(article.category) ? article.category : "general";
    const sourceTitle = publicSourceDisplayName({
      title: article.source_title,
      site_url: article.source_site_url,
    });
    return {
      id: article.id,
      title: article.title,
      url: article.url,
      excerpt: article.excerpt,
      publishedAt: article.published_at,
      discoveredAt: article.discovered_at,
      category: categoryId,
      source: {
        title: sourceTitle,
        slug: sourceSlugs.get(article.source_id) ?? getPublicSourceSlug({
          title: article.source_title,
          site_url: article.source_site_url,
        }),
      },
    } satisfies PublicHubArticle;
  });

  const lastModified = articles.reduce<string | null>((latest, article) => {
    const candidate = article.discoveredAt ?? article.publishedAt;
    return candidate && (!latest || Date.parse(candidate) > Date.parse(latest)) ? candidate : latest;
  }, null);

  return {
    category,
    meta: PUBLIC_CATEGORY_META[category],
    articles,
    lastModified,
  };
}

export async function getPublicBlogHub(slug: string): Promise<PublicBlogHub | null> {
  const sources = (await listPublicSourceRows()).filter((source) => source.is_active);
  const source = sources.find((item) => matchesPublicSourceSlug(item, slug));
  if (!source) return null;

  const sourceArticles = await getCachedArticlesForSource(source.id, MAX_HUB_ARTICLES);
  const sourceSlugs = new Map(sources.map((item) => [item.id, getPublicSourceSlug(item)]));
  const articles = sourceArticles.slice(0, MAX_HUB_ARTICLES).map((article) => toPublicArticle(article, sourceSlugs));
  const categories = Array.from(
    new Set(sourceArticles.map((article) => (isPublicCategory(article.category) ? article.category : "general")))
  );
  const relatedTechnologies = await getRelatedPublicTechnologies(articles);

  return {
    source,
    slug: getPublicSourceSlug(source),
    host: hostFromUrl(source.site_url),
    displayName: publicSourceDisplayName(source),
    articles,
    categories,
    relatedTechnologies,
  };
}

async function getRelatedPublicTechnologies(
  articles: PublicHubArticle[]
): Promise<Array<{ term: PublicTechnologyTermMeta; articleCount: number }>> {
  const candidates = PUBLIC_TECHNOLOGY_TERMS
    .map((term) => ({
      term,
      articleCount: articles.filter((article) => matchesTechnologyTermText(article.title, article.excerpt, term.slug)).length,
    }))
    .filter((technology) => technology.articleCount >= 2)
    .sort((a, b) => b.articleCount - a.articleCount || a.term.label.localeCompare(b.term.label, "ko"));

  if (candidates.length === 0) return [];
  const indexed = new Set((await getPublicTechnologyIndex()).map(({ term }) => term.slug));
  return candidates.filter(({ term }) => indexed.has(term.slug)).slice(0, 8);
}
