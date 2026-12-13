import { createServiceClient } from "../src/lib/supabase/service";

const BUCKET = "techgotgan-maintenance";

export async function ensureMaintenanceStorage() {
  const { storage } = createServiceClient(AbortSignal.timeout(20000));
  const { data, error } = await storage.listBuckets();
  if (error) throw new Error("Could not inspect maintenance storage");
  const existing = data.find(bucket => bucket.id === BUCKET);
  if (existing) {
    if (existing.public) throw new Error("Maintenance bucket must be private");
    return;
  }
  const created = await storage.createBucket(BUCKET, {
    public: false, allowedMimeTypes: ["application/json"], fileSizeLimit: 2 * 1024 * 1024,
  });
  if (created.error) throw new Error("Could not create private maintenance storage");
}

export async function readMaintenanceJson<T>(name: string): Promise<T | null> {
  const { data, error } = await createServiceClient(AbortSignal.timeout(15000)).storage.from(BUCKET).download(name);
  if (error) {
    if ("statusCode" in error && String(error.statusCode) === "404") return null;
    throw new Error("Could not read " + name);
  }
  return JSON.parse(await data.text()) as T;
}

export async function writeMaintenanceJson(name: string, value: unknown): Promise<void> {
  const { error } = await createServiceClient(AbortSignal.timeout(20000)).storage.from(BUCKET)
    .upload(name, Buffer.from(JSON.stringify(value)), { upsert: true, contentType: "application/json", cacheControl: "0" });
  if (error) throw new Error("Could not save " + name);
}
