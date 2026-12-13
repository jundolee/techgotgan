import { createClient } from "@supabase/supabase-js";
import { createSupabaseServiceFetch } from "../src/lib/supabase/service-key-headers";
import { kstDayStart } from "../src/lib/ingestion/cron-sharding";
import { parseFeed } from "../src/lib/ingestion/parse-feed";

const job = "1b558a08-bc38-4154-b704-be9c51d4365d";
const dev = "79eff9ab-675f-4080-a583-7e879b57eee0";
const feed = "https://medium.com/feed/jobkorea-tech";
async function main() {
  const key = process.env.SUPABASE_SECRET_KEY!;
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false }, global: { fetch: createSupabaseServiceFetch(key) },
  });
  if (process.env.MORNING_TASK === "pause-retired-devocean") {
    const result = await client.from("sources").update({is_active:false})
      .eq("id",dev).eq("site_url","https://devocean.sk.com/blog/index.do")
      .eq("feed_type","scrape").is("feed_url",null).eq("is_active",true)
      .eq("last_success_at","2026-11-29T22:16:50.802Z")
      .not("last_error","is",null).select("id").single();
    if (result.error || result.data?.id !== dev) throw new Error("Retirement guard failed");
    console.log("Paused retired DEVOCEAN");
  }
  const {data, error} = await client.from("sources").select("id,is_active,site_url,feed_url,feed_type,last_checked_at,last_success_at,last_error,cron_shard");
  if (error || !data) throw new Error("Source check failed");
  const active = data.filter(s => s.is_active);
  const today = Date.parse(kstDayStart(new Date()));
  console.log("coverage", JSON.stringify({active:active.length, disabled:data.length-active.length,
    success:active.filter(s => Date.parse(s.last_success_at)>=today).length,
    errors:active.filter(s=>s.last_error).length, unassigned:active.filter(s=>!Number.isInteger(s.cron_shard)||s.cron_shard<0||s.cron_shard>=16).length}));
  for (const s of data.filter(s => [job,dev].includes(s.id) || s.feed_url===feed)) {
    const {count,error} = await client.from("articles").select("id",{head:true,count:"exact"}).eq("source_id",s.id);
    if(error) throw new Error("Article count failed");
    console.log("source", JSON.stringify({...s,site_url:s.site_url.split("?")[0],feed_url:s.feed_url?.split("?")[0],last_error:!!s.last_error,count}));
  }
  const parsed = await parseFeed(feed);
  console.log("replacement",parsed.title,parsed.articles.length);
}
main().catch(()=>{console.error("Check failed");process.exitCode=1});
