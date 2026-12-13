export type SourceStats = {
  total: number;
  latest: string | null;
  week: number;
};

export interface SourceOption {
  id: string;
  label: string;
  faviconUrl?: string | null;
  active?: boolean;
  stats?: SourceStats;
}

const dateFormatter = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", year: "numeric", month: "numeric", day: "numeric",
});

export function formatSourceStats(stats: SourceStats) {
  const latest = stats.latest && Number.isFinite(Date.parse(stats.latest))
    ? " · 최근 발행 " + dateFormatter.format(new Date(stats.latest)) : "";
  return "글 " + stats.total.toLocaleString("ko-KR") + "개 · 최근 7일 " + stats.week + "개" + latest;
}

export function readPinnedSources(raw: string | null, sources: SourceOption[]): string[] {
  if (!raw) return [];
  try {
    const ids: unknown = JSON.parse(raw);
    if (!Array.isArray(ids)) return [];
    const allowed = new Set(sources.map(({ id }) => id));
    return [...new Set(ids.filter((id): id is string => typeof id === "string" && allowed.has(id)))];
  } catch {
    return [];
  }
}

export function toggleSource(ids: string[], id: string) {
  return ids.includes(id) ? ids.filter((selected) => selected !== id) : [...ids, id];
}

export function filterSourceOptions(sources: SourceOption[], pinned: string[], search: string) {
  const pins = new Set(pinned);
  const query = search.toLowerCase().trim();
  const rank = (source: SourceOption) => pins.has(source.id) ? 0 : source.active === false ? 2 : 1;
  return sources.filter((source) => source.label.toLowerCase().includes(query))
    .sort((a, b) => rank(a) - rank(b));
}

export const MAX_SELECTED_SOURCES = 80;
