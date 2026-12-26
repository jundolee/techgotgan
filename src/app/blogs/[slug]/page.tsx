import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Text } from "@seed-design/react";
import { ArticleLink } from "@/components/article-link";
import { PageHeader } from "@/components/page-header";
import { ShareButton } from "@/components/share-button";
import { PUBLIC_CATEGORY_META, SITE_URL, getPublicBlogHub, type PublicHubArticle } from "@/lib/data/public-hubs";
import { getDiscoverySnapshot } from "@/lib/data/discovery-snapshot";
import { formatSourceStats } from "@/lib/source-selection";
import { SITE_NAME } from "@/app/seo";
import styles from "./page.module.css";

// 공개 허브는 Supabase 읽기 모듈을 함께 번들링한다. Vercel Hobby의 Edge 함수 1MB 제한을
// 넘지 않도록 기본 Node.js 런타임에서 렌더링한다.
export const runtime = "nodejs";
// /sources 관리자 화면과 별도 공개 경로이며, 데이터는 캐시된 공개 읽기 모델을 재사용한다.
export const fetchCache = "default-cache";

type BlogPageProps = { params: Promise<{ slug: string }> };

function blogUrl(slug: string): string {
  return `${SITE_URL}/blogs/${encodeURIComponent(slug)}`;
}

function blogTitle(host: string, displayName: string): string {
  if (host === "yozm.wishket.com") return "요즘IT 최신 글 모아보기";
  if (host === "toss.tech") return "토스 테크(Toss Tech) 기술 블로그 최신 글";
  if (host === "techblog.lycorp.co.jp") return "LY Tech Blog 최신 글 모아보기";
  return `${displayName} 기술 블로그 최신 글`;
}

function blogHeading(host: string, displayName: string): string {
  if (host === "yozm.wishket.com") return "요즘IT 최신 글";
  return blogTitle(host, displayName);
}

function blogDescription(host: string, displayName: string): string {
  if (host === "yozm.wishket.com") {
    return "요즘IT에 올라온 최신 IT·개발 글을 모아봅니다. 제목과 요약을 살펴보고 관심 있는 글은 요즘IT 원문으로 이어 읽어보세요.";
  }
  if (host === "toss.tech") {
    return "Toss Tech(toss.tech)에서 발행한 기술 블로그 글을 최신순으로 모았습니다. 요약을 살펴보고 관심 있는 글은 원문으로 이어 읽어보세요.";
  }
  if (host === "techblog.lycorp.co.jp") {
    return "LY Tech Blog의 한국어 기술 글을 제목과 요약으로 모아봅니다. 관심 있는 글은 LY Corporation이 발행한 원문으로 이어 읽어보세요.";
  }
  return `${displayName}(${host}) 기술 블로그의 최신 개발 글을 ${SITE_NAME}에서 모아 봅니다.`;
}

function formatDate(iso: string | null): string | null {
  return iso ? new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long", day: "numeric" }).format(new Date(iso)) : null;
}

function ArticleList({ articles }: { articles: PublicHubArticle[] }) {
  if (articles.length === 0) {
    return <Text as="p" textStyle="t4Regular" color="var(--seed-color-fg-neutral-muted)">아직 수집된 글이 없습니다.</Text>;
  }

  return (
    <ul className={styles.articleList}>
      {articles.map((article) => (
        <li key={article.id} className={styles.articleItem}>
          <ArticleLink articleId={article.id} articleTitle={article.title} href={`/articles/${encodeURIComponent(article.id)}`} sourceUrl={article.url} className={styles.articleLink}>
            <Text as="h3" textStyle="t5Bold" color="fg.neutral" className={styles.articleTitle}>{article.title}</Text>
            {article.excerpt && (
              <Text as="p" textStyle="t4Regular" color="var(--seed-color-fg-neutral-muted)" className={styles.articleExcerpt}>
                {article.excerpt}
              </Text>
            )}
          </ArticleLink>
          {formatDate(article.publishedAt) && (
            <Text as="p" textStyle="t2Regular" color="var(--seed-color-fg-neutral-muted)" className={styles.articleDate}>
              {formatDate(article.publishedAt)}
            </Text>
          )}
        </li>
      ))}
    </ul>
  );
}

export async function generateMetadata({ params }: BlogPageProps): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const hub = await getPublicBlogHub(slug);
  if (!hub || hub.articles.length === 0) return { robots: { index: false, follow: false } };

  const title = blogTitle(hub.host, hub.displayName);
  const socialTitle = `${title} | ${SITE_NAME}`;
  const description = blogDescription(hub.host, hub.displayName);
  const canonical = blogUrl(hub.slug);
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title: socialTitle, description, url: canonical, type: "website", locale: "ko_KR" },
    twitter: { card: "summary", title: socialTitle, description },
  };
}

export default async function BlogPage({ params }: BlogPageProps) {
  await connection();
  const { slug } = await params;
  const [hub, snapshot] = await Promise.all([getPublicBlogHub(slug), getDiscoverySnapshot()]);
  if (!hub) notFound();
  const stats = snapshot?.sources[hub.source.id];

  const canonical = blogUrl(hub.slug);
  const description = blogDescription(hub.host, hub.displayName);
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: `${blogHeading(hub.host, hub.displayName)} | ${SITE_NAME}`,
      description,
      url: canonical,
      isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE_URL },
      mainEntity: { "@type": "Organization", name: hub.displayName, url: hub.source.site_url },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: SITE_NAME, item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "블로그", item: `${SITE_URL}/blogs` },
        { "@type": "ListItem", position: 3, name: hub.displayName, item: canonical },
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
          <li><Link href="/blogs">블로그</Link></li>
          <li aria-hidden="true">/</li>
          <li aria-current="page">{hub.displayName}</li>
        </ol>
      </nav>

      <header style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <Text as="h1" textStyle="t8Bold" color="fg.neutral">
          {blogHeading(hub.host, hub.displayName)}
        </Text>
        <Text as="p" textStyle="t4Regular" color="var(--seed-color-fg-neutral-muted)">
          {hub.host === "yozm.wishket.com"
            ? "요즘IT에서 발행한 IT·개발 글을 최신순으로 모아 보여드립니다."
            : `${hub.host}에서 발행한 기술 글을 ${SITE_NAME}이 수집해 최신순으로 보여드립니다.`}
        </Text>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          {stats && <Text as="span" textStyle="t3Regular" color="var(--seed-color-fg-neutral-muted)">{formatSourceStats(stats)}</Text>}
          <Link prefetch={false} href={`/?source=${encodeURIComponent(hub.source.id)}&filter=all`} style={{ textDecoration: "underline" }}>
            이 블로그 글 전체 보기 →
          </Link>
          <a href={hub.source.site_url} target="_blank" rel="noopener noreferrer">
            <Text as="span" textStyle="t3Medium" color="var(--seed-color-fg-brand)">원문 블로그 방문하기 →</Text>
          </a>
          {hub.articles.length > 0 && (
            <ShareButton
              title={blogTitle(hub.host, hub.displayName)}
              url={`/blogs/${encodeURIComponent(hub.slug)}`}
              size="small"
              variant="neutralWeak"
              shareSurface="blog_hub"
              shareCampaign="blog_hub_share_2026q4"
            />
          )}
        </div>
      </header>

      {hub.host === "toss.tech" && (
        <aside aria-label="취업 준비 가이드" style={{ border: "1px solid var(--seed-color-stroke-neutral-subtle)", borderRadius: 12, padding: 16 }}>
          <Text as="p" textStyle="t4Regular" color="fg.neutral">
            토스 프론트엔드 지원을 준비하고 있나요? 공개 기술 글과 함께 읽어볼 질문을 모았습니다.
          </Text>
          <Link href="/careers/toss-frontend" style={{ display: "inline-block", marginTop: 8, textDecoration: "underline" }}>
            지원 전 읽기 가이드 보기 →
          </Link>
        </aside>
      )}

      <section aria-labelledby="latest-articles">
        <Text as="h2" id="latest-articles" textStyle="t6Bold" color="fg.neutral" style={{ marginBottom: 16 }}>
          최신 글
        </Text>
        <ArticleList articles={hub.articles} />
      </section>

      {hub.categories.length > 0 && (
        <section aria-labelledby="related-topics">
          <Text as="h2" id="related-topics" textStyle="t6Bold" color="fg.neutral" style={{ marginBottom: 12 }}>
            이 블로그의 주제
          </Text>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {hub.categories.map((category) => (
              <Link
                key={category}
                href={`/topics/${category}`}
                style={{ border: "1px solid var(--seed-color-stroke-neutral-subtle)", borderRadius: 999, padding: "7px 12px" }}
              >
                {PUBLIC_CATEGORY_META[category].label}
              </Link>
            ))}
          </div>
        </section>
      )}

      {hub.relatedTechnologies.length > 0 && (
        <section aria-labelledby="related-technologies">
          <Text as="h2" id="related-technologies" textStyle="t6Bold" color="fg.neutral" style={{ marginBottom: 12 }}>
            이 블로그에서 자주 다룬 기술
          </Text>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {hub.relatedTechnologies.map(({ term, articleCount }) => (
              <Link
                key={term.slug}
                href={`/technologies/${term.slug}`}
                style={{ border: "1px solid var(--seed-color-stroke-neutral-subtle)", borderRadius: 999, padding: "7px 12px" }}
              >
                {term.label} ({articleCount})
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
