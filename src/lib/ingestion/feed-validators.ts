// Only the scheduled sweep hydrates this map. Manual checks and previews must
// always read the full feed, even on long-lived server instances.
export interface FeedValidator {
  requestUrl: string;
  finalUrl: string;
  etag?: string;
  lastModified?: string;
}

let validators: Map<string, FeedValidator> | undefined;

function safeEtag(value: unknown): string | undefined {
  return typeof value === "string" && value.length <= 512 && /^(?:W\/)?"[!#-~]*"$/.test(value)
    ? value : undefined;
}

function safeLastModified(value: unknown): string | undefined {
  return typeof value === "string" && value.length <= 64 && Number.isFinite(Date.parse(value))
    ? new Date(value).toUTCString() : undefined;
}

export function hydrateFeedValidators(input: Record<string, FeedValidator>) {
  validators = new Map();
  for (const [id, entry] of Object.entries(input)) {
    if (typeof entry?.requestUrl !== "string" || typeof entry.finalUrl !== "string") continue;
    const etag = safeEtag(entry.etag);
    const lastModified = safeLastModified(entry.lastModified);
    if (etag || lastModified) validators.set(id, {
      requestUrl: entry.requestUrl, finalUrl: entry.finalUrl, etag, lastModified,
    });
  }
}

export function snapshotFeedValidators(): Record<string, FeedValidator> {
  return Object.fromEntries(validators ?? []);
}

export function getFeedValidator(sourceId: string) {
  return validators?.get(sourceId);
}

export function setFeedValidator(sourceId: string, entry: FeedValidator | undefined) {
  if (entry) validators?.set(sourceId, entry);
  else validators?.delete(sourceId);
}

export function responseValidators(headers: Headers) {
  const etag = safeEtag(headers.get("etag"));
  const lastModified = safeLastModified(headers.get("last-modified"));
  return { ...(etag && { etag }), ...(lastModified && { "last-modified": lastModified }) };
}

export function conditionalHeaders(entry?: Pick<FeedValidator, "etag" | "lastModified">): Record<string, string> {
  const etag = safeEtag(entry?.etag);
  const lastModified = safeLastModified(entry?.lastModified);
  return {
    ...(etag && { "If-None-Match": etag }),
    ...(lastModified && { "If-Modified-Since": lastModified }),
  };
}
