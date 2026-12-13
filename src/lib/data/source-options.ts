import { publicEdge } from "./public-edge";
import "server-only";
import { cache } from "react";
import { getDiscoverySnapshot } from "@/lib/data/discovery-snapshot";
import { fetchUncachedFromSupabase } from "@/lib/supabase/cached-rest";
import type { Source } from "./sources";
import type { SourceOption } from "@/lib/source-selection";

export type { SourceOption } from "@/lib/source-selection";
export type PublicSourceRow = Pick<Source, "id" | "title" | "site_url" | "favicon_url" | "is_active">;

// Deduplicate within this render and expire within one minute. A pause made by a maintenance job does
// not invalidate Next's cross-request sources cache or rebuild stats immediately.
export const listPublicSourceRows = cache(() =>
  publicEdge("sources", 60, () => fetchUncachedFromSupabase<PublicSourceRow[]>("sources", {
    select: "id,title,site_url,favicon_url,is_active",
    order: "id.asc",
  })),
);

export const listSourceOptions = cache(async (): Promise<SourceOption[]> => {
  const [rows, snapshot] = await Promise.all([listPublicSourceRows(), getDiscoverySnapshot()]);
  return rows.map((row) => ({
    id: row.id,
    label: row.title?.trim() || row.site_url,
    faviconUrl: row.favicon_url,
    active: row.is_active,
    stats: snapshot?.sources[row.id],
  })).sort((a, b) => a.label.localeCompare(b.label, "ko"));
});
