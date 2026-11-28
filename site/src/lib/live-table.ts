import { buildTable, tiebreakOf, type TableRow } from "./table";
import type { Fixture } from "./types";
import type { LiveScore } from "./live-provider";

export type TableFixture = Pick<Fixture,"id"|"league"|"round"|"kickoff"|"home"|"away"|"status"|"hg"|"ag">;
export const tableFixture = ({id,league,round,kickoff,home,away,status,hg,ag}: TableFixture): TableFixture => ({id,league,round,kickoff,home,away,status,hg,ag});
function validScore(hg: unknown, ag: unknown): boolean {
  return [hg,ag].every(n=>typeof n==="number" && Number.isInteger(n) && n>=0 && n<=99);
}
export function mergeTableFixtures(initial: TableFixture[], recent: TableFixture[], code: string, cup: boolean) {
  const map=new Map(initial.map(m=>[m.id,m]));
  for(const m of recent) {
    if(m.league!==code || (cup && m.round>8)) continue;
    const old=map.get(m.id);
    if(old?.status==="finished" && m.status!=="finished") continue;
    if(m.status==="finished" && !validScore(m.hg,m.ag)) continue;
    map.set(m.id,tableFixture(m));
  }
  return [...map.values()];
}
export function calculateLiveTable(fixtures: TableFixture[], scores: Record<string,LiveScore>, code:string, now:number): {official:TableRow[]; provisional:TableRow[]; active:string[]; provisionalCount:number; staleCount:number} {
  const teams=[...new Set(fixtures.flatMap(m=>[m.home,m.away]))];
  const base=fixtures.map(m=>({...m,venue:null,source:null}));
  const official=buildTable(base,teams,tiebreakOf(code));
  let provisionalCount=0,staleCount=0;
  const active=new Set<string>();
  const adjusted=base.map(m=>{
    const s=scores[m.id];
    const k=Date.parse(m.kickoff);
    if(m.status==="finished" || m.status==="postponed" || !s || s.status==="scheduled" || !validScore(s.hg,s.ag) || !Number.isFinite(k) || k>now || k<now-24*3600_000) return m;
    // Only current observations contribute to a provisional table; a final score awaits the normal results bot.
    const stamp=Date.parse(s.observedAt??"");
    if(s.status==="live" && (!Number.isFinite(stamp) || now-stamp>180_000 || k<now-4*3600_000)) {staleCount++;return m;}
    if(s.status==="finished" && (!Number.isFinite(stamp) || stamp<k-5*60_000)) return m;
    provisionalCount++;
    active.add(m.home);active.add(m.away);
    return {...m,status:"finished" as const,hg:s.hg,ag:s.ag};
  });
  const provisional=provisionalCount?buildTable(adjusted,teams,tiebreakOf(code)):official;
  // The last-five-results form must never count an ongoing match as a completed one.
  const form=new Map(official.map(r=>[r.team,r.form]));
  return {official,provisional:provisional.map(r=>({...r,form:form.get(r.team)??[]})),active:[...active],provisionalCount,staleCount};
}
