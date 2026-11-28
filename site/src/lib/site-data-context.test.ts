import assert from "node:assert/strict";
import { test } from "node:test";
import { runWithSiteData, readSiteJson, cacheSiteValue } from "./site-data-context";
import { validateSiteSnapshot } from "./site-data-format";

test("concurrent renders never share their football data or derived values", async () => {
  const read = cacheSiteValue(() => readSiteJson("market.json", {}));
  const a = runWithSiteData({ "market.json": { x: [1, 0, 0] } }, async () => {
    await new Promise(resolve => setTimeout(resolve, 15));
    return read();
  });
  const b = runWithSiteData({ "market.json": { x: [0, 1, 0] } }, async () => read());
  assert.deepEqual(await a, { x: [1, 0, 0] });
  assert.deepEqual(await b, { x: [0, 1, 0] });
});

test("rejects incomplete and non-allowlisted snapshot sources", () => {
  const data = { "season.json": { fixtures: [{}], updatedAt: "2026-11-28T12:00:00Z" }, "cups.json": { fixtures: [] }, "predictions.json": { predictions: { a: {} } }, "simulation.json": { leagues: { a: [] } }, "history.json": { matches: [] } };
  const snap = { version: 1, updatedAt: "2026-11-28T12:00:00Z", data };
  assert.equal(validateSiteSnapshot(snap), true);
  assert.equal(validateSiteSnapshot({ ...snap, data: { ...data, "season.json": { fixtures: [] } } }), false);
  assert.equal(validateSiteSnapshot({ ...snap, data: { ...data, "users.json": [] } }), false);
});
