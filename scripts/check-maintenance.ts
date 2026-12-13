import { ensureMaintenanceStorage, readMaintenanceJson, writeMaintenanceJson } from "./maintenance-storage";
import { createServiceClient } from "../src/lib/supabase/service";

async function check() {
  await ensureMaintenanceStorage();
  const db = createServiceClient();
  const {data,error} = await db.from("sources").select("is_active,last_success_at,last_error,cron_shard");
  if (error || !data.length) throw new Error("Source check failed");
  const active = data.filter(s=>s.is_active);
  const health = {
    checkedAt:new Date().toISOString(),
    active:active.length, disabled:data.length-active.length,
    errors:active.filter(s=>s.last_error).length,
    invalidShard:active.filter(s=>!Number.isInteger(s.cron_shard)||s.cron_shard<0||s.cron_shard>=16).length,
  };
  await writeMaintenanceJson("health.json",health);
  const stored = await readMaintenanceJson<typeof health>("health.json");
  if(stored?.checkedAt !== health.checkedAt) throw new Error("Storage round trip failed");
  console.log("Maintenance storage verified", JSON.stringify(health));
  const validators = await readMaintenanceJson<Record<string,unknown>>("validators.json");
  console.log("Persisted feed validators", Object.keys(validators ?? {}).length);
}
check().catch(error=>{console.error(error.message);process.exitCode=1;});
