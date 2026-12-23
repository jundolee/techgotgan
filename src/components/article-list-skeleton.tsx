import type { ReactNode } from "react";
import { ARTICLE_DEFAULT_VIEW } from "@/lib/article-feed-constants";

const ROW_COUNT = 6;

/** Keep the loading controls in the same rows and columns as the live feed. */
export function ArticleListControlsSkeleton({
  filterControl,
  bulkControl,
}: {
  filterControl?: ReactNode;
  bulkControl?: ReactNode;
} = {}) {
  return (
    <>
      <div className="article-feed-controls">
        {filterControl ?? (
          <div className="article-status-tabs article-list-skeleton-tabs" aria-hidden="true">
            {[72, 102, 68, 82].map((width, index) => (
              <span key={index} className="skeleton" style={{ width, height: 32, borderRadius: 8 }} />
            ))}
          </div>
        )}
        <div className="article-search-shell" aria-hidden="true">
          <span className="skeleton" style={{ width: 38, height: 38, borderRadius: 999 }} />
        </div>
      </div>

      {bulkControl ?? (
        <div className="article-bulk-actions article-list-skeleton-bulk-actions" aria-hidden="true">
          <div className="article-list-preferences article-list-skeleton-preferences">
            <span className="skeleton" style={{ width: 72, height: 36, borderRadius: 9 }} />
            <span className="skeleton article-list-skeleton-source" style={{ width: 108, height: 36, borderRadius: 9 }} />
            <span className="skeleton" style={{ width: 92, height: 36, borderRadius: 9 }} />
            <span className="skeleton" style={{ width: 66, height: 36, borderRadius: 9 }} />
          </div>
          <span className="skeleton article-list-skeleton-read-all" style={{ width: 72, height: 36, borderRadius: 9 }} />
        </div>
      )}
    </>
  );
}

export function ArticleListCardsSkeleton({ view = ARTICLE_DEFAULT_VIEW }: { view?: "list" | "card" }) {
  return (
    <ul className={`article-card-grid article-list-skeleton-grid${view === "list" ? " is-list-view" : ""}`} aria-hidden="true">
      {Array.from({ length: ROW_COUNT }, (_, index) => (
        <li key={index} className="article-row-item has-thumbnail article-list-skeleton-item">
          <div className="article-row-content">
            <div className="article-row-meta">
              <span className="skeleton" style={{ width: 108, height: 18, borderRadius: 5 }} />
              <span className="skeleton article-list-skeleton-category" style={{ width: 52, height: 22, borderRadius: 6 }} />
            </div>
            <div className="article-row-copy article-list-skeleton-copy">
              <span className="skeleton" style={{ width: "92%", height: 19 }} />
              <span className="skeleton article-list-skeleton-title-line" style={{ width: "68%", height: 19 }} />
              <span className="skeleton article-list-skeleton-excerpt" style={{ width: "90%", height: 14 }} />
              <span className="skeleton article-list-skeleton-excerpt" style={{ width: "64%", height: 14 }} />
            </div>
            <div className="article-row-thumb article-list-skeleton-thumb">
              <div className="article-row-thumb-aspect skeleton" />
            </div>
            <div className="article-row-footer">
              <span className="skeleton article-list-skeleton-date" style={{ width: 72, height: 14 }} />
              <div className="article-row-actions">
                <span className="skeleton article-list-skeleton-action" style={{ width: 28, height: 28, borderRadius: 7 }} />
              </div>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ArticleListSkeleton({ view = ARTICLE_DEFAULT_VIEW }: { view?: "list" | "card" }) {
  return (
    <div aria-busy="true" aria-label="글 목록을 불러오는 중">
      <ArticleListControlsSkeleton />
      <ArticleListCardsSkeleton view={view} />
    </div>
  );
}
