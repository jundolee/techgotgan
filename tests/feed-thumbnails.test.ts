import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { backfillFeedThumbnails } from "../scripts/backfill-feed-thumbnails";
import { fetchOgImage } from "../src/lib/ingestion/fetch-og-image";

type State = Parameters<typeof backfillFeedThumbnails>[1];

function setup(count: number, write = true) {
  const pending = Array.from({ length: count }, (_, i) => ({ id: String(i), url: `https://publisher.test/${i}` }));
  const writes: { id: string; thumbnail_url: string }[] = [];
  const client = createClient("https://db.test", "mock", {
    auth: { persistSession: false },
    global: {
      async fetch(input, init) {
        const params = new URL(String(input)).searchParams;
        assert.equal(params.get("thumbnail_url"), "is.null");
        if (init?.method === "PATCH") {
          const id = params.get("id")!.slice(3);
          assert.equal(params.get("url"), `eq.https://publisher.test/${id}`);
          if (!write) return Response.json({ message: "write failed" }, { status: 400 });
          writes.push({ id, ...JSON.parse(String(init.body)) });
          return Response.json([{ id }]);
        }
        assert.equal(params.get("source.is_active"), "eq.true");
        const start = Number(params.get("offset"));
        return Response.json(pending.slice(start, start + Number(params.get("limit"))));
      },
    },
  });
  return { writes, client };
}

test("thumbnail worker caps each sweep, bounds concurrent lookups and fills only blank covers", async () => {
  const { client, writes } = setup(60);
  let peak = 0;
  let active = 0;
  const result = await backfillFeedThumbnails(client, {}, async url => {
    peak = Math.max(peak, ++active);
    await new Promise(resolve => setImmediate(resolve));
    active--;
    return url + ".jpg";
  });
  assert.equal(peak, 4);
  assert.deepEqual(result, { updated: 40, missing: 0, writeErrors: 0 });
  assert.equal(new Set(writes.map(w => w.id)).size, 40);
  for (const row of writes) assert.equal(row.thumbnail_url, `https://publisher.test/${row.id}.jpg`);
});

test("missing covers survive worker restarts with 1h and 12h backoff, then stop", async () => {
  const { client } = setup(1);
  let state: State = {};
  let attempts = 0;
  for (const hour of [0, 0.5, 1, 6, 13, 24, 48]) {
    await backfillFeedThumbnails(client, state, async () => { attempts++; return null; }, hour * 3_600_000);
    state = JSON.parse(JSON.stringify(state));
  }
  assert.equal(attempts, 3);
  assert.equal(state["0"].attempts, 3);
});

test("exhausted attempts cannot hide candidates on subsequent pages, database errors remain retryable", async () => {
  const { client } = setup(501, false);
  const state: State = Object.fromEntries(Array.from({ length: 500 }, (_, i) => [i, { attempts: 3, retryAt: 0 }]));
  state.deleted = { attempts: 1, retryAt: 0 };
  const result = await backfillFeedThumbnails(client, state, async url => url + ".jpg");
  assert.deepEqual(result, { updated: 0, missing: 0, writeErrors: 1 });
  assert.equal(state.deleted, undefined);
  assert.equal(state["500"], undefined);
  assert.equal(state["499"].attempts, 3);
});

test("thumbnail fetch rejects non-public targets", async () => {
  for (const url of ["http://127.0.0.1/", "https://localhost/", "file:///page", "https://user:pass@site.test/"]) {
    assert.equal(await fetchOgImage(url), null);
  }
});
