import Image from "next/image";
import { ArticleLink } from "./article-link";
import { UnreadToggleForm } from "./unread-toggle-form";
import { FavoriteToggleForm } from "./favorite-toggle-form";
import type { ArticleListItem } from "@/lib/data/articles";
import { getCategoryMeta, type CategoryId } from "@/lib/categories";

function formatDate(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

export function ArticleRow({ article, onRead, onReadChange, onFavoriteChange, onSelectCategory, priority = false, thumbnailSizes }: {
  article: ArticleListItem;
  onRead?: (articleId: string) => void;
  onReadChange?: (articleId: string, isRead: boolean) => void;
  onFavoriteChange?: (articleId: string, isFavorite: boolean) => void;
  onSelectCategory?: (categoryId: CategoryId) => void;
  priority?: boolean;
  thumbnailSizes: string;
}) {
  const category = article.category && article.category !== "general" ? getCategoryMeta(article.category) : null;
  const href = `/articles/${encodeURIComponent(article.id)}`;

  return (
    <li className={`article-row-item${article.is_read ? " is-read" : ""}${article.thumbnail_url ? " has-thumbnail" : " no-thumbnail"}`}>
      <div className="article-row-content">
        <div className="article-row-meta">
          <span className="article-row-source">
            {article.source?.favicon_url && (
              // eslint-disable-next-line @next/next/no-img-element -- 임의의 외부 도메인 파비콘
              <img src={article.source.favicon_url} alt="" width={16} height={16} loading="lazy" decoding="async" />
            )}
            <span>{article.source?.title ?? article.source?.site_url}</span>
          </span>
          {category && (
            <button type="button" className="article-row-category" onClick={() => onSelectCategory?.(category.id)}>
              <span className="article-row-category-tag">{category.label}</span>
            </button>
          )}
        </div>

        <div className="article-row-copy">
          <ArticleLink articleId={article.id} articleTitle={article.title} href={href}
            sourceUrl={article.url} className="article-row-link" onRead={onRead} onReadChange={onReadChange}>
            <h3>{article.title}</h3>
          </ArticleLink>
          {article.excerpt && (
            <ArticleLink articleId={article.id} articleTitle={article.title} href={href}
              sourceUrl={article.url} className="article-row-excerpt" onRead={onRead} onReadChange={onReadChange}>
              <p>{article.excerpt}</p>
            </ArticleLink>
          )}
        </div>

        {article.thumbnail_url && (
          <ArticleLink articleId={article.id} articleTitle={article.title} href={href}
            sourceUrl={article.url} className="article-row-thumb" onRead={onRead} onReadChange={onReadChange}>
            <div className="article-row-thumb-aspect">
              {isOptimizableThumbnail(article.thumbnail_url) ? (
                <Image
                  src={article.thumbnail_url}
                  alt=""
                  fill
                  sizes={thumbnailSizes}
                  quality={75}
                  loading={priority ? "eager" : "lazy"}
                  fetchPriority={priority ? "high" : "auto"}
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- 원본 외부 도메인 썸네일은 원격 최적화 허용 대상이 아님
                <img src={article.thumbnail_url} alt="" loading="lazy" decoding="async" />
              )}
            </div>
          </ArticleLink>
        )}

        <div className="article-row-footer">
          <time className="article-row-date" dateTime={article.published_at ?? undefined}>
            {formatDate(article.published_at)}
          </time>
          <div className="article-row-actions">
            {article.is_read && <UnreadToggleForm articleId={article.id} compact onReadChange={onReadChange} />}
            <FavoriteToggleForm articleId={article.id} isFavorite={article.is_favorite} compact onChange={onFavoriteChange} />
          </div>
        </div>
      </div>
    </li>
  );
}

function isOptimizableThumbnail(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    const isSupabaseThumbnail = parsed.hostname.endsWith(".supabase.co") &&
      parsed.pathname.startsWith("/storage/v1/object/public/thumbnails/");
    const isMediumThumbnail = parsed.hostname === "cdn-images-1.medium.com" &&
      parsed.pathname.startsWith("/max/");
    return isSupabaseThumbnail || isMediumThumbnail;
  } catch {
    return false;
  }
}
