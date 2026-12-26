import { createHmac } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { verifyRefresh } from "../src/lib/refresh-signature";

test("refresh requires a recent signature scoped to an exact generation", () => {
  const issued = Date.now();
  const generation = new Date(issued).toISOString();
  const body = JSON.stringify({ issued, generation });
  const sig = createHmac("sha256", "key").update("discovery-v1\n" + body).digest("hex");
  assert.equal(verifyRefresh(body,sig,"key"),generation);
  assert.equal(verifyRefresh(body+" ",sig,"key"),null);
  assert.equal(verifyRefresh(body,sig,"key",issued+61000),null);
  assert.equal(verifyRefresh(body,sig,undefined),null);
});
