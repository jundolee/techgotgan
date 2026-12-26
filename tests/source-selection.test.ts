import assert from "node:assert/strict";
import { test } from "node:test";
import {
  filterSourceOptions, formatSourceStats, readPinnedSources, toggleSource,
} from "../src/lib/source-selection";

const options = [
  { id: "a", label: "A 팀", active: true },
  { id: "b", label: "B 팀", active: false },
  { id: "c", label: "C Labs", active: true },
];

test("pins survive a reload but deleted IDs and corrupt preference data are ignored", () => {
  const pinned = readPinnedSources(JSON.stringify(["c", "unknown", "c", 1]), options);
  assert.deepEqual(pinned, ["c"]);
  assert.deepEqual(readPinnedSources("bad JSON", options), []);
  assert.deepEqual(readPinnedSources('{"a":1}', options), []);
  assert.deepEqual(readPinnedSources(null, options), []);
});

test("pinned and active blogs precede archived blogs, search still includes archived sources", () => {
  const ids = (pins: string[], search = "") => filterSourceOptions(options, pins, search).map(({ id }) => id);
  assert.deepEqual(ids([]), ["a", "c", "b"]);
  assert.deepEqual(ids(["c"]), ["c", "a", "b"]);
  assert.deepEqual(ids(["b"], "팀"), ["b", "a"]);
  assert.deepEqual(ids(["b"], "  labs  "), ["c"]);
  assert.deepEqual(options.map(({ id }) => id), ["a", "b", "c"]);
});

test("toggling an archived source preserves other selected blogs", () => {
  const selection = toggleSource(["c"], "b");
  assert.equal(selection.join(","), "c,b");
  assert.deepEqual(toggleSource(selection, "c"), ["b"]);
  assert.deepEqual(toggleSource(["c"], "c"), []);
});

test("publication dates use Korea time and do not manufacture unknown dates", () => {
  assert.equal(formatSourceStats({ total: 12, week: 2, latest: "2026-12-01T15:01:00Z" }),
    "글 12개 · 최근 7일 2개 · 최근 발행 2026. 12. 2.");
  assert.equal(formatSourceStats({ total: 5, week: 0, latest: null }), "글 5개 · 최근 7일 0개");
});
