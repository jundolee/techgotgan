import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyRefresh(body: string, signature: string, key: string | undefined, now = Date.now()) {
  if (!key || !/^[a-f0-9]{64}$/.test(signature) || body.length > 256) return null;
  const expected = createHmac("sha256", key).update("discovery-v1\n" + body).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature, "hex"))) return null;
  try {
    const { issued, generation } = JSON.parse(body);
    if (!Number.isSafeInteger(issued) || Math.abs(now - issued) > 60000 ||
        typeof generation !== "string" || new Date(generation).toISOString() !== generation) return null;
    return generation;
  } catch { return null; }
}
