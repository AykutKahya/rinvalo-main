import assert from "node:assert/strict";
import { test } from "node:test";
import { applyLiveScore, mergeLiveScores } from "./live-state";
import type { MatchView } from "./data";

test("partial live failures do not erase scores and a final score cannot revert to live", () => {
  const old = { a: { status: "finished" as const, hg: 2, ag: 1 }, b: { status: "live" as const, hg: 0, ag: 0 } };
  assert.deepEqual(mergeLiveScores(old, { a: { status: "live", hg: 1, ag: 1 } }), old);
  assert.deepEqual(mergeLiveScores(old, {}), old);
  assert.equal(mergeLiveScores(old, { a: { status: "finished", hg: 3, ag: 1 } }).a.hg, 3);
});

const match: MatchView = {
  id: "test", league: "super-lig", round: 1, kickoff: "2026-11-28T18:00:00Z", home: "a", away: "b",
  venue: null, source: null, status: "scheduled", hg: null, ag: null, hit: null, exact: null,
  prediction: { fixtureId: "test", madeAt: "2026-11-28T17:00:00Z", model: "test",
    lh: 1.5, la: 1, p: [0.6, 0.2, 0.2], score: [2, 1], top: [], over25: 0.5, btts: 0.5, grid: [] },
};
test("final results grade only predictions made before kick-off", () => {
  const score = { status: "finished" as const, hg: 2, ag: 1 };
  assert.equal(applyLiveScore(match, score).exact, true);
  assert.equal(applyLiveScore({ ...match, prediction: { ...match.prediction!, madeAt: "" } }, score).hit, null);
  assert.equal(applyLiveScore({ ...match, status: "postponed" }, score).status, "postponed");
});
