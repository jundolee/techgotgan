"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { Icon, Text } from "@seed-design/react";
import { IconArticleLine, IconGridLine } from "@karrotmarket/react-monochrome-icon";
import { ArticleRow } from "./article-row";
import { ArticleFilterTabs } from "./article-filter-tabs";
import { SourceFilterSelect, type SourceOption } from "./source-filter-select";
import { ExpandableSearch } from "./expandable-search";
import { ReadAllControls } from "./read-all-controls";
import { ScrollToTopButton } from "./scroll-to-top-button";
import { PaginationControls } from "./pagination-controls";
import { useFeedPage } from "./use-feed-page";
import type { ArticleFilter, ArticleListItem } from "@/lib/data/articles";
import { CATEGORIES, type CategoryId } from "@/lib/categories";
import { ARTICLE_PAGE_SIZE_OPTIONS, ARTICLE_VIEW_COOKIE, type ArticlePageSize } from "@/lib/article-feed-constants";

export type ArticleView = "list" | "card";
const ARTICLE_VIEW_STORAGE_KEY = ARTICLE_VIEW_COOKIE;
const EMPTY_READ_IDS = new Set<string>();
const EMPTY_FAVORITE_OVERRIDES = new Map<string, boolean>();
const articleViewListeners = new Set<() => void>();

function subscribeToArticleView(listener: () => void) {
  articleViewListeners.add(listener);
  return () => articleViewListeners.delete(listener);
}

function getArticleViewSnapshot(fallback: ArticleView): ArticleView {
  const cookieView = document.cookie.split("; ").find((value) => value.startsWith(`${ARTICLE_VIEW_STORAGE_KEY}=`))?.split("=", 2)[1];
  if (cookieView === "list" || cookieView === "card") return cookieView;

  let storedView: string | null = null;
  try {
    storedView = window.localStorage.getItem(ARTICLE_VIEW_STORAGE_KEY);
  } catch {
    // The cookie remains the server-side preference when localStorage is unavailable.
  }
  if (storedView === "list" || storedView === "card") return storedView;
  return fallback;
}

export function ArticleList({
  articles,
  total,
  initialPage,
  sources,
  initialFilter,
  initialSourceId,
  initialCategory = "all",
  initialView,
  initialPageSize = 30,
  initialQuery,
  deferFirstThumbnail = false,
}: {
  articles: ArticleListItem[];
  total: number;
  initialPage: number;
  sources: SourceOption[];
  initialFilter: ArticleFilter;
  initialSourceId: string;
  initialCategory?: CategoryId;
  initialView: ArticleView;
  initialPageSize?: ArticlePageSize;
  initialQuery: string;
  deferFirstThumbnail?: boolean;
}) {
  const [initial] = useState(() => ({
    filter: initialFilter, sourceId: initialSourceId, category: initialCategory, query: initialQuery,
    page: initialPage, pageSize: initialPageSize,
  }));
  const {
    feed, request, query, loading, failed, queryTooShort, totalPages, pagination,
    invalidatePages, navigate, reset, changeQuery, submit, onCompositionStart, onCompositionEnd,
  } = useFeedPage(initial, { articles, total });
  const { filter, sourceId, category, page, pageSize } = request;
  const [searchExpanded, setSearchExpanded] = useState(Boolean(initialQuery));
  const baseArticles = feed.articles;
  const view = useSyncExternalStore(
    subscribeToArticleView,
    () => getArticleViewSnapshot(initialView),
    () => initialView
  );

  function changeView(nextView: ArticleView) {
    document.documentElement.dataset.articleView = nextView;
    try {
      window.localStorage.setItem(ARTICLE_VIEW_STORAGE_KEY, nextView);
    } catch {
      // The cookie remains the server-side preference when localStorage is unavailable.
    }
    document.cookie = `${ARTICLE_VIEW_STORAGE_KEY}=${nextView}; max-age=31536000; path=/; SameSite=Lax${window.location.protocol === "https:" ? "; Secure" : ""}`;
    for (const listener of articleViewListeners) listener();
  }

  const [readOverrides, setReadOverrides] = useState<{ articles: ArticleListItem[]; readIds: Set<string>; unreadIds: Set<string> }>(() => ({
    articles,
    readIds: new Set(),
    unreadIds: new Set(),
  }));
  const locallyReadIds = readOverrides.articles === articles ? readOverrides.readIds : EMPTY_READ_IDS;
  const locallyUnreadIds = readOverrides.articles === articles ? readOverrides.unreadIds : EMPTY_READ_IDS;
  const [favoriteOverrides, setFavoriteOverrides] = useState<{ articles: ArticleListItem[]; values: Map<string, boolean> }>(() => ({
    articles,
    values: new Map(),
  }));

  const locallyFavoriteOverrides = favoriteOverrides.articles === articles
    ? favoriteOverrides.values
    : EMPTY_FAVORITE_OVERRIDES;
  function handleRead(articleId: string) {
    invalidatePages();
    setReadOverrides((previous) => {
      const readIds = new Set(previous.articles === articles ? previous.readIds : []);
      const unreadIds = new Set(previous.articles === articles ? previous.unreadIds : []);
      readIds.add(articleId);
      unreadIds.delete(articleId);
      return { articles, readIds, unreadIds };
    });
  }

  function handleReadChange(articleId: string, isRead: boolean) {
    invalidatePages();
    setReadOverrides((previous) => {
      const readIds = new Set(previous.articles === articles ? previous.readIds : []);
      const unreadIds = new Set(previous.articles === articles ? previous.unreadIds : []);
      if (isRead) {
        readIds.add(articleId);
        unreadIds.delete(articleId);
      } else {
        readIds.delete(articleId);
        unreadIds.add(articleId);
      }
      return { articles, readIds, unreadIds };
    });
  }

  function handleFavoriteChange(articleId: string, isFavorite: boolean) {
    invalidatePages();
    setFavoriteOverrides((previous) => {
      const values = new Map(previous.articles === articles ? previous.values : []);
      values.set(articleId, isFavorite);
      return { articles, values };
    });
  }

  function handleMarkAllRead(): () => void {
    invalidatePages();
    const previousReadIds = new Set(readOverrides.articles === articles ? readOverrides.readIds : []);
    const previousUnreadIds = new Set(readOverrides.articles === articles ? readOverrides.unreadIds : []);
    const affectedIds = baseArticles.map((article) => article.id);

    setReadOverrides((previous) => {
      const readIds = new Set(previous.articles === articles ? previous.readIds : []);
      const unreadIds = new Set(previous.articles === articles ? previous.unreadIds : []);
      for (const id of affectedIds) {
        readIds.add(id);
        unreadIds.delete(id);
      }
      return { articles, readIds, unreadIds };
    });

    return () => setReadOverrides((current) => {
      const readIds = new Set(current.articles === articles ? current.readIds : []);
      const unreadIds = new Set(current.articles === articles ? current.unreadIds : []);
      for (const id of affectedIds) {
        if (previousReadIds.has(id)) {
          readIds.add(id);
          unreadIds.delete(id);
        } else if (previousUnreadIds.has(id)) {
          unreadIds.add(id);
          readIds.delete(id);
        } else {
          readIds.delete(id);
          unreadIds.delete(id);
        }
      }
      return { articles, readIds, unreadIds };
    });
  }

  const visibleArticles = useMemo(() => {
    return baseArticles
      .map((article) => {
        const isRead = locallyUnreadIds.has(article.id)
          ? false
          : locallyReadIds.has(article.id)
            ? true
            : article.is_read;
        const isFavorite = locallyFavoriteOverrides.get(article.id) ?? article.is_favorite;
        return isRead === article.is_read && isFavorite === article.is_favorite
          ? article
          : { ...article, is_read: isRead, is_favorite: isFavorite };
      })
      .filter((a) => {
        if (loading || failed) return true;
        if (filter === "unread" && a.is_read) return false;
        if (filter === "read" && !a.is_read) return false;
        if (filter === "favorite" && !a.is_favorite) return false;

        return true;
      });
  }, [baseArticles, locallyReadIds, locallyUnreadIds, locallyFavoriteOverrides, filter, loading, failed]);

  function goToPage(nextPage: number) {
    navigate({ page: nextPage });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleCategoryChange(nextCategory: CategoryId) {
    navigate({ category: nextCategory });
  }

  const hasSubFilter = sourceId !== "all" || category !== "all";
  const emptyState = (() => {
    if (query.trim()) {
      return {
        tone: "neutral" as const,
        icon: "⌕",
        title: baseArticles.length === 0 ? "검색 결과가 없어요" : "현재 필터에 맞는 검색 결과가 없어요",
        description:
          baseArticles.length === 0
            ? "다른 키워드나 기술 이름으로 다시 검색해 보세요."
            : "상태 탭이나 블로그·주제 필터를 초기화하면 더 많은 결과를 볼 수 있어요.",
        actionLabel: "검색·필터 초기화",
        actionKind: "reset_all" as const,
      };
    }

    if (hasSubFilter) {
      return {
        tone: "neutral" as const,
        icon: "◫",
        title: "선택한 조건에 맞는 글이 없어요",
        description: "블로그나 주제 필터를 초기화하면 전체 글 목록을 볼 수 있어요.",
        actionLabel: "필터 초기화",
        actionKind: "reset_subfilters" as const,
      };
    }

    if (filter === "unread") {
      return {
        tone: "complete" as const,
        icon: "✓",
        title: "완독했어요!",
        description: "읽지 않은 글이 없어요. 새 글이 올라오면 여기에서 바로 만나요.",
        actionLabel: "모든 글 보기",
        actionKind: "show_all" as const,
      };
    }

    if (filter === "favorite") {
      return {
        tone: "favorite" as const,
        icon: "★",
        title: "아직 저장한 글이 없어요",
        description: "다시 꺼내 보고 싶은 글의 별표(☆)를 눌러두면 이곳에 차곡차곡 모여요.",
        actionLabel: "최신 글 둘러보기",
        actionKind: "show_all_clean" as const,
      };
    }

    if (filter === "read") {
      return {
        tone: "neutral" as const,
        icon: "✓",
        title: "아직 읽은 글이 없어요",
        description: "관심 있는 글을 클릭해 읽으면 이곳에 자동으로 기록돼요.",
        actionLabel: "읽지 않은 글 보기",
        actionKind: "show_unread" as const,
      };
    }

    return {
      tone: "neutral" as const,
      icon: "◫",
      title: "표시할 글이 없어요",
      description: "잠시 후 새 글이 수집되면 여기에서 확인하실 수 있어요.",
      actionLabel: null,
      actionKind: null,
    };
  })();

  function handleEmptyStateAction() {
    switch (emptyState.actionKind) {
      case "reset_all":
      case "show_all_clean":
        setSearchExpanded(false);
        reset();
        break;
      case "reset_subfilters":
        navigate({ sourceId: "all", category: "all" });
        break;
      case "show_all":
        navigate({ filter: "all" });
        break;
      case "show_unread":
        navigate({ filter: "unread" });
        break;
    }
  }

  return (
    <>
      <div className={`article-feed-controls${searchExpanded ? " search-expanded" : ""}`}>
        <ArticleFilterTabs current={filter} onChange={(value) => navigate({ filter: value })} />
        <div className={`article-search-shell${searchExpanded ? " search-expanded" : ""}`}
          onCompositionStart={onCompositionStart}
          onCompositionEnd={event => {
            if (event.target instanceof HTMLInputElement) onCompositionEnd(event.target.value);
          }}>
          <ExpandableSearch value={query} onValueChange={changeQuery} onSubmit={submit}
            expanded={searchExpanded} onExpandedChange={setSearchExpanded} />
        </div>
      </div>

      {query.trim() && queryTooShort && (
        <Text as="p" textStyle="t2Regular" color="var(--seed-color-fg-neutral-muted)" style={{ marginBottom: 16 }}>
          한 글자 검색은 Enter를 눌러 실행할 수 있어요.
        </Text>
      )}

      <div className={`article-bulk-actions${searchExpanded ? " search-expanded" : ""}`}>
        <div className="article-list-preferences">
          <div className="article-view-switch" role="group" aria-label="글 보기 방식">
            <button type="button" aria-label="리스트 보기" title="리스트 보기" aria-pressed={view === "list"} onClick={() => changeView("list")}>
              <Icon svg={<IconArticleLine />} />
            </button>
            <button type="button" aria-label="카드 보기" title="카드 보기" aria-pressed={view === "card"} onClick={() => changeView("card")}>
              <Icon svg={<IconGridLine />} />
            </button>
          </div>
          <SourceFilterSelect sources={sources} current={sourceId} onChange={(value) => navigate({ sourceId: value })} />
          <label className={`article-category-select${category !== "all" ? " is-filtered" : ""}`}>
            <select
              aria-label="글 주제 선택"
              value={category}
              onChange={(event) => handleCategoryChange(event.target.value as CategoryId)}
            >
              {CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.id === "all" ? "전체 주제" : cat.label}
                </option>
              ))}
            </select>
          </label>
          <label className="article-page-size-select">
            <select
              aria-label="한 페이지에 표시할 글 수"
              value={pageSize}
              onChange={(event) => navigate({ pageSize: Number(event.target.value) as ArticlePageSize })}
            >
              {ARTICLE_PAGE_SIZE_OPTIONS.map((size) => <option key={size} value={size}>{size}개</option>)}
            </select>
          </label>
        </div>
        <ReadAllControls onMarkAllRead={handleMarkAllRead} />
      </div>

      {loading && <p className="article-loading-notice" role="status">글을 불러오고 있어요…</p>}
      {failed && <p role="alert">글을 불러오지 못했어요. <button type="button" onClick={() => navigate(request)}>다시 시도</button></p>}
      {visibleArticles.length > 0 && <ul className={`article-card-grid${view === "list" ? " is-list-view" : ""}`}>
        {visibleArticles.map((article, index) => (
          // 첫 썸네일 하나만 우선 로드해 LCP 후보 이미지를 먼저 받고 나머지는 브라우저가 지연 로드한다.
          <ArticleRow
            key={article.id}
            article={article}
            onRead={handleRead}
            onReadChange={handleReadChange}
            onFavoriteChange={handleFavoriteChange}
            onSelectCategory={handleCategoryChange}
            priority={index < 3 && index === visibleArticles.findIndex(item => Boolean(item.thumbnail_url)) && !deferFirstThumbnail}
            thumbnailSizes={view === "list"
              ? "(max-width: 640px) 88px, 148px"
              : "(max-width: 520px) calc(100vw - 28px), (max-width: 640px) calc((100vw - 40px) / 2), (max-width: 1024px) calc((100vw - 80px) / 2), 400px"}
          />
        ))}
      </ul>}
      {!queryTooShort && !loading && !failed && visibleArticles.length === 0 && (
        <section
          className={`article-empty-state article-empty-state--${emptyState.tone}`}
          role="status"
        >
          <span
            className={`article-empty-state-icon article-empty-state-icon--${emptyState.tone}`}
            aria-hidden="true"
          >
            {emptyState.icon}
          </span>
          <div className="article-empty-state-copy">
            <h2>{emptyState.title}</h2>
            <p>{emptyState.description}</p>
          </div>
          {emptyState.actionLabel && emptyState.actionKind && (
            <button
              type="button"
              className="article-empty-state-action"
              onClick={handleEmptyStateAction}
            >
              {emptyState.actionLabel}
            </button>
          )}
        </section>
      )}
      {!queryTooShort && !loading && !failed && totalPages > 1 && (
        <div ref={pagination}>
          <PaginationControls page={Math.min(page, totalPages)} totalPages={totalPages} onChange={goToPage} />
        </div>
      )}
      <ScrollToTopButton />
    </>
  );
}
