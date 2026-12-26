"use client";

import { useEffect, useRef, useState } from "react";
import { trackArticleSearchCompleted } from "@/lib/analytics";
import {
  FEED_CONTINUATION, FEED_PREFERENCE, FeedCounts, FeedPageCache, validFeedPage, feedParams, feedPreference, MAX_SEARCH_LENGTH,
  type FeedPage, type FeedRequest,
} from "@/lib/feed-page";

const DEBOUNCE_MS = 230;
type InFlight = { key: string; controller: AbortController; promise: Promise<FeedPage> };

function startRequest(request: FeedRequest, counts: FeedCounts, cache: FeedPageCache): InFlight {
  const key = feedParams(request);
  const hint = counts.continuation(request, cache);
  const controller = new AbortController();
  const promise = fetch("/api/feed?" + key, {
    signal: controller.signal, cache: "no-store",
    headers: hint ? { [FEED_CONTINUATION]: JSON.stringify(hint) } : {},
  })
    .then(async response => {
      if (!response.ok) throw new Error("Feed unavailable");
      const result = await response.json() as FeedPage;
      if (!controller.signal.aborted && result.total !== hint?.total) counts.remember(request, result.total);
      return result;
    });
  return { key, controller, promise };
}

function trackSearch(request: FeedRequest, total: number) {
  trackArticleSearchCompleted(request.query, total, request.category, request.sourceId !== "all");
}

export function useFeedPage(initial: FeedRequest, first: FeedPage) {
  const [cache] = useState(() => {
    const pages = new FeedPageCache();
    pages.set(feedParams(initial), first);
    return pages;
  });
  const [counts] = useState(() => {
    const values = new FeedCounts();
    values.remember(initial, first.total);
    return values;
  });
  const [feed, setFeed] = useState(first);
  const [request, setRequest] = useState(initial);
  const [query, setQuery] = useState(initial.query);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [queryTooShort, setQueryTooShort] = useState(false);
  const pending = useRef<InFlight | null>(null);
  const prefetch = useRef<InFlight | null>(null);
  const pagination = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const composing = useRef(false);
  const tracked = useRef(false);
  const totalPages = Math.max(1, Math.ceil(feed.total / request.pageSize));

  useEffect(() => {
    // Server-render the corrected rows on the first request and fix only
    // the page parameter after hydration, retaining shared-link metadata.
    const url = new URL(window.location.href);
    if (url.pathname === "/" && url.searchParams.has("page") && Number(url.searchParams.get("page")) !== initial.page) {
      if (initial.page === 1) url.searchParams.delete("page");
      else url.searchParams.set("page", String(initial.page));
      window.history.replaceState(null, "", url);
    }
    if (!tracked.current && initial.query) {
      tracked.current = true;
      trackSearch(initial, first.total);
    }
    return () => {
      clearTimeout(timer.current);
      pending.current?.controller.abort();
      prefetch.current?.controller.abort();
    };
  }, [initial, first.total]);

  // Fetch the next page only when the user scrolls close to the pagination.
  // A click during prefetch adopts that same request.
  useEffect(() => {
    const node = pagination.current;
    if (!node || loading || failed || request.page >= totalPages || typeof IntersectionObserver === "undefined") return;
    const upcoming = { ...request, page: request.page + 1 };
    const key = feedParams(upcoming);
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      if (cache.get(key) || pending.current || prefetch.current) return;
      const next = startRequest(upcoming, counts, cache);
      prefetch.current = next;
      void next.promise.then(result => {
        if (prefetch.current === next && validFeedPage(upcoming, result.total) === upcoming.page) cache.set(key, result);
      }).catch(() => {
        // The next click will fetch normally if speculative loading failed.
      }).finally(() => {
        if (prefetch.current === next) prefetch.current = null;
      });
    }, { rootMargin: "600px" });
    observer.observe(node);
    return () => {
      observer.disconnect();
      prefetch.current?.controller.abort();
      prefetch.current = null;
    };
  }, [cache, counts, failed, loading, request, totalPages]);

  function invalidatePages() {
    cache.clear();
    counts.clear();
    prefetch.current?.controller.abort();
    prefetch.current = null;
  }

  function cancel() {
    clearTimeout(timer.current);
    pending.current?.controller.abort();
    pending.current = null;
    setLoading(false);
  }

  function navigate(update: Partial<FeedRequest>, track = false) {
    cancel();
    const next = { ...request, query: query.trim(), page: 1, ...update };
    const key = feedParams(next);
    setRequest(next);
    setFailed(false);
    setQueryTooShort(false);
    if (window.location.pathname === "/") window.history.replaceState(null, "", key ? "/?" + key : "/");
    const preference = feedPreference(next);
    document.cookie = `${FEED_PREFERENCE}=${preference}; Max-Age=${preference ? 31536000 : 0}; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    const hit = cache.get(key);
    if (hit) {
      setFeed(hit);
      if (track) trackSearch(next, hit.total);
      return;
    }
    const job = prefetch.current?.key === key ? prefetch.current : startRequest(next, counts, cache);
    if (prefetch.current === job) prefetch.current = null;
    pending.current = job;
    setLoading(true);
    void job.promise.then(result => {
      if (pending.current !== job || job.controller.signal.aborted) return;
      const resolved = { ...next, page: validFeedPage(next, result.total) };
      const resolvedKey = feedParams(resolved);
      if (resolved.page !== next.page) {
        setRequest(resolved);
        if (window.location.pathname === "/") window.history.replaceState(null, "", resolvedKey ? "/?" + resolvedKey : "/");
      }
      cache.set(resolvedKey, result);
      setFeed(result);
      if (track) trackSearch(next, result.total);
    }).catch(() => {
      if (pending.current === job && !job.controller.signal.aborted) setFailed(true);
    }).finally(() => {
      if (pending.current === job) {
        pending.current = null;
        setLoading(false);
      }
    });
  }

  function changeQuery(raw: string) {
    const value = raw.slice(0, MAX_SEARCH_LENGTH);
    setQuery(value);
    cancel();
    setFailed(false);
    const trimmed = value.trim();
    const short = Array.from(trimmed).length === 1;
    setQueryTooShort(short);
    if (composing.current || short) return;
    if (!trimmed) return navigate({ query: "" });
    timer.current = setTimeout(() => navigate({ query: trimmed }, true), DEBOUNCE_MS);
  }

  function submit() {
    if (!composing.current) navigate({ query: query.trim() }, Boolean(query.trim()));
  }

  function reset() {
    setQuery("");
    navigate({ query: "", filter: "all", sourceId: "all", category: "all" });
  }

  return {
    feed, request, query, loading, failed, queryTooShort, totalPages, pagination,
    invalidatePages, navigate, reset, changeQuery, submit,
    onCompositionStart() { composing.current = true; cancel(); },
    onCompositionEnd(value: string) { composing.current = false; changeQuery(value); },
  };
}
