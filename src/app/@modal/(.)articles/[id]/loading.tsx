"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { SourceArticleLink } from "@/components/source-article-link";

const subscribeToNothing = () => () => {};
const getNoSourceUrl = () => null;

function getStoredSourceUrl(pathname: string): string | null {
  const articleId = pathname.match(/^\/articles\/([0-9a-f-]+)$/i)?.[1];
  if (!articleId) return null;
  try {
    const storedUrl = window.sessionStorage.getItem(`techgotgan-article-source:${articleId}`);
    if (!storedUrl) return null;
    const parsed = new URL(storedUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : null;
  } catch {
    return null;
  }
}

export default function ArticleModalLoading() {
  const router = useRouter();
  const pathname = usePathname();
  const sourceUrl = useSyncExternalStore(subscribeToNothing, () => getStoredSourceUrl(pathname), getNoSourceUrl);
  const backdropMouseDownTargetRef = useRef<EventTarget | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        router.back();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router]);

  return (
    <div
      role="presentation"
      className="article-preview-backdrop"
      onMouseDown={(e) => {
        backdropMouseDownTargetRef.current = e.target;
      }}
      onTouchStart={(e) => {
        backdropMouseDownTargetRef.current = e.target;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && backdropMouseDownTargetRef.current === e.currentTarget) {
          router.back();
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="기사 불러오는 중"
        tabIndex={-1}
        className="article-preview-dialog"
      >
        {/* 모바일 바텀시트 상단 드래그 핸들 스켈레톤 */}
        <div className="article-preview-drag-handle">
          <span className="article-preview-drag-bar" />
        </div>

        {/* 상단 네비게이션 헤더 */}
        <header className="article-preview-header">
          <button
            type="button"
            className="article-preview-header-back"
            onClick={() => router.back()}
          >
            ← 목록으로
          </button>
          <div className="article-preview-header-actions">
            <button
              type="button"
              aria-label="닫기"
              className="article-preview-close-btn"
              onClick={() => router.back()}
            >
              ×
            </button>
          </div>
        </header>

        {/* 컨텐츠 스켈레톤 (단일 독립 스크롤 영역) */}
        <div className="article-preview-body">
          {/* 메타 정보 & 제목 스켈레톤 */}
          <div>
            <div
              style={{
                width: 140,
                height: 24,
                borderRadius: 12,
                background: "var(--seed-color-bg-neutral-weak)",
                marginBottom: 12,
                animation: "skeleton-pulse 1.4s ease-in-out infinite",
              }}
            />
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div
                style={{
                  width: "92%",
                  height: 28,
                  borderRadius: 8,
                  background: "var(--seed-color-bg-neutral-weak)",
                  animation: "skeleton-pulse 1.4s ease-in-out infinite",
                }}
              />
              <div
                style={{
                  width: "60%",
                  height: 28,
                  borderRadius: 8,
                  background: "var(--seed-color-bg-neutral-weak)",
                  animation: "skeleton-pulse 1.4s ease-in-out infinite",
                }}
              />
            </div>
          </div>

          {/* 데스크톱 원문 CTA: 목록에서 전달받은 URL로 스켈레톤 없이 표시 */}
          <div className="article-preview-inline-cta">
            {sourceUrl && (
              <SourceArticleLink href={sourceUrl} surface="article_preview_loading" className="article-preview-cta-btn" onClick={() => router.back()}>
                <span>원문 읽기</span><span aria-hidden="true">↗</span>
              </SourceArticleLink>
            )}
          </div>

          {/* AI 3-Box 요약 카드 스켈레톤 */}
          <div
            style={{
              borderRadius: 20,
              padding: "24px 20px",
              border: "1px solid var(--seed-color-stroke-neutral-subtle)",
              background: "var(--seed-color-bg-neutral-weak, #fafafa)",
              display: "flex",
              flexDirection: "column",
              gap: 16,
            }}
          >
            <div
              style={{
                width: 160,
                height: 20,
                borderRadius: 6,
                background: "var(--seed-color-stroke-neutral-subtle)",
                animation: "skeleton-pulse 1.4s ease-in-out infinite",
              }}
            />
            <div
              style={{
                width: "100%",
                height: 20,
                borderRadius: 6,
                background: "var(--seed-color-stroke-neutral-subtle)",
                animation: "skeleton-pulse 1.4s ease-in-out infinite",
              }}
            />
            {/* 3개의 박스 스켈레톤 */}
            <div
              style={{
                height: 52,
                borderRadius: 14,
                background: "rgba(0,0,0,0.03)",
                animation: "skeleton-pulse 1.4s ease-in-out infinite",
              }}
            />
            <div
              style={{
                height: 52,
                borderRadius: 14,
                background: "rgba(0,0,0,0.03)",
                animation: "skeleton-pulse 1.4s ease-in-out infinite",
              }}
            />
            <div
              style={{
                height: 52,
                borderRadius: 14,
                background: "rgba(0,0,0,0.03)",
                animation: "skeleton-pulse 1.4s ease-in-out infinite",
              }}
            />
          </div>
        </div>

        {/* 모바일 하단 고정 엄지 존 액션 바: 로딩 중에도 목록 복귀·원문 이동 레이아웃 유지 */}
        <div className="article-preview-bottom-bar">
          <button
            type="button"
            onClick={() => router.back()}
            className="article-preview-back-btn"
            aria-label="목록으로 돌아가기"
          >
            <span aria-hidden="true">←</span>
            <span>목록</span>
          </button>
          {sourceUrl ? (
            <SourceArticleLink
              href={sourceUrl}
              surface="article_preview_loading"
              className="article-preview-cta-btn article-preview-bottom-cta"
              onClick={() => router.back()}
            >
              <span className="article-preview-bottom-cta-label">원문 읽기</span>
              <span aria-hidden="true">↗</span>
            </SourceArticleLink>
          ) : (
            <div className="article-preview-bottom-cta-skeleton" aria-hidden="true" />
          )}
        </div>
      </section>
    </div>
  );
}
