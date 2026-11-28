import type { MatchView } from "./data";
import type { LiveScore } from "./liveFeed";
import { mergeObservation } from "./live-provider";
import { outcomeOf, pickOf } from "./model";

export function mergeLiveScores(previous: Record<string, LiveScore>, incoming: Record<string, LiveScore>) {
  const next = { ...previous };
  for (const [id, score] of Object.entries(incoming)) {
    const old = previous[id];
    if (score.status === "scheduled" && old && old.status !== "scheduled") continue;
    if (old?.status === "finished" && score.status !== "finished") continue;
    if (score.status === "finished" && (score.hg === null || score.ag === null)) continue;
    next[id] = mergeObservation(old, score);
  }
  return next;
}

export function applyLiveScore(match: MatchView, score?: LiveScore): MatchView {
  if (!score || score.status === "scheduled" || match.status === "finished" || match.status === "postponed") return match;
  if (score.hg === null || score.ag === null) return match;
  const p = match.prediction;
  const grade = score.status === "finished" && !!p?.madeAt && Date.parse(p.madeAt) < Date.parse(match.kickoff);
  return {
    ...match, status: score.status, hg: score.hg, ag: score.ag,
    hit: grade && p ? pickOf(p.p) === outcomeOf(score.hg, score.ag) : null,
    exact: grade && p ? p.score[0] === score.hg && p.score[1] === score.ag : null,
  };
}
