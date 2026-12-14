import paths from "./thumbnail-paths.json";

// Keep the server-side Next image allowlist and client eligibility in lockstep.
export function optimizableThumbnail(src: string): boolean {
  try {
    const url = new URL(src);
    if (url.protocol !== "https:" || url.port || url.username || url.password || url.search || url.hash) return false;
    if (!Object.hasOwn(paths, url.hostname)) return false;
    const prefix = paths[url.hostname as keyof typeof paths];
    return url.pathname.startsWith(prefix) && url.pathname.length > prefix.length &&
      !/\.(svg|gif)$/i.test(url.pathname);
  } catch {
    return false;
  }
}

type Connection = { saveData?: boolean; effectiveType?: string };

// Titles, excerpts and covers are separate links to the same preview. Share a
// bounded per-tab budget and don't spend it scrolling past cards on mobile.
export function makeIntentBudget() {
  const recent = new Map<string, number>();
  return (path: string, connection?: Connection, now = Date.now()) => {
    if (!/^\/articles\/[a-f0-9-]{36}$/i.test(path) ||
        connection?.saveData || ["slow-2g", "2g", "3g"].includes(connection?.effectiveType ?? "")) return false;
    for (const [id, time] of recent) {
      if (time <= now - 30_000) recent.delete(id);
    }
    if (recent.has(path) || recent.size >= 4) return false;
    recent.set(path, now);
    return true;
  };
}

// Avoid a 301 at Medium while keeping the optimizer's redirect budget at zero.
export function transformSource(src: string) {
  return src.replace(/^https:\/\/cdn-images-1\.medium\.com\/max\/(\d+)\//, "https://cdn-images-1.medium.com/v2/resize:fit:$1/");
}
