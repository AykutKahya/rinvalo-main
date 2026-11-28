/** Provider observation; null is unknown, never an inferred score or minute. */
export type MatchEvent = { id: string; kind: "goal" | "yellow" | "red" | "substitution" | "var" | "missed-penalty"; minute: number | null; extra: number | null; side: "home" | "away" | null; player: string | null; relatedPlayer?: string | null; detail?: "own-goal" | "penalty" | "missed-penalty" | "second-yellow" };
export type LiveScore = { status: "live" | "finished" | "scheduled"; hg: number | null; ag: number | null; observedAt?: string; source?: "thesportsdb" | "fixture"; phase?: "first" | "half" | "second" | "extra" | "penalties"; minute?: number | null; extra?: number | null; events?: MatchEvent[]; eventId?: string; timelineCheckedAt?: string; timelineAttemptAt?: string; timelineLimited?: boolean };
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
  if (score.status === "finished" && old.status !== "finished" && score.hg !== null && score.ag !== null) return { ...old, ...score, minute: null, extra: null, phase: undefined };
  if (old.observedAt && (!score.observedAt || Date.parse(score.observedAt) < Date.parse(old.observedAt))) return old;
  if (score.hg === null || score.ag === null) return old;
  return score.status === "finished" ? { ...old, ...score, minute: null, extra: null, phase: undefined } : { ...old, ...score };
}

function cleanName(v: unknown): string | null {
  return typeof v === "string" && v.trim() && !/^(null|undefined|0)$/i.test(v.trim()) ? v.trim().slice(0,120) : null;
}
export function parseTimeline(body: unknown,eventId:string): MatchEvent[] | null {
  if(!body||typeof body!=="object")return null;
  const rows=(body as {timeline?:unknown}).timeline;
  // Null and empty arrays may mean no coverage rather than a genuinely eventless match.
  if(!Array.isArray(rows)||!rows.length||rows.length>100)return null;
  const out=new Map<string,MatchEvent>();
  for(const raw of rows){
    if(!raw||typeof raw!=="object")continue;
    const r=raw as Record<string,unknown>;
    if(String(r.idEvent??"")!==eventId||!/^\d{1,20}$/.test(String(r.idTimeline??"")))continue;
    const type=String(r.strTimeline??"").trim().toLowerCase();
    const detail=String(r.strTimelineDetail??"").trim().toLowerCase();
    let kind:MatchEvent["kind"]|undefined;
    let variant:MatchEvent["detail"];
    if(type==="goal"){
      if(/missed|miss/.test(detail)){kind="missed-penalty";variant="missed-penalty";}
      else if(/cancel|disallow/.test(detail))continue;
      else {kind="goal";if(/own goal/.test(detail))variant="own-goal";else if(/penalty/.test(detail))variant="penalty";}
    }else if(type==="card"){
      if(/second yellow|yellow red/.test(detail)){kind="red";variant="second-yellow";}
      else if(/red/.test(detail))kind="red";
      else if(/yellow/.test(detail))kind="yellow";
    }else if(type==="subst"||type==="substitution")kind="substitution";
    else if(type==="var")kind="var";
    if(!kind)continue;
    const side=r.strHome==="Yes"?"home":r.strHome==="No"?"away":null;
    const progress=parseProgress(typeof r.intTime==="number"?String(r.intTime):r.intTime);
    const id=String(r.idTimeline);
    out.set(id,{id,kind,...progress,side,player:cleanName(r.strPlayer),relatedPlayer:cleanName(r.strAssist),detail:variant});
  }
  return out.size?[...out.values()].sort((a,b)=>(a.minute??999)-(b.minute??999)||(a.extra??0)-(b.extra??0)||a.id.localeCompare(b.id)):null;
}
