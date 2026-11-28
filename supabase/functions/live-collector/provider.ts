/** Provider observation; null is unknown, never an inferred score or minute. */
export type MatchEvent = { id: string; kind: "goal" | "yellow" | "red" | "substitution" | "var"; minute: number | null; extra: number | null; side: "home" | "away" | null; player: string | null; relatedPlayer?: string | null };
export type LiveScore = { status: "live" | "finished" | "scheduled"; hg: number | null; ag: number | null; observedAt?: string; source?: "thesportsdb" | "fixture"; phase?: "first" | "half" | "second" | "extra" | "penalties"; minute?: number | null; extra?: number | null; events?: MatchEvent[]; eventId?: string };
export type ProviderEvent = { idEvent?: string; strHomeTeam?: string; strAwayTeam?: string; intHomeScore?: unknown; intAwayScore?: unknown; strStatus?: string | null; strProgress?: string | null; strTimestamp?: string | null; dateEvent?: string | null };
function goals(v: unknown): number | null {
  if (typeof v !== "number" && typeof v !== "string") return null;
  if (!/^\d{1,2}$/.test(String(v))) return null;
  return Number(v);
}
export function parseProgress(raw: unknown): { minute: number | null; extra: number | null } {
  const m = typeof raw === "string" ? raw.trim().match(/^(\d{1,3})(?:\+(\d{1,2}))?['’]?$/) : null;
  if (!m || Number(m[1]) > 130) return { minute: null, extra: null };
  return { minute: Number(m[1]), extra: m[2] ? Number(m[2]) : null };
}
export function parseScore(e: ProviderEvent, now: number): LiveScore | null {
  const s = String(e.strStatus ?? "").trim().toUpperCase();
  const phase = ({ "1H": "first", "HT": "half", "2H": "second", "ET": "extra", "P": "penalties" } as const)[s as "1H" | "HT" | "2H" | "ET" | "P"];
  const done = ["FT", "AET", "PEN", "MATCH FINISHED", "FINISHED", "AFTER EXTRA TIME", "AFTER PENALTIES"].includes(s);
  const active = !!phase || ["LIVE", "IN PLAY", "IN PROGRESS"].includes(s);
  // Unrecognised status and pre-kickoff 0-0 must not turn a fixture into a live match.
  if (!done && !active) return null;
  const hg = goals(e.intHomeScore), ag = goals(e.intAwayScore);
  if (hg === null || ag === null) return null;
  const progress = active ? parseProgress(e.strProgress) : { minute: null, extra: null };
  return { status: done ? "finished" : "live", hg, ag, observedAt: new Date(now).toISOString(), source: "thesportsdb", phase: done ? undefined : phase, ...progress, eventId: /^\d+$/.test(String(e.idEvent ?? "")) ? String(e.idEvent) : undefined };
}
export function mergeObservation(old: LiveScore | undefined, score: LiveScore): LiveScore {
  if (!old) return score;
  if (old.status === "finished" && score.status !== "finished") return old;
  if (old.status === "live" && score.status === "scheduled") return old;
  if (score.status === "finished" && old.status !== "finished" && score.hg !== null && score.ag !== null) return score;
  if (old.observedAt && (!score.observedAt || Date.parse(score.observedAt) < Date.parse(old.observedAt))) return old;
  if (score.hg === null || score.ag === null) return old;
  return score.status === "finished" ? { ...old, ...score, minute: null, extra: null, phase: undefined } : { ...old, ...score };
}
