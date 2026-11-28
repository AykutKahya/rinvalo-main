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

// Treat external HTTP and WebSocket payloads as untrusted data.
export function readLiveScores(value: unknown): Record<string, LiveScore> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const rows = Object.entries(value);
  if (rows.length > 2000) return null;
  const out: Record<string, LiveScore> = {};
  for (const [id, raw] of rows) {
    if (!/^[a-z0-9][a-z0-9-]{0,180}$/.test(id) || id === "constructor" || !raw || typeof raw !== "object") continue;
    const s = raw as LiveScore;
    if (!["live", "finished", "scheduled"].includes(s.status)) continue;
    const goodGoal = (n: unknown) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 99;
    if (!goodGoal(s.hg) || !goodGoal(s.ag)) continue;
    if (s.observedAt !== undefined && (typeof s.observedAt !== "string" || !Number.isFinite(Date.parse(s.observedAt)))) continue;
    if (s.minute != null && (!Number.isInteger(s.minute) || s.minute < 0 || s.minute > 130)) continue;
    out[id] = s;
  }
  return out;
}
