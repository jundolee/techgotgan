"use client";

import { type CSSProperties, type MouseEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { markArticleReadAction, markArticleReadFallbackAction } from "@/app/articles/actions";
import { SourceArticleLink } from "@/components/source-article-link";

interface ArticleLinkProps {
  articleId: string;
  articleTitle: string;
  href: string;
  sourceUrl: string;
  children: ReactNode;
  style?: CSSProperties;
  className?: string;
  // 서버 액션 응답(revalidatePath)을 기다리지 않고 클릭 즉시 목록에 읽음으로 반영하기 위한 낙관적 업데이트 콜백.
  onRead?: (articleId: string) => void;
  onReadChange?: (articleId: string, isRead: boolean) => void;
}

declare global {
  interface Window {
    __techgotganPendingArticlePath?: string;
    __techgotganPendingArticleSourceUrl?: string;
  }
}

/**
 * 클릭 시 앱 안의 상세 경로로 이동해 인터셉트 모달을 열고 읽음 처리를 트리거한다.
 * 새 탭이나 직접 URL 진입에서는 같은 경로의 독립 상세 페이지를 보여준다.
 */
export function ArticleLink({ articleId, articleTitle, href, sourceUrl, children, style, className, onRead, onReadChange }: ArticleLinkProps) {
  const pathname = usePathname();
  const router = useRouter();
  const linkRef = useRef<HTMLAnchorElement>(null);
  const [pendingNavigation, setPendingNavigation] = useState<{ sourcePath: string; targetPath: string; sourceUrl: string } | null>(null);

  useEffect(() => {
    if (!pendingNavigation) return;
    const timeoutMs = pathname === pendingNavigation.sourcePath ? 30_000 : 0;
    const timeoutId = window.setTimeout(() => setPendingNavigation(null), timeoutMs);
    return () => window.clearTimeout(timeoutId);
  }, [pathname, pendingNavigation]);

  const articlePath = `/articles/${encodeURIComponent(articleId)}`;
  const rememberSourceUrl = useCallback(() => {
    try { window.sessionStorage.setItem(`techgotgan-article-source:${articleId}`, sourceUrl); } catch {}
  }, [articleId, sourceUrl]);

  const trackClick = useCallback(() => {
    // GTM 맞춤 이벤트 트리거(article_click)로 GA4에서 아티클명 기준 집계가 가능하도록 push
    (window as { dataLayer?: unknown[] }).dataLayer?.push({
      event: "article_click",
      article_id: articleId,
      article_title: articleTitle,
    });
    // Keep the read/click write independent from the navigation transition so its network
    // response cannot delay opening the intercepted preview.
    void markArticleReadAction(articleId)
      .then(async (result) => {
        if (result === "saved") return;
        if (result === "unauthenticated") {
          onReadChange?.(articleId, false);
          return;
        }

        const fallbackResult = await markArticleReadFallbackAction(articleId);
        if (fallbackResult !== "saved") {
          onReadChange?.(articleId, false);
          console.error("글 읽음 상태 저장에 실패해 목록 표시를 되돌렸습니다.");
        }
      })
      .catch(async (error) => {
        console.error("글 읽음 상태 저장 요청이 실패했습니다. fallback 저장을 시도합니다.", error);
        try {
          const fallbackResult = await markArticleReadFallbackAction(articleId);
          if (fallbackResult !== "saved") onReadChange?.(articleId, false);
        } catch (fallbackError) {
          onReadChange?.(articleId, false);
          console.error("글 읽음 상태 fallback 저장도 실패했습니다.", fallbackError);
        }
      });
  }, [articleId, articleTitle, onReadChange]);

  useEffect(() => {
    linkRef.current?.setAttribute("data-article-hydrated", "true");
    if (window.__techgotganPendingArticlePath !== articlePath) return;

    // The root-layout bridge catches clicks that arrive before this client component hydrates.
    // Replay them through the App Router as soon as the matching link becomes interactive.
    const pendingSourceUrl = window.__techgotganPendingArticleSourceUrl || sourceUrl;
    window.__techgotganPendingArticlePath = undefined;
    window.__techgotganPendingArticleSourceUrl = undefined;
    try { window.sessionStorage.setItem(`techgotgan-article-source:${articleId}`, pendingSourceUrl); } catch {}
    window.setTimeout(() => {
      trackClick();
      setPendingNavigation({ sourcePath: pathname, targetPath: articlePath, sourceUrl: pendingSourceUrl });
      router.push(articlePath, { scroll: false });
      onRead?.(articleId);
    }, 0);
  }, [articleId, articlePath, onRead, pathname, router, sourceUrl, trackClick]);

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented) return;
    trackClick();

    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      onRead?.(articleId);
      return;
    }

    if (href !== articlePath || !articleId) return;

    // The pre-hydration bridge may have captured this same click before React attached its handler.
    if (window.__techgotganPendingArticlePath === articlePath) {
      window.__techgotganPendingArticlePath = undefined;
    }
    rememberSourceUrl();

    // Route through the App Router explicitly so the article intercepting route is used on
    // every hydrated, same-window click instead of allowing a browser document navigation.
    event.preventDefault();
    setPendingNavigation({ sourcePath: pathname, targetPath: articlePath, sourceUrl });
    router.push(articlePath, { scroll: false });
    // Keep this Link mounted long enough to paint the optimistic modal shell before the unread
    // filter removes its row from the list.
    window.setTimeout(() => onRead?.(articleId), 0);
  };

  return (
    <>
      <Link
        href={href}
        ref={linkRef}
        // The full article page is cached after first access; avoid rendering every visible article
        // before the user opens it. The intercepting preview already paints its own pending shell.
        prefetch={false}
        data-article-link="true"
        data-article-source-url={sourceUrl}
        style={style}
        className={className}
        onClick={handleClick}
        // 휠 버튼(가운데)이나 우클릭으로 여는 경우 "click"이 아니라 "auxclick"이 발생해 onClick만으로는
        // 읽음 처리가 누락됨. 우클릭 메뉴에서 실제로 "새 탭에서 링크 열기"를 선택했는지는 JS로 알 수 없어
        // (메뉴 선택은 브라우저 네이티브 UI라 관측 불가) 우클릭 자체를 "열었다"로 간주하는 근사치 처리다 —
        // 메뉴를 취소하거나 "링크 복사" 등 다른 항목을 골라도 읽음 처리된다.
        onAuxClick={(e: MouseEvent<HTMLAnchorElement>) => {
          if (e.button === 1 || e.button === 2) {
            trackClick();
            onRead?.(articleId);
          }
        }}
      >
        {children}
      </Link>
      {pendingNavigation?.sourcePath === pathname &&
        pathname !== pendingNavigation.targetPath &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            <div className="article-preview-backdrop article-preview-backdrop-instant" aria-hidden="true">
              <section className="article-preview-dialog article-preview-dialog-instant">
                <div className="article-preview-drag-handle">
                  <span className="article-preview-drag-bar" />
                </div>
                <header className="article-preview-header">
                  <span className="article-preview-opening-title">게시글을 여는 중</span>
                </header>
                <div className="article-preview-body article-preview-opening-body">
                  <div className="article-preview-opening-line article-preview-opening-line-short" />
                  <div className="article-preview-opening-line article-preview-opening-line-title" />
                  <div className="article-preview-inline-cta">
                    <SourceArticleLink href={pendingNavigation.sourceUrl} surface="article_transition" className="article-preview-cta-btn">
                      <span>원문 읽기</span><span aria-hidden="true">↗</span>
                    </SourceArticleLink>
                  </div>
                  <div className="article-preview-opening-card">
                    <div className="article-preview-opening-line article-preview-opening-line-medium" />
                    <div className="article-preview-opening-line" />
                    <div className="article-preview-opening-line article-preview-opening-line-short" />
                  </div>
                </div>
                <div className="article-preview-bottom-bar">
                  <span className="article-preview-back-btn article-preview-back-btn-placeholder">
                    <span aria-hidden="true">←</span>
                    <span>목록</span>
                  </span>
                  <SourceArticleLink
                    href={pendingNavigation.sourceUrl}
                    surface="article_transition"
                    className="article-preview-cta-btn article-preview-bottom-cta"
                  >
                    <span className="article-preview-bottom-cta-label">원문 읽기</span>
                    <span aria-hidden="true">↗</span>
                  </SourceArticleLink>
                </div>
              </section>
            </div>
            <span className="article-preview-opening-status" role="status" aria-live="polite">게시글을 불러오고 있습니다.</span>
          </>,
          document.body
        )}
    </>
  );
}
