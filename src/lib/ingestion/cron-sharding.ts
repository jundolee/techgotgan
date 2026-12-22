export const CRON_SHARD_COUNT = 16;

// Source IDs never change, so every sweep assigns each source to exactly one shard.
export function sourceShard(id: string): number {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index++) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % CRON_SHARD_COUNT;
}

// A delayed retry after midnight belongs to the previous morning, until 07:15 KST.
export function ingestionCycleStart(now: Date): string {
  const start = new Date(now);
  start.setUTCHours(22, 15, 0, 0);
  if (start > now) start.setUTCDate(start.getUTCDate() - 1);
  return start.toISOString();
}

export function ingestionWindowStart(now: Date, intervalMinutes: number): string {
  if (!Number.isSafeInteger(intervalMinutes) || intervalMinutes <= 0) {
    throw new Error("Ingestion window must be a positive number of whole minutes");
  }
  const intervalMs = intervalMinutes * 60_000;
  return new Date(Math.floor(now.getTime() / intervalMs) * intervalMs).toISOString();
}

export function needsIngestion(lastSuccess: string | null, cycle: string): boolean {
  return !lastSuccess || !(Date.parse(lastSuccess) >= Date.parse(cycle));
}
