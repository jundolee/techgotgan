import { createHmac } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { readMaintenanceJson, writeMaintenanceJson } from "./maintenance-storage";

export async function refreshDiscovery(generation: string) {
  const key = process.env.DISCOVERY_REFRESH_SECRET;
  if (!key) throw new Error("Missing discovery refresh secret");
  const ack = await readMaintenanceJson<{generation:string}>("discovery-ack.json");
  if (ack?.generation === generation) return;
  for (const wait of [0, 2000, 6000]) {
    await delay(wait);
    const body = JSON.stringify({ issued: Date.now(), generation });
    const signature = createHmac("sha256", key).update("discovery-v1\n" + body).digest("hex");
    try {
      const result = await fetch("https://www.techgotgan.co.kr/api/internal/refresh-discovery", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(15000), body,
        headers: { "Content-Type": "application/json", "X-Discovery-Signature": signature },
      });
      if (result.ok && (await result.json()).generation === generation) {
        await writeMaintenanceJson("discovery-ack.json", { generation });
        console.log("Discovery refresh acknowledged", generation);
        return;
      }
      if (result.status === 404) {
        // The current public app has no on-demand refresh route. Its discovery
        // snapshot fetch revalidates every five minutes, so a missing optional
        // cache invalidation endpoint must not fail the ingestion workflow.
        console.warn("Discovery refresh route unavailable; the stored snapshot will refresh within five minutes");
        return;
      }
      console.warn("Refresh status", result.status);
    } catch { console.warn("Discovery refresh unavailable"); }
  }
  throw new Error("Unacknowledged discovery refresh; retry on next sweep");
}
