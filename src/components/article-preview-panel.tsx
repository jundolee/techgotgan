"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Text } from "@seed-design/react";
import { RelatedArticleList } from "@/components/related-article-list";
import { ArticleSummaryCopy } from "@/components/article-summary-copy";
import { ShareButton } from "@/components/share-button";
import { SourceArticleLink } from "@/components/source-article-link";
import {
  getArticlePreviewAction,
  getArticleSummaryAction,
  getRelatedArticlesAction,
  markArticleReadAction,
  markArticleReadFallbackAction,
} from "@/app/articles/actions";
import { CATEGORY_MAP, type CategoryId } from "@/lib/categories";
import { cleanKeyPoint } from "@/lib/summary-utils";
import type { ArticlePreview, RelatedArticle } from "@/lib/data/related-articles";

const ENGINEERING_BOX_METAS = [
  {
    icon: "🚨",
    label: "문제 & 배경",
    bg: "#fff8f8",
    border: "#fed7d7",
    tagColor: "#c53030",
  },
  {
    icon: "🛠️",
    label: "기술 & 해결책",
    bg: "#f0f9ff",
    border: "#bae6fd",
    tagColor: "#0284c7",
  },
  {
    icon: "💡",
    label: "교훈 & 주의점",
    bg: "#fefce8",
    border: "#fef08a",
    tagColor: "#b45309",
  },
];

const CLOSE_ANIMATION_DURATION_MS = 160;
const SUMMARY_STATUS_POLL_INTERVAL_MS = 10_000;
const MOBILE_SHEET_BREAKPOINT_PX = 768;

function isMobileSheetViewport(): boolean {
  return typeof window !== "undefined" && window.innerWidth <= MOBILE_SHEET_BREAKPOINT_PX;
}

function shouldDismissFromDrag(deltaY: number, startTime: number): boolean {
  const elapsedMs = Math.max(1, Date.now() - startTime);
  const velocityPxPerMs = deltaY / elapsedMs;
  return deltaY > 84 || (deltaY > 36 && velocityPxPerMs > 0.45);
}

function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

function summaryNotice(status: ArticlePreview["summaryStatus"]): string {
  if (status === "pending") return "요약 작업을 기다리고 있습니다.";
  if (status === "processing") return "AI 요약을 만들고 있습니다.";
  if (status === "failed") return "AI 요약 생성에 실패했습니다. 잠시 후 다시 시도합니다.";
  if (status === "unavailable") return "요약할 내용을 확보할 수 없어 제공하지 않습니다. 원문에서 확인해 주세요.";
  return "등록된 AI 요약이 없습니다. 원문에서 확인해 주세요.";
}

export function ArticlePreviewPanel({
  article: initialArticle,
  related: initialRelated,
  canViewSummary,
}: {
  article: ArticlePreview;
  related: RelatedArticle[];
  canViewSummary: boolean;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const backdropRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const backdropMouseDownTargetRef = useRef<EventTarget | null>(null);

  const [overrideArticle, setOverrideArticle] = useState<ArticlePreview | null>(null);
  const [overrideRelated, setOverrideRelated] = useState<RelatedArticle[] | null>(null);
  const [prevInitialId, setPrevInitialId] = useState(initialArticle.id);
  const persistedReadForRef = useRef<string | null>(null);
  const relatedLoadStartedForRef = useRef<string | null>(null);

  if (initialArticle.id !== prevInitialId) {
    setPrevInitialId(initialArticle.id);
    setOverrideArticle(null);
    setOverrideRelated(null);
  }

  const currentArticle = overrideArticle ?? initialArticle;
  const currentRelated = overrideRelated ?? initialRelated;
  const [isLoadingRelated, setIsLoadingRelated] = useState(false);
  const [isLoadingSummary, setIsLoadingSummary] = useState(false);
  const previewRequestIdRef = useRef(0);

  const loadArticle = useCallback(async (articleId: string) => {
    const requestId = ++previewRequestIdRef.current;
    setIsLoadingRelated(true);
    setIsLoadingSummary(canViewSummary);
    setOverrideRelated([]);

    try {
      const article = await getArticlePreviewAction(articleId);
      if (!article || requestId !== previewRequestIdRef.current) return;
      setOverrideArticle(article);
      setIsLoadingRelated(false);

      if (canViewSummary) {
        void getArticleSummaryAction(articleId).then((summary) => {
          if (requestId !== previewRequestIdRef.current || !summary) return;
          setOverrideArticle((current) => current?.id === articleId ? { ...current, ...summary } : current);
        }).catch((error) => console.error("Failed to load article summary:", error))
          .finally(() => {
            if (requestId === previewRequestIdRef.current) setIsLoadingSummary(false);
          });
      }

      void getRelatedArticlesAction(articleId).then((related) => {
        if (requestId === previewRequestIdRef.current) setOverrideRelated(related);
      }).catch((error) => console.error("Failed to load related article previews:", error))
        .finally(() => {
          if (requestId === previewRequestIdRef.current) setIsLoadingRelated(false);
        });
    } catch (error) {
      if (requestId === previewRequestIdRef.current) {
        setIsLoadingRelated(false);
        setIsLoadingSummary(false);
      }
      console.error("Failed to load article preview:", error);
    }
  }, [canViewSummary]);

  useEffect(() => {
    if (!canViewSummary || !["pending", "processing"].includes(currentArticle.summaryStatus ?? "")) return;

    const articleId = currentArticle.id;
    let cancelled = false;
    let timeout: ReturnType<typeof setTimeout>;

    const pollSummary = async () => {
      try {
        const summary = await getArticleSummaryAction(articleId);
        if (cancelled) return;
        if (summary) {
          setOverrideArticle((current) => {
            const article = current?.id === articleId
              ? current
              : initialArticle.id === articleId ? initialArticle : null;
            return article ? { ...article, ...summary } : current;
          });
          if (["ready", "failed", "unavailable"].includes(summary.summaryStatus ?? "")) return;
        }
      } catch (error) {
        console.error("Failed to refresh article summary status:", error);
      }

      if (!cancelled) timeout = setTimeout(pollSummary, SUMMARY_STATUS_POLL_INTERVAL_MS);
    };

    timeout = setTimeout(pollSummary, SUMMARY_STATUS_POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [canViewSummary, currentArticle.id, currentArticle.summaryStatus, initialArticle]);

  useEffect(() => {
    if (persistedReadForRef.current === currentArticle.id) return;
    persistedReadForRef.current = currentArticle.id;

    // A navigation can interrupt the original article-link action. Persist again only after
    // the preview has mounted, so this write cannot be cancelled by opening the modal.
    void markArticleReadFallbackAction(currentArticle.id).then((result) => {
      if (result === "failed") {
        console.error("기사 미리보기를 연 뒤 읽음 상태를 저장하지 못했습니다.");
      }
    }).catch((error) => {
      console.error("기사 미리보기 읽음 상태 저장 요청에 실패했습니다.", error);
    });
  }, [currentArticle.id]);

  useEffect(() => {
    if (initialRelated.length > 0 || currentRelated.length > 0 || relatedLoadStartedForRef.current === currentArticle.id) return;
    relatedLoadStartedForRef.current = currentArticle.id;
    let cancelled = false;
    getRelatedArticlesAction(currentArticle.id)
      .then((related) => {
        if (!cancelled) setOverrideRelated(related);
      })
      .catch((error) => console.error("Failed to load related article previews:", error));
    return () => { cancelled = true; };
  }, [currentArticle.id, currentRelated.length, initialRelated.length]);

  const isClosingRef = useRef(false);

  const dragStartYRef = useRef<number | null>(null);
  const dragStartTimeRef = useRef<number>(0);
  const currentDragYRef = useRef<number>(0);
  const isDraggingRef = useRef<boolean>(false);

  const resetSheetPosition = useCallback(() => {
    if (dialogRef.current) {
      dialogRef.current.style.transition = "transform 0.24s cubic-bezier(0.16, 1, 0.3, 1)";
      dialogRef.current.style.transform = "translateY(0)";
    }
    if (backdropRef.current) {
      backdropRef.current.style.transition = "opacity 0.24s ease";
      backdropRef.current.style.opacity = "1";
    }
  }, []);

  const beginCloseAnimation = useCallback(() => {
    if (isClosingRef.current) return false;
    isClosingRef.current = true;
    const isMobile = isMobileSheetViewport();
    if (dialogRef.current) {
      dialogRef.current.style.animation = "none";
      dialogRef.current.style.transition = `transform ${CLOSE_ANIMATION_DURATION_MS}ms cubic-bezier(0.16, 1, 0.3, 1), opacity 200ms ease`;
      dialogRef.current.style.transform = isMobile ? "translateY(100%)" : "scale(0.96) translateY(12px)";
      if (!isMobile) {
        dialogRef.current.style.opacity = "0";
      }
    }
    if (backdropRef.current) {
      backdropRef.current.style.transition = `opacity ${CLOSE_ANIMATION_DURATION_MS}ms ease`;
      backdropRef.current.style.opacity = "0";
    }
    return true;
  }, []);

  const handleClose = useCallback(() => {
    if (!beginCloseAnimation()) return;
    window.setTimeout(() => {
      // A browser Back action may have already left the article route while the
      // close animation was running. Do not consume another history entry.
      if (/^\/articles\/[0-9a-f-]+$/i.test(window.location.pathname)) {
        router.back();
      }
    }, CLOSE_ANIMATION_DURATION_MS);
  }, [beginCloseAnimation, router]);

  const handleSelectRelated = useCallback(
    async (articleId: string) => {
      if (articleId === currentArticle.id || isLoadingRelated) return;
      window.history.pushState({ articleId }, "", `/articles/${encodeURIComponent(articleId)}`);
      bodyRef.current?.scrollTo({ top: 0, behavior: "instant" });
      startTransition(async () => {
        try {
          let result = await markArticleReadAction(articleId);
          if (result === "failed") result = await markArticleReadFallbackAction(articleId);
          if (result !== "saved" && result !== "unauthenticated") {
            console.error("관련 글 읽음 상태 저장에 실패했습니다.", result);
          }
        } catch (error) {
          try {
            const result = await markArticleReadFallbackAction(articleId);
            if (result !== "saved" && result !== "unauthenticated") {
              console.error("관련 글 읽음 상태 fallback 저장에 실패했습니다.", result);
            }
          } catch (fallbackError) {
            console.error("관련 글 읽음 상태 저장 실패:", error, fallbackError);
          }
        }
      });

      await loadArticle(articleId);
    },
    [currentArticle.id, isLoadingRelated, loadArticle, startTransition]
  );

  useEffect(() => {
    async function onPopState() {
      const pathname = window.location.pathname;
      const match = pathname.match(/^\/articles\/([0-9a-f-]+)$/i);
      if (!match) {
        beginCloseAnimation();
        return;
      }
      const targetId = match[1];
      if (targetId && targetId !== currentArticle.id) {
        bodyRef.current?.scrollTo({ top: 0, behavior: "instant" });
        await loadArticle(targetId);
      }
    }

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [beginCloseAnimation, currentArticle.id, loadArticle]);

  // 관련 기사 클릭 등으로 article.id가 변경될 때 내부 스크롤을 맨 위로 초기화
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [currentArticle.id]);

  function handleTouchStart(e: React.TouchEvent) {
    if (!isMobileSheetViewport() || isClosingRef.current || e.touches.length !== 1) return;
    dragStartYRef.current = e.touches[0].clientY;
    dragStartTimeRef.current = Date.now();
    currentDragYRef.current = 0;
    isDraggingRef.current = true;
    if (dialogRef.current) {
      dialogRef.current.style.animation = "none";
      dialogRef.current.style.transition = "none";
    }
    if (backdropRef.current) {
      // A previous drag may have left an easing transition behind. Follow the
      // sheet directly while dragging so the dim does not lag behind it.
      backdropRef.current.style.transition = "none";
    }
  }

  function handleTouchMove(e: React.TouchEvent) {
    if (!isDraggingRef.current || dragStartYRef.current === null || e.touches.length !== 1) return;
    const currentY = e.touches[0].clientY;
    const deltaY = currentY - dragStartYRef.current;
    if (deltaY > 0) {
      currentDragYRef.current = deltaY;
      if (dialogRef.current) {
        dialogRef.current.style.transform = `translateY(${deltaY}px)`;
      }
      if (backdropRef.current) {
        const opacity = Math.max(0.2, 1 - deltaY / 380);
        backdropRef.current.style.opacity = String(opacity);
      }
    } else {
      currentDragYRef.current = 0;
      if (dialogRef.current) {
        dialogRef.current.style.transform = "translateY(0)";
      }
      if (backdropRef.current) {
        backdropRef.current.style.opacity = "1";
      }
    }
  }

  function handleTouchEnd() {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    const deltaY = currentDragYRef.current;
    if (shouldDismissFromDrag(deltaY, dragStartTimeRef.current)) {
      handleClose();
    } else if (deltaY > 0) {
      resetSheetPosition();
    }
    dragStartYRef.current = null;
    currentDragYRef.current = 0;
  }

  function handleTouchCancel() {
    if (isClosingRef.current) return;
    const hadDrag = isDraggingRef.current && currentDragYRef.current > 0;
    isDraggingRef.current = false;
    dragStartYRef.current = null;
    currentDragYRef.current = 0;
    if (hadDrag) {
      resetSheetPosition();
    }
  }

  const bodyTouchStartYRef = useRef<number | null>(null);
  const bodyTouchStartXRef = useRef<number | null>(null);
  const bodyDragStartTimeRef = useRef<number>(0);
  const isPullingDownFromTopRef = useRef<boolean>(false);
  const bodyGestureLockedScrollRef = useRef<boolean>(false);

  function handleBodyTouchStart(e: React.TouchEvent) {
    if (!isMobileSheetViewport() || isClosingRef.current || e.touches.length !== 1) {
      bodyTouchStartYRef.current = null;
      bodyTouchStartXRef.current = null;
      isPullingDownFromTopRef.current = false;
      bodyGestureLockedScrollRef.current = true;
      return;
    }

    if (bodyRef.current && bodyRef.current.scrollTop <= 0) {
      bodyTouchStartYRef.current = e.touches[0].clientY;
      bodyTouchStartXRef.current = e.touches[0].clientX;
      isPullingDownFromTopRef.current = false;
      bodyGestureLockedScrollRef.current = false;
    } else {
      bodyTouchStartYRef.current = null;
      bodyTouchStartXRef.current = null;
      isPullingDownFromTopRef.current = false;
      bodyGestureLockedScrollRef.current = true;
    }
  }

  function handleBodyTouchMove(e: React.TouchEvent) {
    if (
      bodyTouchStartYRef.current === null ||
      bodyTouchStartXRef.current === null ||
      !bodyRef.current ||
      bodyGestureLockedScrollRef.current ||
      e.touches.length !== 1
    ) {
      return;
    }

    const currentY = e.touches[0].clientY;
    const currentX = e.touches[0].clientX;
    const deltaY = currentY - bodyTouchStartYRef.current;
    const deltaX = currentX - bodyTouchStartXRef.current;

    if (!isPullingDownFromTopRef.current) {
      // 본문 위로 스크롤하거나 가로 제스처로 시작된 터치는 닫기 제스처로 전환하지 않는다.
      if (
        deltaY < -4 ||
        bodyRef.current.scrollTop > 0 ||
        (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 8)
      ) {
        bodyGestureLockedScrollRef.current = true;
        return;
      }

      // 본문 스크롤이 최상단인 상태에서 수직 아래로 당길 때만 바텀시트 닫기 제스처로 전환
      if (bodyRef.current.scrollTop <= 0 && deltaY > 12 && Math.abs(deltaY) > Math.abs(deltaX)) {
        isPullingDownFromTopRef.current = true;
        bodyDragStartTimeRef.current = Date.now();
        if (dialogRef.current) {
          dialogRef.current.style.animation = "none";
          dialogRef.current.style.transition = "none";
        }
        if (backdropRef.current) {
          backdropRef.current.style.transition = "none";
        }
      }
    }

    if (isPullingDownFromTopRef.current) {
      const dragY = Math.max(0, deltaY - 12);
      currentDragYRef.current = dragY;
      if (dialogRef.current) {
        dialogRef.current.style.transform = `translateY(${dragY}px)`;
      }
      if (backdropRef.current) {
        const opacity = dragY > 0 ? Math.max(0.2, 1 - dragY / 380) : 1;
        backdropRef.current.style.opacity = String(opacity);
      }
    }
  }

  function handleBodyTouchEnd() {
    if (isPullingDownFromTopRef.current) {
      isPullingDownFromTopRef.current = false;
      const deltaY = currentDragYRef.current;
      if (shouldDismissFromDrag(deltaY, bodyDragStartTimeRef.current)) {
        handleClose();
      } else {
        resetSheetPosition();
      }
    }
    bodyTouchStartYRef.current = null;
    bodyTouchStartXRef.current = null;
    bodyGestureLockedScrollRef.current = false;
    currentDragYRef.current = 0;
  }

  function handleBodyTouchCancel() {
    if (isClosingRef.current) return;
    const wasPulling = isPullingDownFromTopRef.current;
    bodyTouchStartYRef.current = null;
    bodyTouchStartXRef.current = null;
    isPullingDownFromTopRef.current = false;
    bodyGestureLockedScrollRef.current = false;
    currentDragYRef.current = 0;
    if (wasPulling) {
      resetSheetPosition();
    }
  }

  useEffect(() => {
    // 1. 브라우저 스크롤 락 시 스크롤바 폭만큼 paddingRight를 보정하여 페이지가 좌우로 덜컹거리는 현상 방지
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    dialogRef.current?.querySelector<HTMLElement>("button[aria-label='닫기']")?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        handleClose();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          "a[href], button:not([disabled]), [tabindex]:not([tabindex='-1'])"
        ) ?? []
      ).filter((el) => el.getClientRects().length > 0);
      if (!focusable.length) {
        event.preventDefault();
        dialogRef.current?.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [handleClose]);

  const date = formatDate(currentArticle.publishedAt);
  const categoryMeta = currentArticle.category && currentArticle.category !== "general" ? CATEGORY_MAP.get(currentArticle.category as CategoryId) : null;

  return (
    <div
      ref={backdropRef}
      role="presentation"
      className="article-preview-backdrop"
      onMouseDown={(event) => {
        backdropMouseDownTargetRef.current = event.target;
      }}
      onTouchStart={(event) => {
        backdropMouseDownTargetRef.current = event.target;
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && backdropMouseDownTargetRef.current === event.currentTarget) {
          handleClose();
        }
      }}
    >
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="article-preview-title"
        tabIndex={-1}
        className="article-preview-dialog"
      >
        {/* 모바일 바텀시트 상단 드래그 핸들 */}
        <div
          className="article-preview-drag-handle"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchCancel}
        >
          <span className="article-preview-drag-bar" />
        </div>

        {/* 상단 고정 액션 바: 긴 본문을 스크롤해도 닫기/공유 버튼이 항상 보임 */}
        <header
          className="article-preview-header"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchCancel}
        >
          <button
            type="button"
            className="article-preview-header-back"
            onClick={handleClose}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
          >
            ← 목록으로
          </button>
          <div
            className="article-preview-header-actions"
            onTouchStart={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
          >
            <ShareButton
              title={currentArticle.title}
              url={`/articles/${encodeURIComponent(currentArticle.id)}`}
              size="small"
              variant="neutralWeak"
            />
            <button
              type="button"
              aria-label="닫기"
              className="article-preview-close-btn"
              onClick={handleClose}
            >
              ×
            </button>
          </div>
        </header>

        {/* 본문 컨텐츠 (단일 독립 스크롤 영역) */}
        <div
          ref={bodyRef}
          className="article-preview-body"
          onTouchStart={handleBodyTouchStart}
          onTouchMove={handleBodyTouchMove}
          onTouchEnd={handleBodyTouchEnd}
          onTouchCancel={handleBodyTouchCancel}
        >
          <>
              {/* 1. 메타 정보 (출처, 날짜, 카테고리) & 제목 */}
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
                  <Badge size="medium" variant="weak" tone="neutral">
                    {currentArticle.sourceTitle ?? "출처 미상"}
                  </Badge>
                  {categoryMeta && (
                    <Badge size="medium" variant="outline" tone={categoryMeta.badgeTone}>
                      {categoryMeta.label}
                    </Badge>
                  )}
                  {date && (
                    <Text as="span" textStyle="t2Regular" color="var(--seed-color-fg-neutral-muted)">
                      {date}
                    </Text>
                  )}
                </div>

                <Text
                  as="h1"
                  id="article-preview-title"
                  textStyle="t8Bold"
                  color="fg.neutral"
                  style={{ lineHeight: 1.35, wordBreak: "keep-all", overflowWrap: "break-word" }}
                >
                  {currentArticle.title}
                </Text>
              </div>

              {/* 원문 이동은 요약 로딩과 분리해 제목 바로 아래에서 먼저 제공한다. */}
              <div className="article-preview-inline-cta">
                <SourceArticleLink
                  href={currentArticle.url}
                  surface="article_preview"
                  className="article-preview-cta-btn"
                  onClick={handleClose}
                >
                  <span>{currentArticle.sourceTitle ? `${currentArticle.sourceTitle}에서 전체 원문 읽기` : "전체 원문 읽기"}</span>
                  <span aria-hidden="true">↗</span>
                </SourceArticleLink>
              </div>

              {/* 2. [최상위 계층] ✨ AI 엔지니어링 3-Box 브리핑 카드 */}
              {canViewSummary && (isLoadingSummary ? (
                <section aria-labelledby="ai-summary-heading" aria-busy="true" style={{ borderRadius: 20, padding: "18px clamp(16px, 3vw, 22px)", background: "linear-gradient(180deg, var(--nb-accent-soft) 0%, #ffffff 100%)", border: "1px solid var(--nb-accent-border)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
                    <span aria-hidden="true" style={{ fontSize: 16 }}>✨</span>
                    <Text as="h2" id="ai-summary-heading" textStyle="t5Bold" color="fg.neutral">AI 엔지니어링 브리핑</Text>
                  </div>
                  <div aria-hidden="true" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <div style={{ width: "88%", height: 22, borderRadius: 6, background: "var(--nb-accent-soft)", animation: "skeleton-pulse 1.4s ease-in-out infinite" }} />
                    <div style={{ height: 68, borderRadius: 14, background: "var(--nb-accent-soft)", border: "1px solid var(--nb-accent-border)", animation: "skeleton-pulse 1.4s ease-in-out infinite" }} />
                    <div style={{ height: 68, borderRadius: 14, background: "#f0f9ff", border: "1px solid #bae6fd", animation: "skeleton-pulse 1.4s ease-in-out infinite" }} />
                    <div style={{ height: 68, borderRadius: 14, background: "#fefce8", border: "1px solid #fef08a", animation: "skeleton-pulse 1.4s ease-in-out infinite" }} />
                  </div>
                </section>
              ) : currentArticle.summary ? (
                <section
                  aria-labelledby="ai-summary-heading"
                  style={{
                    borderRadius: 20,
                    padding: "18px clamp(16px, 3vw, 22px)",
                    background: "linear-gradient(180deg, var(--nb-accent-soft) 0%, #ffffff 100%)",
                    border: "1px solid var(--nb-accent-border)",
                    boxShadow: "0 2px 10px rgba(255, 102, 0, 0.04)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span aria-hidden="true" style={{ fontSize: 16 }}>✨</span>
                      <Text as="h2" id="ai-summary-heading" textStyle="t5Bold" color="fg.neutral">
                        AI 엔지니어링 브리핑
                      </Text>
                    </div>
                  </div>

                  {/* 리드 결론문 */}
                  <div
                    style={{
                      borderLeft: "3px solid var(--seed-color-bg-brand-solid, var(--nb-accent))",
                      paddingLeft: 14,
                      marginBottom: 12,
                    }}
                  >
                    <ArticleSummaryCopy text={currentArticle.summary.lead} className="article-summary-lead" />
                  </div>

                  {/* 엔지니어링 3-Box (문제 ➔ 기술/해결책 ➔ 교훈/주의점) */}
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {currentArticle.summary.keyPoints.map((point, index) => {
                      const meta = ENGINEERING_BOX_METAS[index] ?? {
                        icon: "📌",
                        label: `핵심 ${index + 1}`,
                        bg: "#ffffff",
                        border: "var(--nb-accent-border)",
                        tagColor: "var(--seed-color-fg-brand)",
                      };

                      return (
                        <div
                          key={`${index}-${point}`}
                          style={{
                            background: meta.bg,
                            border: `1px solid ${meta.border}`,
                            borderRadius: 14,
                            padding: "10px 14px",
                            display: "flex",
                            flexDirection: "column",
                            gap: 4,
                            boxShadow: "0 1px 3px rgba(0, 0, 0, 0.02)",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <span aria-hidden="true" style={{ fontSize: 14 }}>{meta.icon}</span>
                            <Text as="span" textStyle="t2Bold" style={{ color: meta.tagColor, letterSpacing: "-0.01em" }}>
                              {meta.label}
                            </Text>
                          </div>
                          <ArticleSummaryCopy text={cleanKeyPoint(point)} className="article-summary-point" />
                        </div>
                      );
                    })}
                  </div>
                </section>
              ) : (
                <section
                  aria-labelledby="ai-summary-heading"
                  style={{
                    borderRadius: 18,
                    padding: "20px 24px",
                    background: "var(--seed-color-bg-neutral-weak, #fafafa)",
                    border: "1px solid var(--seed-color-stroke-neutral-subtle)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                    <span aria-hidden="true" style={{ fontSize: 16 }}>🤖</span>
                    <Text as="h2" id="ai-summary-heading" textStyle="t5Bold" color="fg.neutral">
                      AI 요약
                    </Text>
                  </div>
                  <Text as="p" textStyle="t2Regular" color="var(--seed-color-fg-neutral-muted)">
                    {summaryNotice(currentArticle.summaryStatus)}
                  </Text>
                </section>
              ))}

              {/* 3. [지식 확장] AI 벡터 시맨틱 연관 기사 리스트 */}
              <div style={{ borderTop: "1px solid var(--seed-color-stroke-neutral-subtle)", paddingTop: 16 }}>
                <RelatedArticleList
                  articleId={currentArticle.id}
                  items={currentRelated.map((item) => ({ ...item, href: `/articles/${encodeURIComponent(item.id)}` }))}
                  onSelectArticle={handleSelectRelated}
                />
              </div>

              <Text as="p" textStyle="t1Regular" color="var(--seed-color-fg-neutral-muted)" style={{ textAlign: "center", marginTop: 4 }}>
                원문과 발행처를 확인한 뒤 읽어 주세요.
              </Text>
            </>
        </div>

        {/* 모바일 하단 고정 엄지 존 액션 바: 한 손으로 목록 복귀 + 원문 이동 */}
        <div className="article-preview-bottom-bar">
          <button
            type="button"
            onClick={handleClose}
            className="article-preview-back-btn"
            aria-label="목록으로 돌아가기"
          >
            <span aria-hidden="true">←</span>
            <span>목록</span>
          </button>
          <SourceArticleLink
            href={currentArticle.url}
            surface="article_preview"
            className="article-preview-cta-btn article-preview-bottom-cta"
            onClick={handleClose}
            ariaLabel={currentArticle.sourceTitle ? `${currentArticle.sourceTitle}에서 전체 원문 읽기` : "전체 원문 읽기"}
          >
            <span className="article-preview-bottom-cta-label">원문 읽기</span>
            <span aria-hidden="true">↗</span>
          </SourceArticleLink>
        </div>
      </section>
    </div>
  );
}
