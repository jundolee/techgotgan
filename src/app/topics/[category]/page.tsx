import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Text } from "@seed-design/react";
import { ArticleLink } from "@/components/article-link";
import { AudienceLandingActionLink } from "@/components/audience-landing-action-link";
import { PageHeader } from "@/components/page-header";
import { ShareButton } from "@/components/share-button";
import { RelatedProblemGuides } from "@/components/related-problem-guides";
import {
  SITE_URL,
  getPublicCategoryIndex,
  getPublicCategoryHub,
  getPublicTechnologyIndex,
  isPublicCategory,
  type PublicHubArticle,
} from "@/lib/data/public-hubs";
import { SITE_NAME } from "@/app/seo";

// 공개 허브는 Supabase 읽기 모듈을 함께 번들링하므로 기본 Node.js 런타임을 사용한다.
export const runtime = "nodejs";
// params로 동적 렌더링돼도 공개 데이터의 fetch 캐시는 유지한다.
export const fetchCache = "default-cache";

type TopicPageProps = { params: Promise<{ category: string }> };

function topicUrl(category: string): string {
  return `${SITE_URL}/topics/${encodeURIComponent(category)}`;
}

function formatDate(iso: string | null): string | null {
  return iso ? new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long", day: "numeric" }).format(new Date(iso)) : null;
}

function ArticleList({ articles }: { articles: PublicHubArticle[] }) {
  if (articles.length === 0) {
    return (
      <Text as="p" textStyle="t4Regular" color="var(--seed-color-fg-neutral-muted)">
        아직 이 주제로 수집된 글이 없습니다. 다른 주제의 최신 글을 살펴보세요.
      </Text>
    );
  }

  return (
    <ul style={{ listStyle: "none", display: "flex", flexDirection: "column", gap: 16 }}>
      {articles.map((article) => (
        <li
          key={article.id}
          style={{ borderBottom: "1px solid var(--seed-color-stroke-neutral-subtle)", paddingBottom: 16 }}
        >
          <ArticleLink articleId={article.id} articleTitle={article.title} href={`/articles/${encodeURIComponent(article.id)}`} sourceUrl={article.url} style={{ display: "block" }}>
            <Text as="h3" textStyle="t5Bold" color="fg.neutral">
              {article.title}
            </Text>
            {article.excerpt && (
              <Text as="p" textStyle="t3Regular" color="var(--seed-color-fg-neutral-muted)" style={{ marginTop: 6 }}>
                {article.excerpt}
              </Text>
            )}
          </ArticleLink>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
            {article.source && (
              <Link href={`/blogs/${encodeURIComponent(article.source.slug)}`}>
                <Text as="span" textStyle="t2Medium" color="var(--seed-color-fg-brand)">
                  {article.source.title}
                </Text>
              </Link>
            )}
            {formatDate(article.publishedAt) && (
              <Text as="span" textStyle="t2Regular" color="var(--seed-color-fg-neutral-muted)">
                {formatDate(article.publishedAt)}
              </Text>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export async function generateMetadata({ params }: TopicPageProps): Promise<Metadata> {
  await connection();
  const { category } = await params;
  if (!isPublicCategory(category)) return { robots: { index: false, follow: false } };

  const hub = await getPublicCategoryHub(category);
  if (!hub) return { robots: { index: false, follow: false } };

  const title = hub.meta.title;
  const socialTitle = `${title} | ${SITE_NAME}`;
  const canonical = topicUrl(category);
  return {
    title,
    description: hub.meta.description,
    robots: hub.articles.length > 0 ? undefined : { index: false, follow: false },
    alternates: { canonical },
    openGraph: { title: socialTitle, description: hub.meta.description, url: canonical, type: "website", locale: "ko_KR" },
    twitter: { card: "summary", title: socialTitle, description: hub.meta.description },
  };
}

export default async function TopicPage({ params }: TopicPageProps) {
  await connection();
  const { category } = await params;
  const hub = await getPublicCategoryHub(category);
  if (!hub) notFound();

  const canonical = topicUrl(hub.category);
  const [categoryIndex, technologyIndex] = await Promise.all([
    getPublicCategoryIndex(),
    getPublicTechnologyIndex(),
  ]);
  const relatedTopics = categoryIndex.filter((item) => item.category !== hub.category);
  const relatedTechnologies = technologyIndex.filter((item) => item.term.category === hub.category);
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: `${hub.meta.title} | ${SITE_NAME}`,
      description: hub.meta.description,
      url: canonical,
      isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE_URL },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: SITE_NAME, item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "주제", item: `${SITE_URL}/topics` },
        { "@type": "ListItem", position: 3, name: hub.meta.label, item: canonical },
      ],
    },
  ];

  return (
    <main style={{ display: "flex", flexDirection: "column", gap: 28 }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <PageHeader navHref="/" navLabel="전체 글" />

      <nav aria-label="breadcrumb">
        <ol style={{ display: "flex", gap: 8, listStyle: "none", flexWrap: "wrap" }}>
          <li><Link href="/">{SITE_NAME}</Link></li>
          <li aria-hidden="true">/</li>
          <li><span>주제</span></li>
          <li aria-hidden="true">/</li>
          <li aria-current="page">{hub.meta.label}</li>
        </ol>
      </nav>

      <header style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
          <Text as="h1" textStyle="t8Bold" color="fg.neutral">{hub.meta.title}</Text>
          {hub.articles.length > 0 && (
            <ShareButton title={hub.meta.title} url={`/topics/${encodeURIComponent(hub.category)}`} size="small" variant="neutralWeak" shareSurface="topic_hub" shareCampaign="topic_hub_share_2026q4" />
          )}
        </div>
        <Text as="p" textStyle="t4Regular" color="var(--seed-color-fg-neutral-muted)">{hub.meta.description}</Text>
      </header>

      {hub.category === "frontend" && (
        <aside
          aria-label="프론트엔드 지원 준비 자료"
          style={{ display: "grid", gap: 8, padding: 18, border: "1px solid var(--nb-accent-border)", borderRadius: 12, background: "var(--nb-accent-soft)" }}
        >
          <Text as="p" textStyle="t3Regular" color="fg.neutral">
            토스 프론트엔드 지원을 준비한다면, 공개 기술 글 세 편과 생각해볼 질문을 모은 읽기 가이드를 살펴보세요.
          </Text>
          <Link href="/careers/toss-frontend" style={{ color: "var(--nb-accent-text)", fontWeight: 700, textDecoration: "underline" }}>
            토스 프론트엔드 지원 전 읽을 글 보기 →
          </Link>
        </aside>
      )}

      {(hub.category === "ai_ml" || hub.category === "backend") && (
        <aside
          aria-label="제품 사례 검색 안내"
          style={{ display: "grid", gap: 8, padding: 18, border: "1px solid var(--nb-accent-border)", borderRadius: 12, background: "var(--nb-accent-soft)" }}
        >
          <Text as="p" textStyle="t3Regular" color="fg.neutral">
            추천·검색·결제처럼 제품 문제와 맞닿은 기술 사례가 필요하다면, 기획자·개발자별 검색 경로를 확인해 보세요.
          </Text>
          <AudienceLandingActionLink
            href="/for-product-teams"
            action="topic_hub_landing"
            style={{ display: "inline-flex", alignItems: "center", minHeight: 40, color: "var(--nb-accent-text)", fontWeight: 700, textDecoration: "underline", textUnderlineOffset: 4 }}
          >
            제품 사례 검색 방법 보기 →
          </AudienceLandingActionLink>
        </aside>
      )}

      <RelatedProblemGuides category={hub.category} />

      <section aria-labelledby="latest-articles">
        <Text as="h2" id="latest-articles" textStyle="t6Bold" color="fg.neutral" style={{ marginBottom: 16 }}>
          최신 글
        </Text>
        <ArticleList articles={hub.articles} />
      </section>

      {relatedTechnologies.length > 0 && (
        <section aria-labelledby="related-technologies" style={{ display: "grid", gap: 12 }}>
          <Text as="h2" id="related-technologies" textStyle="t6Bold" color="fg.neutral">
            {hub.meta.label} 기술 용어별 글
          </Text>
          <Text as="p" textStyle="t3Regular" color="var(--seed-color-fg-neutral-muted)">
            글이 모인 기술 용어를 골라 관련 기업 기술 블로그 글을 더 찾아보세요.
          </Text>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {relatedTechnologies.map(({ term, articleCount }) => (
              <Link
                key={term.slug}
                href={`/technologies/${term.slug}`}
                style={{ border: "1px solid var(--seed-color-stroke-neutral-subtle)", borderRadius: 999, padding: "7px 12px" }}
              >
                {term.label} 기술 블로그 ({articleCount})
              </Link>
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="related-topics">
        <Text as="h2" id="related-topics" textStyle="t6Bold" color="fg.neutral" style={{ marginBottom: 12 }}>
          다른 주제 둘러보기
        </Text>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {relatedTopics.map(({ category, meta }) => (
            <Link
              key={category}
              href={`/topics/${category}`}
              style={{ border: "1px solid var(--seed-color-stroke-neutral-subtle)", borderRadius: 999, padding: "7px 12px" }}
            >
              {meta.label}
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
