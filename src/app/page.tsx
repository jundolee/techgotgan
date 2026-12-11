import { Suspense } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { attachUserState, getCachedArticleFeed, searchArticles, type ArticleFilter } from "@/lib/data/articles";
import { listSources } from "@/lib/data/sources";
import { ArticleList } from "@/components/article-list";
import { ArticleListSkeleton } from "@/components/article-list-skeleton";
import { PageHeader } from "@/components/page-header";
import { HeaderAuthSlot } from "@/components/header-auth-slot";
import { OnboardingModalSlot } from "@/components/onboarding-modal-slot";
import { DeferredArticleList } from "@/components/deferred-article-list";
import { ArticleListStaticPreview } from "@/components/article-list-static-preview";
import { getCurrentUser } from "@/lib/supabase/current-user";
import { CATEGORY_MAP, type CategoryId } from "@/lib/categories";
import discoveryStyles from "./home-discovery.module.css";
import {
  ARTICLE_PAGE_SIZE_OPTIONS,
  ARTICLE_VIEW_COOKIE,
  type ArticlePageSize,
} from "@/lib/article-feed-constants";

// dynamic="force-dynamic"을 쓰면 모든 fetch()가 cache: "no-store"로 강제되어 PostgREST 캐시가 무력화된다.
// fetchCache = "default-cache"를 지정해 searchParams로 인한 동적 렌더링을 유지하면서도
// fetchCachedFromSupabase의 force-cache(60초 Vercel Data Cache)가 정상 작동하게 한다.
export const fetchCache = "default-cache";
// 전역 SEO 메타데이터가 포함된 홈은 Edge 함수 크기 제한을 피하기 위해 Node.js에서 렌더링한다.
export const runtime = "nodejs";
const ONBOARDING_DISMISSED_COOKIE = "techgotgan_onboarding_dismissed";

// 필터 탭을 명시적으로 고르지 않았을 때의 기본값 — 검색 중이 아니면 "안읽음"이 자연스럽지만,
// 검색은 이미 읽은 글을 다시 찾으려는 경우가 흔해서 검색어가 있을 땐 기본을 "전체"로 바꾼다.
function parseFilter(raw: string | undefined, hasQuery: boolean): ArticleFilter {
  if (raw === "read" || raw === "all" || raw === "favorite" || raw === "unread") return raw;
  return hasQuery ? "all" : "unread";
}

function parseCategory(raw: string | undefined): CategoryId {
  if (raw && CATEGORY_MAP.has(raw as CategoryId)) return raw as CategoryId;
  return "all";
}

function parsePageSize(raw: string | undefined): ArticlePageSize {
  const value = Number(raw);
  return ARTICLE_PAGE_SIZE_OPTIONS.includes(value as ArticlePageSize) ? value as ArticlePageSize : 30;
}

/**
 * 글 목록 조회(캐시돼 있어도 방문자별 read_status 조회는 매번 발생)를 Suspense 경계 안에 둬서,
 * 헤더는 즉시 그리고 목록은 스켈레톤을 먼저 보여준 뒤 스트리밍으로 채운다.
 */
async function ArticleListSection({
  initialFilter,
  initialSourceId,
  initialCategory,
  initialView,
  initialPageSize,
  initialQuery,
  deferFirstThumbnail,
  deferInteractiveList,
  hasSupabaseAuthCookie,
}: {
  initialFilter: ArticleFilter;
  initialSourceId: string;
  initialCategory: CategoryId;
  initialView: "list" | "card";
  initialPageSize: ArticlePageSize;
  initialQuery: string;
  deferFirstThumbnail: boolean;
  deferInteractiveList: boolean;
  hasSupabaseAuthCookie: boolean;
}) {
  const shouldSearchInitially = Array.from(initialQuery.trim()).length >= 2;
  const shouldDeferInteractiveList = deferInteractiveList && !shouldSearchInitially;
  if (shouldDeferInteractiveList) {
    // Signed-in users need the same feed window as the deferred list before filtering unread items.
    // Anonymous users have no read state, so fetching only the selected page is enough for a stable preview.
    const [user, rawArticles, sources] = await Promise.all([
      getCurrentUser(),
      getCachedArticleFeed(hasSupabaseAuthCookie ? undefined : initialPageSize),
      listSources(),
    ]);
    const userId = user?.id ?? null;
    const previewArticles = await attachUserState(rawArticles, userId);
    const sourceOptions = toSourceOptions(sources);
    const hasVisiblePreview = previewArticles.some((article) => {
      if (initialFilter === "unread") return !article.is_read;
      if (initialFilter === "read") return article.is_read;
      if (initialFilter === "favorite") return article.is_favorite;
      return true;
    });

    // 로그인 사용자가 최근 12건을 이미 모두 읽은 경우 정적 미리보기(12건)만으로는
    // 화면이 빈 스켈레톤으로 오래 멈춰 에러처럼 보이므로 즉시 전체 피드로 전환한다.
    if (hasVisiblePreview || !userId) {
      return (
        <DeferredArticleList
          initialFilter={initialFilter}
          initialSourceId={initialSourceId}
          initialCategory={initialCategory}
          initialView={initialView}
          initialPageSize={initialPageSize}
          initialQuery={initialQuery}
          deferFirstThumbnail={deferFirstThumbnail}
        >
          <ArticleListStaticPreview
            articles={previewArticles}
            sources={sourceOptions}
            initialFilter={initialFilter}
            initialSourceId={initialSourceId}
            initialCategory={initialCategory}
            initialView={initialView}
            initialPageSize={initialPageSize}
            deferFirstThumbnail={deferFirstThumbnail}
          />
        </DeferredArticleList>
      );
    }

    const fullRawArticles = await getCachedArticleFeed();
    const fullArticles = await attachUserState(fullRawArticles, userId);
    return (
      <ArticleList
        articles={fullArticles}
        sources={sourceOptions}
        initialFilter={initialFilter}
        initialSourceId={initialSourceId}
        initialCategory={initialCategory}
        initialView={initialView}
        initialPageSize={initialPageSize}
        initialQuery={initialQuery}
        deferFirstThumbnail={deferFirstThumbnail}
      />
    );
  }

  // 세션 확인, 글 목록 캐시 조회, 소스 목록 조회를 모두 병렬로 시작해 첫 응답 지연을 최소화한다.
  const [user, rawArticles, sources] = await Promise.all([
    getCurrentUser(),
    shouldSearchInitially ? null : getCachedArticleFeed(),
    listSources(),
  ]);
  const userId = user?.id ?? null;

  // 검색어(q)가 있을 때만 예외 — 검색은 최근 200개 캐시가 아니라 전체 아카이브를 대상으로 해야 하므로
  // searchArticles()로 DB에서 직접 검색해온다.
  const articles = shouldSearchInitially
    ? await searchArticles(initialQuery, userId)
    : await attachUserState(rawArticles!, userId);

  const sourceOptions = toSourceOptions(sources);

  return (
    <ArticleList
      articles={articles}
      sources={sourceOptions}
      initialFilter={initialFilter}
      initialSourceId={initialSourceId}
      initialCategory={initialCategory}
      initialView={initialView}
      initialPageSize={initialPageSize}
      initialQuery={initialQuery}
      deferFirstThumbnail={deferFirstThumbnail}
    />
  );
}

function toSourceOptions(sources: Awaited<ReturnType<typeof listSources>>) {
  return sources
    .map((source) => ({ id: source.id, label: source.title ?? source.site_url, faviconUrl: source.favicon_url }))
    .sort((a, b) => a.label.localeCompare(b.label, "ko"));
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{
    filter?: string;
    source?: string;
    category?: string;
    q?: string;
    pageSize?: string;
    onboarding?: string;
    preview_onboarding?: string;
  }>;
}) {
  await connection();
  const {
    filter: rawFilter,
    source: sourceId,
    category: rawCategory,
    q,
    pageSize: rawPageSize,
    onboarding,
    preview_onboarding: previewOnboarding,
  } = await searchParams;
  const cookieStore = await cookies();
  const initialView = cookieStore.get(ARTICLE_VIEW_COOKIE)?.value === "list" ? "list" : "card";
  const forceOnboardingPreview = Boolean(onboarding || previewOnboarding);
  const hasDismissedOnboarding = cookieStore.get(ONBOARDING_DISMISSED_COOKIE)?.value === "true";
  const deferFirstThumbnail = forceOnboardingPreview;
  const initialQuery = (q ?? "").trim();
  const initialFilter = parseFilter(rawFilter, initialQuery.length > 0);
  const initialCategory = parseCategory(rawCategory);
  const initialPageSize = parsePageSize(rawPageSize);
  const deferInteractiveList = !initialQuery && !rawFilter && !sourceId && !rawCategory;
  // Use the same session-cookie check as getCurrentUser to decide whether the preview needs a full unread-filter window.
  const hasSupabaseAuthCookie = cookieStore
    .getAll()
    .some((cookie) => cookie.name.startsWith("sb-") && cookie.name.includes("-auth-token"));

  return (
    <main>
      {/* 소스 관리(/sources)는 관리자 전용이라 눈에 띄는 링크를 두지 않는다 — 주소를 직접 아는 사람만 접근 (docs/decisions.md 참고) */}
      <PageHeader authSlot={<HeaderAuthSlot />} exploreMenu />

      {/* 처음 방문한 사람도 이 사이트가 무엇을 보여주는지 한눈에 파악할 수 있도록 간결한 단일 히어로만 배치 */}
      <section className={discoveryStyles.heroBand} aria-label="서비스 소개">
        <div className={discoveryStyles.heroMain}>
          <p className={discoveryStyles.eyebrow}>
            토스 · 우아한형제들 · 당근 · 카카오 · NAVER D2 등 기업 기술 블로그 아카이브
          </p>
          <h1 className={discoveryStyles.heroTitle}>
            기업 기술 블로그 최신 글, 매일 한곳에서 핵심 요약까지.
          </h1>
          <div className={discoveryStyles.heroSubrow}>
            <p className={discoveryStyles.heroDesc}>
              흩어진 국내외 개발·AI·인프라 블로그 새 글을 한 피드에서 검색하고, 원문과 요약을 로그인 없이 바로 읽으세요.
            </p>
            <OnboardingModalSlot
              initialOpen={forceOnboardingPreview}
              showTrigger={!hasDismissedOnboarding && !forceOnboardingPreview}
            />
          </div>
        </div>
      </section>

      <Suspense fallback={<ArticleListSkeleton view={initialView} />}>
        <ArticleListSection
          initialFilter={initialFilter}
          initialSourceId={sourceId ?? "all"}
          initialCategory={initialCategory}
          initialView={initialView}
          initialPageSize={initialPageSize}
          initialQuery={initialQuery}
          deferFirstThumbnail={deferFirstThumbnail}
          deferInteractiveList={deferInteractiveList}
          hasSupabaseAuthCookie={hasSupabaseAuthCookie}
        />
      </Suspense>
    </main>
  );
}
