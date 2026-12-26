import { ingestionCycleStart } from "../src/lib/ingestion/cron-sharding";

export function shouldPublish(previous: {generatedAt:string; fingerprint?:string} | null, fingerprint:string, now:Date, force:boolean) {
  return force || !previous || previous.fingerprint !== fingerprint ||
    !(Date.parse(previous.generatedAt) >= Date.parse(ingestionCycleStart(now)));
}
