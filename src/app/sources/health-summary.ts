import { z } from "zod";
import type { Source } from "@/lib/data/sources";

const count = z.int().nonnegative();
const day = z.object({ attempts: count, success: count, inserted: count });
export const healthSchema = z.object({
  version: z.literal(1),
  sources: z.record(z.string(), z.object({
    failures: count, empty: count, lastFailure: z.string().optional(), lastRecovery: z.string().optional(),
    lastError: z.string().optional(), feedHash: z.string().optional(), days: z.record(z.string(), day),
  })),
});
const repairLabels = {
  repaired: "피드 주소 변경", "manual-review": "주소 점검 필요", unchanged: "기존 피드 유지",
  duplicate: "중복 피드 후보", unreachable: "피드 접근 실패",
};
export const repairsSchema = z.record(z.string(), z.object({
  checkedAt: z.string(), status: z.enum(["repaired", "manual-review", "unchanged", "duplicate", "unreachable"]),
}));
type History = z.infer<typeof healthSchema>;
type Repairs = z.infer<typeof repairsSchema>;
type HealthSource = Pick<Source, "id" | "title" | "site_url" | "is_active" | "feed_url" | "last_checked_at" | "last_success_at" | "last_error">;
const DAY = 86400000;
const kstDay = (time: number) => new Date(time + 9 * 3600000).toISOString().slice(0, 10);

function rate(days: Record<string, z.infer<typeof day>>, from: string, until: string) {
  let attempts = 0;
  let success = 0;
  for (const [key, data] of Object.entries(days)) {
    if (key < from || key > until) continue;
    attempts += data.attempts;
    success += data.success;
  }
  return attempts ? Math.round(1000 * success / attempts) / 10 + "% (" + success + "/" + attempts + ")" : "—";
}

const severity = { "장애": 0, "주의": 1, "장기 미발행": 2, "확인 전": 3, "정상": 4, "일시 중지": 5 };
export function healthRows(
  sources: HealthSource[],
  history: History | null,
  repairs: Repairs | null,
  publications: Record<string, { week: number; latest: string | null }> | undefined,
  now: number,
) {
  const today = kstDay(now);
  const groups = new Map<string, HealthSource[]>();
  function keys(source: HealthSource) {
    const hash = history?.sources[source.id]?.feedHash;
    return [source.feed_url, hash].filter((key): key is string => !!key);
  }
  for (const source of sources) {
    for (const key of keys(source)) groups.set(key, [...groups.get(key) ?? [], source]);
  }
  return sources.map((source) => {
    const entry = history?.sources[source.id];
    const repair = repairs?.[source.id];
    const stats = publications?.[source.id];
    const latest = stats?.latest;
    const silent = !!latest && Date.parse(latest) < now - 90 * DAY;
    const duplicates = new Set(keys(source).flatMap(key => groups.get(key) ?? []));
    duplicates.delete(source);
    const empty = entry?.empty ?? 0;
    const stale = !!source.last_success_at && Date.parse(source.last_success_at) < now - 2 * DAY;
    const status = !source.is_active ? "일시 중지"
      : source.last_error ? "장애"
      : empty || duplicates.size || stale ? "주의"
      : silent ? "장기 미발행"
      : source.last_success_at ? "정상" : "확인 전";
    return {
      source, status, severity: severity[status], empty, stale, silent, latest, frequent: (stats?.week ?? 0) >= 7,
      duplicateNames: [...duplicates].map(s => s.title || s.site_url),
      today: entry?.days[today]?.inserted,
      week: rate(entry?.days ?? {}, kstDay(now - 6 * DAY), today),
      month: rate(entry?.days ?? {}, kstDay(now - 29 * DAY), today),
      lastError: source.last_error || entry?.lastError,
      lastFailure: source.last_error ? source.last_checked_at : entry?.lastFailure,
      lastRecovery: entry?.lastRecovery,
      repair: repair && { label: repairLabels[repair.status], at: repair.checkedAt },
    };
  }).sort((a,b) => a.severity - b.severity);
}
