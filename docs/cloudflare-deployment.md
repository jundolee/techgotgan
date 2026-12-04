# Cloudflare Workers deployment

The public Next.js site can be built for Cloudflare Workers with the OpenNext adapter. App-in-Toss continues to use its separate Vite bundle and the existing Supabase Edge Function.

## Build and preview

Install the values from `.dev.vars.example` in a local `.dev.vars` file. Do not commit `.dev.vars`.

```bash
npm run build:cloudflare
npm run preview:cloudflare
```

`npm run smoke:cloudflare` starts a temporary local Worker, verifies the public pages and APIs against Supabase, then removes the temporary secret file and runtime state. The manual GitHub Actions workflow `Cloudflare preview smoke` performs the same check using the repository's Supabase URL and secret.

Analytics stays off in local and Preview builds. The Production deploy script sets `NEXT_PUBLIC_ANALYTICS_ENABLED=false` and `NEXT_PUBLIC_GTM_ENABLED=true` while building, so the Cloudflare Worker loads Google Tag Manager without enabling Amplitude. The GTM loader runs only on `techgotgan.co.kr` and `www.techgotgan.co.kr`; the Worker’s `workers.dev` hostname does not send analytics.

The production incremental cache uses R2. OpenNext's `deploy` command populates the configured cache before deploying. Avoid bypassing OpenNext with raw `wrangler deploy`: it skips cache population and can leave cache-dependent public routes unavailable.

If OpenNext deployment stops during remote KV cache pre-population with Cloudflare error 10048 (daily free bulk-write limit), use `npm run deploy:cloudflare:direct`. It builds with the same Production-only GTM flags and uploads the Worker and static assets directly with Wrangler, skipping cache pre-population. Afterward, verify the live routes and allow runtime requests to warm the cache; use the regular deploy command again after the KV quota resets.

## First deployment

1. Sign in to the Cloudflare account with Workers enabled.
2. Enable R2 and create the `techgotgan-opennext-cache` bucket before deploying. The Worker binds it as `NEXT_INC_CACHE_R2_BUCKET`. R2 has a monthly free allowance; usage beyond it is billed. Review the current pricing and billing setup before enabling the subscription.
3. Register a workers.dev account subdomain once. The Worker uses the `techgotgan` account subdomain and the `techgotgan` Worker name.
4. `wrangler.jsonc` contains the public Supabase URL, publishable key, and RSS proxy URL as Worker variables. Keep `ADMIN_EMAILS` unset until the owner-only source editor allowlist is intentionally configured; all server actions and the admin backfill API deny access when production admin credentials are missing.
5. Add `SUPABASE_SECRET_KEY` and `RSS_PROXY_TOKEN` as Worker secrets. Keep both server-side; do not put them in the client bundle or `wrangler.jsonc`.
6. Deploy with `npm run deploy:cloudflare` and verify `/sitemap.xml`, `/topics`, `/technologies`, and an article detail page on both the production routes and `workers.dev`. The checked-in Wrangler migration creates the SQLite Durable Objects used by the revalidation queue and tag cache.
7. The Production routes for `techgotgan.co.kr` and `www.techgotgan.co.kr` are already attached to this Worker. Do not change DNS as part of a cache-backend migration.

Production fails closed for `/sources`, its Server Actions, and the admin backfill API if neither `ADMIN_EMAILS` nor `ADMIN_PASSWORD` is configured. Set `ADMIN_EMAILS` to the comma-separated Supabase Auth email allowlist before granting access to source management. The backfill API accepts same-origin authenticated POST requests only. GitHub Actions remains responsible for scheduled ingestion and maintenance.

## Free-plan limits

- Workers Free allows 100,000 requests per day and 10 ms CPU time per request. Cloudflare applies this Free-plan limit automatically; custom CPU limits require a paid plan.
- Cloudflare's current Worker bundle limit is 64 MiB uncompressed; `wrangler deploy --dry-run` measured this build at about 18.4 MiB.
- Next.js incremental cache uses R2. OpenNext recommends R2 for applications with revalidation; KV is eventually consistent and can preserve stale entries.
- ISR revalidation uses a Durable Object queue and sharded tag cache. Workers Free includes 100,000 Durable Object requests/day, 13,000 GB-s/day, and 5 GB total SQLite storage across the account.
- R2 storage and operation limits are separate from Workers limits. Review current [R2 pricing](https://developers.cloudflare.com/r2/pricing/) and usage before enabling it.
- The Images binding uses Cloudflare's free transformations, currently limited to 5,000 unique transformations each month; new transformations are rejected after that limit rather than billed automatically.
- The OpenNext adapter warns that Next.js 16 `proxy.ts` support is experimental. The preview smoke workflow checks that `/sources` remains protected.
- The GitHub Actions preview workflow exposes `SUPABASE_SECRET_KEY` only to the smoke-test step, not dependency installation or the build.
- Production is served through the Cloudflare routes for `techgotgan.co.kr` and `www.techgotgan.co.kr`. The account's `workers.dev` hostname remains available for validation; the GTM loader is restricted to the production hostnames.
- The RSS proxy endpoint accepts only HTTPS URLs for explicitly allowlisted public blog domains and requires a bearer token. GitHub scheduled ingestion passes that token only to ingestion and summary steps.

Cloudflare documents the [Workers Free limits](https://developers.cloudflare.com/workers/platform/limits/), [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/), [R2 pricing](https://developers.cloudflare.com/r2/pricing/), [Images pricing](https://developers.cloudflare.com/images/pricing/), and [OpenNext Cloudflare adapter](https://opennext.js.org/cloudflare).
