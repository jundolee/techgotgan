import { request } from "node:https";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as cheerio from "cheerio";
import Parser from "rss-parser";
import { resolvePublicTarget } from "../src/lib/ingestion/article-content";
import { canonicalizeUrl } from "../src/lib/ingestion/dedup";
import { INGESTION_USER_AGENT } from "../src/lib/ingestion/user-agent";
import { createServiceClient } from "../src/lib/supabase/service";
import { readMaintenanceJson, writeMaintenanceJson } from "./maintenance-storage";

type History = { failures: number; days: Record<string, { attempts: number; success: number }> };
type Source = {
  id: string; site_url: string; feed_url: string; feed_type: string;
  is_active: boolean; last_success_at: string | null; last_checked_at: string; last_error: string | null;
};
type Outcome = {
  checkedAt: string;
  status: "repaired" | "manual-review" | "unchanged" | "duplicate" | "unreachable";
  matched: number;
};
type Probe = { status: number; body: string; url: string };
type Decision = Pick<Outcome, "status" | "matched"> & { feed_url?: string; feed_type?: "rss" | "atom" };
const DAY = 86_400_000;

export function needsRepair(source: Source, health: History | undefined, last: Outcome | undefined, now: number) {
  if (!source.is_active || !source.last_error || !source.feed_url || !["rss", "atom"].includes(source.feed_type)) return false;
  if (!health || health.failures < 3 || (last && now - Date.parse(last.checkedAt) < DAY)) return false;
  const lastSuccess = Date.parse(source.last_success_at ?? "");
  if (!Number.isFinite(lastSuccess) || now - lastSuccess < DAY) return false;
  const failedDays = Object.entries(health.days)
    .filter(([day, stats]) => stats.attempts > 0 && !stats.success &&
      Date.parse(day + "T23:59:59+09:00") > lastSuccess);
  return failedDays.length >= 2;
}

function trusted(raw: string, origin: string): URL | null {
  try {
    const url = new URL(raw, origin);
    if (url.origin !== origin || url.protocol !== "https:" || url.port || url.username || url.password ||
      url.hash || url.search || url.href.length > 1024) return null;
    return url;
  } catch { return null; }
}

// Re-resolve every hop, then connect to that validated address without a pooled socket.
// This request never forwards service/proxy credentials or sends cookies.
async function probe(raw: string, origin: string, hops = 0): Promise<Probe> {
  const url = trusted(raw, origin);
  if (!url || hops > 3) throw new Error("Untrusted discovery destination");
  const resolution = await resolvePublicTarget(url.href);
  if (!("target" in resolution)) throw new Error("Non-public discovery destination");
  const { address, family } = resolution.target;
  const result = await new Promise<Probe | URL>((done, fail) => {
    request(url, {
      agent: false, family, signal: AbortSignal.timeout(5000),
      lookup: (_host, _options, callback) => callback(null, address, family),
      headers: { "User-Agent": INGESTION_USER_AGENT, Accept: "application/rss+xml, application/atom+xml, text/html, */*" },
    }, async response => {
      const status = response.statusCode ?? 0;
      try {
        if ([301,302,303,307,308].includes(status) && response.headers.location) {
          done(new URL(response.headers.location, url));
          return;
        }
        const chunks: Buffer[] = [];
        let bytes = 0;
        if (status === 200) {
          for await (const chunk of response) {
            bytes += chunk.length;
            if (bytes > 2_000_000) throw new Error("Discovery document too large");
            chunks.push(chunk);
          }
        }
        done({ status, body: Buffer.concat(chunks).toString("utf8"), url: url.href });
      } catch (e) { fail(e); }
      finally { response.destroy(); }
    }).on("error", fail).end();
  });
  return result instanceof URL ? probe(result.href, origin, hops + 1) : result;
}

export async function findReplacement(
  source: Source, urls: string[], occupied: Set<string>, read = probe
): Promise<Decision> {
  const review = { status: "manual-review", matched: 0 } as const;
  const site = new URL(source.site_url);
  const origin = site.origin;
  if (!trusted(site.href, origin) || !trusted(source.feed_url, origin)) return review;
  const existing = await read(source.feed_url, origin);
  const html = /^\s*(?:<!doctype html[^>]*>\s*)?<html\b/i;
  if (![404,410].includes(existing.status) && !(existing.status === 200 && html.test(existing.body))) {
    return { status: existing.status === 200 ? "unchanged" : "unreachable", matched: 0 };
  }
  const home = await read(site.href === source.feed_url ? origin + "/" : site.href, origin);
  if (home.status !== 200 || !html.test(home.body)) return review;
  const $ = cheerio.load(home.body);
  const candidates = new Set<string>();
  for (const el of $('head link[rel~="alternate"][href]').toArray()) {
    if (!/^application\/(rss|atom)\+xml$/i.test($(el).attr("type") ?? "")) continue;
    try {
      const link = trusted(new URL($(el).attr("href")!, home.url).href, origin);
      if (link) candidates.add(link.href);
    } catch { /* ignore malformed HTML links */ }
  }
  const known = new Set(urls.map(canonicalizeUrl));
  for (const candidate of [...candidates].slice(0, 3)) {
    if (candidate === source.feed_url || candidate === existing.url) continue;
    if (occupied.has(canonicalizeUrl(candidate))) return { status: "duplicate", matched: 0 };
    const response = await read(candidate, origin);
    if (response.status !== 200 || !trusted(response.url, origin)) continue;
    if (occupied.has(canonicalizeUrl(response.url))) return { status: "duplicate", matched: 0 };
    const type = response.body.match(/^\s*(?:<\?xml[^>]*>\s*)?<(rss|feed)\b/i)?.[1].toLowerCase();
    if (!type) continue;
    if (/<!DOCTYPE|<!ENTITY/i.test(response.body)) continue;
    const parsed = await new Parser().parseString(response.body).catch(() => null);
    if (!parsed?.items.length) continue;
    const distinct = new Set<string>();
    for (const item of parsed.items) {
      if (!item.link || !item.title || new URL(item.link).origin !== origin ||
          (item.pubDate && !Number.isFinite(Date.parse(item.pubDate)))) return review;
      distinct.add(canonicalizeUrl(item.link));
    }
    const matched = [...distinct].filter(link => known.has(link)).length;
    if (matched >= 2 && matched >= distinct.size / 2) {
      return { status: "repaired", matched, feed_url: response.url, feed_type: type === "feed" ? "atom" : "rss" };
    }
  }
  return review;
}

async function main() {
  const health = await readMaintenanceJson<{ version: number; sources: Record<string, History> }>("health-history.json");
  if (!health || health.version !== 1) return;
  const reports = await readMaintenanceJson<Record<string, Outcome>>("feed-repairs.json") ?? {};
  const db = createServiceClient(AbortSignal.timeout(180_000));
  const {data, error} = await db.from("sources")
    .select("id,site_url,feed_url,feed_type,is_active,last_success_at,last_checked_at,last_error");
  if (error || data.length >= 1000) throw new Error("Could not verify complete publisher list");
  const now = Date.now();
  const eligible = data.filter(source => needsRepair(source, health.sources[source.id], reports[source.id], now));
  const occupied = new Set<string>();
  for (const source of data) {
    if (source.feed_url) occupied.add(canonicalizeUrl(source.feed_url));
  }
  let repaired = 0;
  let checked = 0;
  for (const source of eligible.slice(0, 3)) {
    if (Date.now() - now > 60_000) break;
    const articles = await db.from("articles").select("url").eq("source_id",source.id)
      .order("discovered_at", { ascending: false }).limit(100);
    if (articles.error) throw new Error("Feed identity check failed");
    const decision: Decision = await findReplacement(source, articles.data.map(row => row.url), occupied)
      .catch(() => ({ status: "unreachable", matched: 0 } as const));
    if (decision.feed_url && decision.feed_type) {
      // Preserve original failure state until the next normal ingestion succeeds.
      const result = await db.from("sources")
        .update({ feed_url: decision.feed_url, feed_type: decision.feed_type })
        .eq("id", source.id).eq("site_url", source.site_url).eq("is_active", true)
        .eq("feed_url", source.feed_url).eq("feed_type", source.feed_type)
        .eq("last_checked_at", source.last_checked_at).eq("last_success_at", source.last_success_at)
        .not("last_error", "is", null).select("id").maybeSingle();
      if (result.error) throw new Error("Feed repair write failed");
      if (!result.data) continue;
      occupied.add(canonicalizeUrl(decision.feed_url));
      repaired++;
    }
    reports[source.id] = { checkedAt: new Date().toISOString(), status: decision.status, matched: decision.matched };
    checked++;
    await writeMaintenanceJson("feed-repairs.json", reports);
  }
  console.log(JSON.stringify({event:"feed_repair", eligible:eligible.length, checked, repaired}));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => { console.error("Feed recovery could not complete"); process.exitCode = 1; });
}
