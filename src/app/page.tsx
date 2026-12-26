import { Suspense } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { getFeedPage } from "@/lib/data/feed-page";
import { FEED_PREFERENCE, initialFeedRequest, feedParams, validFeedPage, type FeedRequest } from "@/lib/feed-page";
import { listSourceOptions } from "@/lib/data/source-options";
import { ArticleList } from "@/components/article-list";
import { ArticleListSkeleton } from "@/components/article-list-skeleton";
import { PageHeader } from "@/components/page-header";
import { HeaderAuthSlot } from "@/components/header-auth-slot";
import { OnboardingModalSlot } from "@/components/onboarding-modal-slot";
import { DeferredArticleList } from "@/components/deferred-article-list";
import { ArticleListStaticPreview } from "@/components/article-list-static-preview";
import { getCurrentUser } from "@/lib/supabase/current-user";
import discoveryStyles from "./home-discovery.module.css";
import {
  ARTICLE_DEFAULT_VIEW,
  ARTICLE_VIEW_COOKIE,
} from "@/lib/article-feed-constants";

export const fetchCache = "default-cache";
export const runtime = "nodejs";
const ONBOARDING_DISMISSED_COOKIE = "techgotgan_onboarding_dismissed";

async function ArticleListSection({
  request, initialView, deferFirstThumbnail,
}: {
  request: FeedRequest;
  initialView: "list" | "card";
  deferFirstThumbnail: boolean;
}) {
  const [feed, sources, user] = await Promise.all([
    getCurrentUser().then(user => getFeedPage(request, user?.id ?? null)),
    listSourceOptions(),
    getCurrentUser(),
  ]);
  const page = validFeedPage(request, feed.total);
  const props = {
    articles: feed.articles, total: feed.total, sources, initialView, deferFirstThumbnail,
    initialPage: page, initialFilter: request.filter, initialSourceId: request.sourceId,
    initialCategory: request.category, initialPageSize: request.pageSize, initialQuery: request.query,
  };
  // Reset page-local caches when the account or server navigation changes.
  const key = [user?.id ?? "guest", feedParams(request)].join(":");
  if (request.query || request.page !== 1 || request.sourceId !== "all" || request.category !== "all"
    || request.filter !== "unread" || !feed.articles.length) {
    return <ArticleList key={key} {...props} />;
  }
  return (
    <DeferredArticleList key={key} {...props}>
      <ArticleListStaticPreview {...props} />
    </DeferredArticleList>
  );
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
    page?: string;
    onboarding?: string;
    preview_onboarding?: string;
  }>;
}) {
  await connection();
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (typeof value === "string") params.set(key, value);
  }
  const cookieStore = await cookies();
  const initialView = cookieStore.get(ARTICLE_VIEW_COOKIE)?.value === "list" ? "list" : ARTICLE_DEFAULT_VIEW;
  const forceOnboardingPreview = Boolean(params.get("onboarding") || params.get("preview_onboarding"));
  const hasDismissedOnboarding = cookieStore.get(ONBOARDING_DISMISSED_COOKIE)?.value === "true";
  const deferFirstThumbnail = forceOnboardingPreview;
  const request = initialFeedRequest(params, cookieStore.get(FEED_PREFERENCE)?.value);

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
        <ArticleListSection request={request} initialView={initialView} deferFirstThumbnail={deferFirstThumbnail} />
      </Suspense>
    </main>
  );
}
