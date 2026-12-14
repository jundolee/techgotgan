import "server-only";
import { createServiceClient } from "@/lib/supabase/service";
import { getDiscoverySnapshot } from "@/lib/data/discovery-snapshot";
import type { Source } from "@/lib/data/sources";
import { sanitizeDiagnosticError } from "@/lib/ingestion/error-message";
import { readMaintenanceJson } from "../../../scripts/maintenance-storage";
import { healthRows, healthSchema, repairsSchema } from "./health-summary";
import styles from "./health.module.css";

const dates = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit",
});
function format(time?: string | null) {
  return time && Number.isFinite(Date.parse(time)) ? dates.format(Date.parse(time)) : "—";
}

async function todayBySource(now: number) {
  const start = new Date(now + 9 * 3600000).toISOString().slice(0, 10) + "T00:00:00+09:00";
  const counts = new Map<string, number>();
  const client = createServiceClient(AbortSignal.timeout(5000));
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await client.from("articles")
      .select("source_id").gte("discovered_at", start).lte("discovered_at", new Date(now).toISOString())
      .order("id").range(offset, offset + 499);
    if (error) return null;
    for (const { source_id: id } of data) counts.set(id, (counts.get(id) ?? 0) + 1);
    if (data.length < 500) return counts;
  }
}

// Rendered only inside SourcesPage after its server-side admin check.
// Read private monitoring objects without placing them in a shared cache.
export async function HealthDashboard({ sources }: { sources: Source[] }) {
  const now = new Date().getTime();
  const [discovered, history, repairs, snapshot] = await Promise.all([
    todayBySource(now).catch(() => null),
    readMaintenanceJson("health-history.json").then(value => healthSchema.parse(value)).catch(() => null),
    readMaintenanceJson("feed-repairs.json").then(value => repairsSchema.parse(value)).catch(() => null),
    getDiscoverySnapshot().catch(() => null),
  ]);
  const rows = healthRows(sources, history, repairs, snapshot?.sources, now);
  const active = rows.filter(row => row.source.is_active);
  const checked = active.filter(row => row.today !== undefined);
  const newCount = discovered ? [...discovered.values()].reduce((sum, n) => sum + n, 0)
    : checked.length ? checked.reduce((sum, row) => sum + (row.today ?? 0), 0) : "—";
  const issues = active.filter(row => row.severity <= 2);
  const cards = [
    ["활성 소스", active.length],
    ["현재 장애", active.filter(row => row.status === "장애").length],
    ["주의 · 장기 미발행", issues.filter(row => row.status !== "장애").length],
    [discovered ? "오늘 등록된 글" : "오늘 자동 수집한 글", newCount],
  ];
  return (
    <section className={styles.panel} aria-labelledby="health-heading">
      <h2 id="health-heading">자동 수집 현황</h2>
      <dl className={styles.cards}>
        {cards.map(([name,value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
      </dl>
      <p>오늘 기록된 활성 소스 {checked.length}곳 · 한국 시간 기준 · 성공률에는 재시도도 포함됩니다.</p>
      {!history && <p>수집 이력이 아직 없거나 불러올 수 없어요. 성공률은 이력이 쌓인 뒤 표시합니다.</p>}
      <details open={issues.length > 0}>
        <summary>소스별 점검 내역 {rows.length}곳</summary>
        <p>최근 7일에 7건 이상 발행한 곳은 추가 수집 대상입니다. 90일 넘게 새 발행이 없는 곳은 별도로 표시합니다.</p>
        <div className={styles.scroll} role="region" aria-label="소스별 수집 성공률과 최근 오류" tabIndex={0}>
          <table>
            <thead><tr><th>소스</th><th>상태</th><th>오늘 새 글</th><th>7일 성공률</th><th>30일 성공률</th><th>최근 확인</th><th>최근 오류와 복구 내역</th></tr></thead>
            <tbody>{rows.map(row => (
              <tr key={row.source.id}>
                <th scope="row"><a href={"#source-" + row.source.id}>{row.source.title || row.source.site_url}</a>
                  {row.frequent && row.source.is_active && <small>추가 수집 대상</small>}
                </th>
                <td data-warning={row.severity <= 2}>{row.status}</td>
                <td>{discovered ? discovered.get(row.source.id) ?? 0 : row.today ?? "—"}</td><td>{row.week}</td><td>{row.month}</td><td>{format(row.source.last_checked_at)}</td>
                <td>
                  {row.lastError && <span>{format(row.lastFailure)} · {sanitizeDiagnosticError(row.lastError)?.slice(0, 160)}</span>}
                  {row.lastRecovery && <span>{format(row.lastRecovery)} · 수집 복구</span>}
                  {row.repair && <span>{format(row.repair.at)} · {row.repair.label}</span>}
                  {row.empty > 0 && <span>빈 피드 {row.empty}회</span>}
                  {row.stale && <span>48시간 이상 수집 성공 기록 없음</span>}
                  {row.silent && <span>최근 발행 {row.latest?.slice(0, 10)}</span>}
                  {!!row.duplicateNames.length && <span>피드 중복 의심 · {row.duplicateNames.join(", ")}</span>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
