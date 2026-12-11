"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { Icon, Text } from "@seed-design/react";
import { IconArticleLine, IconGridLine } from "@karrotmarket/react-monochrome-icon";
import { ArticleRow } from "./article-row";
import { ArticleFilterTabs } from "./article-filter-tabs";
import { SourceFilterSelect, type SourceOption } from "./source-filter-select";
import { ExpandableSearch } from "./expandable-search";
import { ReadAllControls } from "./read-all-controls";
import { ScrollToTopButton } from "./scroll-to-top-button";
import { PaginationControls } from "./pagination-controls";
import { ArticleListCardsSkeleton } from "./article-list-skeleton";
import { trackArticleSearchCompleted } from "@/lib/analytics";
import { loadArticlesAction } from "@/app/articles/actions";
import type { ArticleFilter, ArticleListItem } from "@/lib/data/articles";
import { CATEGORIES, type CategoryId } from "@/lib/categories";
import { ARTICLE_PAGE_SIZE_OPTIONS, ARTICLE_VIEW_COOKIE, type ArticlePageSize } from "@/lib/article-feed-constants";

const SEARCH_DEBOUNCE_MS = 400;

// 두 글자 검색은 AI, DB, ML처럼 테크 글에서 자주 쓰는 약어에 필요하다.
const MIN_AUTO_SEARCH_LENGTH = 2;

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

/**
 * 탭/소스/카테고리 필터를 바꿀 때마다 서버에 새로 요청하면 Supabase 왕복 시간이 매번 그대로 드는 게 느려서,
 * 글 목록은 한 번만 받아오고 필터링은 브라우저 안에서 즉시 처리한다 (docs/decisions.md 참고).
 * 읽음/즐겨찾기 변경은 서버 액션으로 저장하고 목록은 로컬 오버라이드로 즉시 반영한다.
 */
export function ArticleList({
  articles,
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
  sources: SourceOption[];
  initialFilter: ArticleFilter;
  initialSourceId: string;
  initialCategory?: CategoryId;
  initialView: ArticleView;
  initialPageSize?: ArticlePageSize;
  initialQuery: string;
  deferFirstThumbnail?: boolean;
}) {
  const [filter, setFilter] = useState<ArticleFilter>(initialFilter);
  const [sourceId, setSourceId] = useState(initialSourceId);
  const [category, setCategory] = useState<CategoryId>(initialCategory);
  const [query, setQuery] = useState(initialQuery);
  const [shortQuerySubmitted, setShortQuerySubmitted] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<ArticlePageSize>(initialPageSize);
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

  // 검색 결과로 목록을 갈아끼우는 상태 — null이면 "검색 중이 아님"을 뜻하고, 이때는 아래에서 매 렌더마다
  // articles는 서버가 내려준 기준 목록이다. 검색어를 지울 때도 대개는 setSearchResults(null)만으로 충분하고,
  // 사용자 상태 변경은 로컬 오버라이드로 즉시 보여준다.
  // 예외는 페이지가 처음부터 ?q=로 열린 경우 — 그때는 articles prop 자체가 검색 결과라 "기본 목록"이
  // 따로 없으므로, 검색어를 처음 지울 때만 실제로 받아와 이 ref에 캐시해둔다(그 뒤로는 이 스냅샷을 씀 —
  // 즉, 이 경우에 한해 이후 revalidatePath로 인한 기본 목록 갱신은 반영되지 않는, 필터/소스와 동일한
  // 수준의 트레이드오프다).
  const [searchResults, setSearchResults] = useState<ArticleListItem[] | null>(null);
  // 읽음 클릭은 모달 내비게이션과 별도로 서버에 저장되므로 현재 목록의 로컬 상태로 유지한다.
  // 서버가 새 articles 배열을 내려주면 서버 값을 기준으로 다시 시작한다.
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
  const startedWithQuery = initialQuery.trim().length > 0;
  const defaultArticlesRef = useRef<ArticleListItem[] | null>(null);
  // 검색창이 펼쳐지면 전체 읽음 버튼을 숨겨 좁은 화면에서도 검색창이 줄 전체를 차지하게 한다.
  const [searchExpanded, setSearchExpanded] = useState(startedWithQuery);

  const baseArticles = searchResults ?? articles;
  const queryTooShort =
    query.trim().length > 0 && Array.from(query.trim()).length < MIN_AUTO_SEARCH_LENGTH && !shortQuerySubmitted;

  // 필터/소스 전환과 달리 검색은 화면에 로드된 데이터(최근 200개)가 아니라 전체 아카이브를 다시 조회해야
  // 해서, 입력마다 서버를 왕복하지 않도록 디바운스 후 서버 액션(loadArticlesAction)으로 데이터를 받아와
  // 로컬 상태만 갈아끼운다 — 전체 페이지를 다시 그리지 않으니 스켈레톤이 재노출되지 않고, 검색과 무관한
  // listSources()도 다시 조회하지 않는다.
  // 검색 URL을 만들 때 그 사이 바뀌었을 수 있는 필터/소스 최신값이 필요한데 렌더 중 ref를 직접
  // 대입할 수 없어 effect에서 동기화해둔다.
  const filterRef = useRef(filter);
  const sourceIdRef = useRef(sourceId);
  const categoryRef = useRef(category);
  useEffect(() => {
    filterRef.current = filter;
    sourceIdRef.current = sourceId;
    categoryRef.current = category;
  }, [filter, sourceId, category]);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 검색어별 결과 캐시 — 지웠다 다시 같은 단어를 치거나 오타를 지우는 흔한 패턴에서 서버 왕복 없이
  // 즉시 이전 결과를 보여준다.
  const searchCacheRef = useRef<Map<string, ArticleListItem[]>>(new Map());
  // 디바운스가 끝나기 전에 더 최신 검색이 시작되면, 먼저 보낸 요청이 나중에 응답으로 돌아와도
  // 최신 결과를 덮어쓰지 않도록 요청마다 증가하는 일련번호로 낡은 응답을 걸러낸다.
  const requestSeqRef = useRef(0);
  const [isSearching, startSearchTransition] = useTransition();
  const trackedInitialQueryRef = useRef(false);

  useEffect(() => {
    if (!startedWithQuery || trackedInitialQueryRef.current) return;
    if (Array.from(initialQuery.trim()).length < MIN_AUTO_SEARCH_LENGTH) return;
    trackedInitialQueryRef.current = true;
    trackArticleSearchCompleted(initialQuery, articles.length, initialCategory, initialSourceId !== "all");
  }, [startedWithQuery, initialQuery, initialCategory, initialSourceId, articles.length]);

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, []);

  function handleRead(articleId: string) {
    setReadOverrides((previous) => {
      const readIds = new Set(previous.articles === articles ? previous.readIds : []);
      const unreadIds = new Set(previous.articles === articles ? previous.unreadIds : []);
      readIds.add(articleId);
      unreadIds.delete(articleId);
      return { articles, readIds, unreadIds };
    });
  }

  function handleReadChange(articleId: string, isRead: boolean) {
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
    setFavoriteOverrides((previous) => {
      const values = new Map(previous.articles === articles ? previous.values : []);
      values.set(articleId, isFavorite);
      return { articles, values };
    });
  }

  function handleMarkAllRead(): () => void {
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
        if (filter === "unread" && a.is_read) return false;
        if (filter === "read" && !a.is_read) return false;
        if (filter === "favorite" && !a.is_favorite) return false;
        if (sourceId !== "all" && a.source?.id !== sourceId) return false;
        if (category !== "all") {
          const itemCategory = a.category ?? "general";
          if (itemCategory !== category) return false;
        }
        return true;
      });
  }, [baseArticles, locallyReadIds, locallyUnreadIds, locallyFavoriteOverrides, filter, sourceId, category]);

  const totalPages = Math.max(1, Math.ceil(visibleArticles.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedArticles = visibleArticles.slice((safePage - 1) * pageSize, safePage * pageSize);

  function goToPage(nextPage: number) {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function buildUrl(nextFilter: ArticleFilter, nextSourceId: string, nextCategory: CategoryId, nextQuery: string) {
    const params = new URLSearchParams();
    if (nextFilter !== "unread") params.set("filter", nextFilter);
    if (nextSourceId !== "all") params.set("source", nextSourceId);
    if (nextCategory !== "all") params.set("category", nextCategory);
    if (pageSize !== 30) params.set("pageSize", String(pageSize));
    if (nextQuery.trim()) params.set("q", nextQuery.trim());
    const qs = params.toString();
    return qs ? `/?${qs}` : "/";
  }

  function updateUrl(nextFilter: ArticleFilter, nextSourceId: string, nextCategory: CategoryId) {
    // history API를 직접 써서 Next.js 서버 재요청 없이 주소창만 맞춘다.
    window.history.replaceState(null, "", buildUrl(nextFilter, nextSourceId, nextCategory, query));
  }

  function handleCategoryChange(nextCategory: CategoryId) {
    setCategory(nextCategory);
    setPage(1);
    updateUrl(filter, sourceId, nextCategory);
  }

  function runSearch(rawValue: string) {
    window.history.replaceState(null, "", buildUrl(filterRef.current, sourceIdRef.current, categoryRef.current, rawValue));

    const trimmed = rawValue.trim();
    const seq = ++requestSeqRef.current;

    if (!trimmed) {
      // 페이지가 검색어 없이 열렸던 보통의 경우엔 articles prop이 곧 기본 목록이라 서버 왕복 없이
      // 바로 복귀한다. ?q=로 열려 기본 목록을 따로 못 받아본 경우에만 예외적으로 한 번 받아온다.
      if (!startedWithQuery) {
        setSearchResults(null);
        return;
      }
      if (defaultArticlesRef.current) {
        setSearchResults(defaultArticlesRef.current);
        return;
      }
      startSearchTransition(async () => {
        const result = await loadArticlesAction("");
        if (seq !== requestSeqRef.current) return;
        defaultArticlesRef.current = result;
        setSearchResults(result);
      });
      return;
    }

    const cached = searchCacheRef.current.get(trimmed);
    if (cached) {
      setSearchResults(cached);
      trackArticleSearchCompleted(trimmed, cached.length, categoryRef.current, sourceIdRef.current !== "all");
      return;
    }

    setSearchResults([]);
    startSearchTransition(async () => {
      const result = await loadArticlesAction(trimmed);
      if (seq !== requestSeqRef.current) return; // 그사이 더 최신 검색이 시작됐으면 낡은 응답은 버린다
      searchCacheRef.current.set(trimmed, result);
      setSearchResults(result);
      trackArticleSearchCompleted(trimmed, result.length, categoryRef.current, sourceIdRef.current !== "all");
    });
  }

  function handleQueryChange(value: string) {
    setQuery(value);
    setShortQuerySubmitted(false);
    setPage(1);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);

    const trimmed = value.trim();
    if (!trimmed) {
      // 지우는 동작은 대개 캐시/prop으로 즉시 복귀라 디바운스 없이 바로 반영한다.
      runSearch(value);
      return;
    }
    if (Array.from(trimmed).length < MIN_AUTO_SEARCH_LENGTH) return; // 한 글자 검색만 Enter로 명시 요청

    // 타이핑할 때마다 서버를 왕복하지 않도록 디바운스 후에만 실제 검색을 건다.
    searchDebounceRef.current = setTimeout(() => runSearch(value), SEARCH_DEBOUNCE_MS);
  }

  function handleSearchSubmit() {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    setShortQuerySubmitted(Array.from(query.trim()).length > 0 && Array.from(query.trim()).length < MIN_AUTO_SEARCH_LENGTH);
    runSearch(query);
  }

  function handleResetFilters() {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    requestSeqRef.current += 1;
    setQuery("");
    setSearchResults(null);
    setShortQuerySubmitted(false);
    setSearchExpanded(false);
    setFilter("all");
    setSourceId("all");
    setCategory("all");
    setPage(1);
    updateUrl("all", "all", "all");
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
        handleResetFilters();
        break;
      case "reset_subfilters":
        setSourceId("all");
        setCategory("all");
        setPage(1);
        updateUrl(filter, "all", "all");
        break;
      case "show_all":
        setFilter("all");
        setPage(1);
        updateUrl("all", sourceId, category);
        break;
      case "show_all_clean":
        setFilter("all");
        setPage(1);
        updateUrl("all", "all", "all");
        break;
      case "show_unread":
        setFilter("unread");
        setPage(1);
        updateUrl("unread", sourceId, category);
        break;
    }
  }

  return (
    <>
      <div className={`article-feed-controls${searchExpanded ? " search-expanded" : ""}`}>
        <ArticleFilterTabs current={filter} onChange={(value) => {
          setFilter(value);
          setPage(1);
          updateUrl(value, sourceId, category);
        }} />
        <div className={`article-search-shell${searchExpanded ? " search-expanded" : ""}`}>
          <ExpandableSearch value={query} onValueChange={handleQueryChange} onSubmit={handleSearchSubmit}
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
          <SourceFilterSelect sources={sources} current={sourceId} onChange={(value) => {
            setSourceId(value);
            setPage(1);
            updateUrl(filter, value, category);
          }} />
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
              onChange={(event) => {
                setPageSize(Number(event.target.value) as ArticlePageSize);
                setPage(1);
              }}
            >
              {ARTICLE_PAGE_SIZE_OPTIONS.map((size) => <option key={size} value={size}>{size}개</option>)}
            </select>
          </label>
        </div>
        <ReadAllControls onMarkAllRead={handleMarkAllRead} />
      </div>

      {!queryTooShort && isSearching && (
        <div aria-busy="true" aria-label="검색 결과를 불러오는 중">
          <p className="article-loading-notice" role="status">검색 결과를 찾고 있어요…</p>
          <ArticleListCardsSkeleton view={view} />
        </div>
      )}
      {!queryTooShort && !isSearching && pagedArticles.length > 0 && <ul className={`article-card-grid${view === "list" ? " is-list-view" : ""}`}>
        {pagedArticles.map((article, index) => (
          // 첫 썸네일 하나만 우선 로드해 LCP 후보 이미지를 먼저 받고 나머지는 브라우저가 지연 로드한다.
          <ArticleRow
            key={article.id}
            article={article}
            onRead={handleRead}
            onReadChange={handleReadChange}
            onFavoriteChange={handleFavoriteChange}
            onSelectCategory={handleCategoryChange}
            priority={index === 0 && !deferFirstThumbnail}
            thumbnailSizes={view === "list"
              ? "(max-width: 640px) 88px, 148px"
              : "(max-width: 520px) calc(100vw - 28px), (max-width: 640px) calc((100vw - 40px) / 2), (max-width: 1024px) calc((100vw - 80px) / 2), 400px"}
          />
        ))}
      </ul>}
      {!queryTooShort && !isSearching && visibleArticles.length === 0 && (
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
      {!queryTooShort && totalPages > 1 && <PaginationControls page={safePage} totalPages={totalPages} onChange={goToPage} />}
      <ScrollToTopButton />
    </>
  );
}
