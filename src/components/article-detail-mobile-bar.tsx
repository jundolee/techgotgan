"use client";

import type { MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SourceArticleLink } from "@/components/source-article-link";

/**
 * 독립 아티클 상세 페이지(/articles/[id]) 모바일 전용 하단 엄지 존 액션 바.
 * 데스크탑(>768px)에서는 CSS로 숨기며, 모바일에서는 한 손으로 목록 복귀와 원문 이동을 즉시 수행한다.
 */
export function ArticleDetailMobileBar({
  sourceUrl,
  sourceTitle,
}: {
  sourceUrl: string;
  sourceTitle?: string | null;
}) {
  const router = useRouter();

  function handleReturnToList(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }

    // 같은 사이트의 피드/목록 화면에서 넘어온 경우 브라우저 뒤로가기로 필터·스크롤 위치를 복원한다.
    // 외부 유입(검색·공유 링크)이나 다른 상세 페이지에서 넘어온 경우에는 메인 피드(/)로 안전하게 이동한다.
    try {
      if (window.history.length > 1 && document.referrer) {
        const referrerUrl = new URL(document.referrer);
        const isSameOrigin = referrerUrl.origin === window.location.origin;
        const isArticleDetail = /^\/articles\/[^/]+/i.test(referrerUrl.pathname);
        if (isSameOrigin && !isArticleDetail) {
          event.preventDefault();
          router.back();
        }
      }
    } catch {
      // referrer 파싱 실패 시 기본 Link(href="/") 이동 유지
    }
  }

  return (
    <nav aria-label="아티클 빠른 이동" className="article-detail-mobile-bar">
      <Link
        href="/"
        onClick={handleReturnToList}
        className="article-detail-mobile-back-btn"
      >
        <span aria-hidden="true">←</span>
        <span>목록으로</span>
      </Link>
      <SourceArticleLink
        href={sourceUrl}
        surface="article_detail"
        className="article-preview-cta-btn article-detail-mobile-cta"
        ariaLabel={sourceTitle ? `${sourceTitle}에서 전체 원문 읽기` : "전체 원문 읽기"}
      >
        <span className="article-preview-bottom-cta-label">원문 읽기</span>
        <span aria-hidden="true">↗</span>
      </SourceArticleLink>
    </nav>
  );
}
