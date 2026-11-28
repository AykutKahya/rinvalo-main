import { test } from "node:test";
import assert from "node:assert/strict";
import { readLiveScores, mergeLiveScores } from "./live-state";
test("rejects invalid live payloads and scores", () => {
  assert.equal(readLiveScores([]), null);
  assert.deepEqual(readLiveScores({good:{status:"live",hg:0,ag:1},bad:{status:"live",hg:-1,ag:0}}), {good:{status:"live",hg:0,ag:1}});
});
test("delayed HTTP responses cannot roll back a newer socket update", () => {
  const old = {a:{status:"live" as const,hg:1,ag:0,observedAt:"2026-11-28T12:00:00Z"}};
  const late = {a:{status:"live" as const,hg:0,ag:0,observedAt:"2026-11-28T11:59:00Z"}};
  assert.deepEqual(mergeLiveScores(old,late),old);
  const final = {a:{status:"finished" as const,hg:2,ag:0,observedAt:"2026-11-28T11:59:00Z"}};
  assert.equal(mergeLiveScores(old,final).a.status,"finished");
});
