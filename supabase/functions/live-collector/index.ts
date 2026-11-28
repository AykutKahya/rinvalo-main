import { createClient } from "jsr:@supabase/supabase-js@2.117.1";
import { parseScore, parseTimeline, mergeObservation, type LiveScore, type ProviderEvent } from "./provider.ts";
import { resolveTeam, normalizeName } from "./registry.ts";

const leagues: Record<string, number> = { "super-lig":4339,"premier-league":4328,"la-liga":4335,"serie-a":4332,"bundesliga":4331,"ligue-1":4334,"eredivisie":4337,"primeira-liga":4344,"championship":4329,ucl:4480,uel:4481,uecl:5071 };
const season = "2026-2027";
const MINUTE = 60_000;
const MAX_ROUNDS = 8; // free source 30/min; leave room for the existing data bot
type Fixture = { id:string; league:string; round:number; kickoff:string; home:string; away:string; status:string; hg:number|null; ag:number|null };
const json = (v:unknown, status=200) => Response.json(v,{status,headers:{"Cache-Control":"no-store"}});
const safe = (s:unknown) => typeof s === "string" ? s : "";
Deno.serve(async req => {
  if (req.method !== "POST") return json({error:"method"},405);
  const token = req.headers.get("x-rinvalo-cron") ?? "";
  if (!/^[a-f0-9-]{72}$/.test(token)) return json({error:"unauthorized"},401);
  const url = Deno.env.get("SUPABASE_URL")!, key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const db = createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const lease = crypto.randomUUID();
  const now = Date.now(), at = new Date(now).toISOString();
  const {data: claimed,error: claimError} = await db.rpc("rinvalo_claim_live_worker",{p_token:token,p_lease:lease});
  if (claimError) return json({error:"claim failed"},503);
  if (!claimed) return json({skipped:true},202);
  try {
    const res = await fetch(url+"/storage/v1/object/public/site/data/runtime-matches.json",{signal:AbortSignal.timeout(8000)});
    if (!res.ok) throw Error("fixture snapshot unavailable");
    const snapshot = await res.json();
    if (snapshot.version !== 2 || !Array.isArray(snapshot.matches) || !snapshot.matches.length) throw Error("invalid fixture snapshot");
    const matches = (snapshot.matches as Fixture[]).filter(m=>typeof m.id==="string" && !!leagues[m.league] && Number.isFinite(Date.parse(m.kickoff)));
    const {data:prev,error:readError}=await db.from("rinvalo_live_feed").select("scores,rounds,coverage").eq("id",1).single();
    if(readError) throw Error("state read failed");
    const scores:Record<string,LiveScore>={};
    const rounds:Record<string,string>={};
    const wanted=new Map<string,Fixture[]>();
    for(const m of matches) {
      const k=Date.parse(m.kickoff);
      if(k<now-24*60*MINUTE || k>now+5*MINUTE || m.status==="postponed") continue;
      const old=prev.scores?.[m.id] as LiveScore|undefined;
      if(old) scores[m.id]=old;
      if(m.status==="finished" && m.hg!==null && m.ag!==null) {
        scores[m.id]={...old,status:"finished",hg:m.hg,ag:m.ag,source:"fixture",observedAt:snapshot.updatedAt,minute:null,extra:null,phase:undefined};
        continue;
      }
      if(k<now-4*60*MINUTE || old?.status==="finished") continue;
      const group=m.league+":"+m.round;
      wanted.set(group,[...(wanted.get(group)??[]),m]);
      if(prev.rounds?.[group]) rounds[group]=prev.rounds[group];
    }
    let successful=0, failed=0, observed=0, polled=0, rateLimited=false;
    const priorBackoff=Date.parse(prev.coverage?.timelinePauseUntil??"")||0;
    let timelinePauseUntil=priorBackoff>now?new Date(priorBackoff).toISOString():null;
    const groups=[...wanted.entries()].sort((a,b)=>(Date.parse(rounds[a[0]]??"")||0)-(Date.parse(rounds[b[0]]??"")||0)).slice(0,MAX_ROUNDS);
    for(const [group,fixtures] of groups) {
      const {league,round}=fixtures[0];
      rounds[group]=at;
      polled++;
      try {
        const k=Deno.env.get("THESPORTSDB_KEY")||"123";
        const r=await fetch("https://www.thesportsdb.com/api/v1/json/"+encodeURIComponent(k)+"/eventsround.php?id="+leagues[league]+"&r="+round+"&s="+season,{signal:AbortSignal.timeout(5000)});
        if(r.status===429){failed++;rateLimited=true;timelinePauseUntil=new Date(now+30*MINUTE).toISOString();break;}
        if(!r.ok) throw Error("provider HTTP "+r.status);
        const body=await r.json();
        if(!Array.isArray(body.events)) throw Error("empty provider response");
        successful++;
        for(const e of body.events as ProviderEvent[]){
          const home=resolveTeam(safe(e.strHomeTeam)),away=resolveTeam(safe(e.strAwayTeam));
          const candidates=fixtures.filter(m=>(home===m.home || normalizeName(safe(e.strHomeTeam))===normalizeName(m.home)) && (away===m.away || normalizeName(safe(e.strAwayTeam))===normalizeName(m.away)));
          if(candidates.length!==1) continue;
          const m=candidates[0];
          // Reject mismatched fixture dates when supplied, especially rescheduled matches.
          if(e.strTimestamp && Number.isFinite(Date.parse(e.strTimestamp)) && Math.abs(Date.parse(e.strTimestamp)-Date.parse(m.kickoff))>6*60*MINUTE) continue;
          if(e.dateEvent && e.dateEvent!==m.kickoff.slice(0,10) && !e.strTimestamp) continue;
          const score=parseScore(e,Date.now());
          if(score){scores[m.id]=mergeObservation(scores[m.id],score);observed++;}
        }
      }catch{failed++;}
    }
    // Score collection stays the priority. At most one extra request every five minutes.
    // Any rate limit disables optional detail requests for 30 minutes.
    let timelinePolled=0,timelineObserved=0,timelineFailed=0;
    const candidates=Object.entries(scores).filter(([id,s])=>{
      if(!s.eventId||!/^\d+$/.test(s.eventId))return false;
      const fixture=matches.find(m=>m.id===id);
      if(!fixture||Date.parse(fixture.kickoff)<now-5*60*MINUTE)return false;
      if(s.status==="finished"&&s.timelineCheckedAt&&Date.parse(s.timelineCheckedAt)>=Date.parse(s.observedAt??""))return false;
      return now-(Date.parse(s.timelineAttemptAt??"")||0)>=15*MINUTE;
    }).sort((a,b)=>(Date.parse(a[1].timelineAttemptAt??"")||0)-(Date.parse(b[1].timelineAttemptAt??"")||0));
    const latestAttempt=Math.max(0,...Object.values(scores).map(s=>Date.parse(s.timelineAttemptAt??"")||0));
    if(!rateLimited&&!timelinePauseUntil&&failed===0&&now-latestAttempt>=5*MINUTE)for(const [id,s] of candidates.slice(0,1)){
      if(Date.now()-now>44_000)break;
      timelinePolled++;
      s.timelineAttemptAt=at;
      try{
        const k=Deno.env.get("THESPORTSDB_KEY")||"123";
        const r=await fetch("https://www.thesportsdb.com/api/v1/json/"+encodeURIComponent(k)+"/lookuptimeline.php?id="+s.eventId,{signal:AbortSignal.timeout(3500)});
        if(r.status===429){timelineFailed++;timelinePauseUntil=new Date(now+30*MINUTE).toISOString();break;}
        if(!r.ok)throw Error("timeline HTTP "+r.status);
        const events=parseTimeline(await r.json(),s.eventId!);
        if(events){scores[id]={...s,events,timelineCheckedAt:new Date().toISOString(),timelineLimited:true};timelineObserved++;}
      }catch{timelineFailed++;}
    }
    const {data:done,error}=await db.rpc("rinvalo_finish_live_worker",{p_lease:lease,p_scores:scores,p_rounds:rounds,p_coverage:{groups:wanted.size,polled,successful,failed,observed,timelinePolled,timelineObserved,timelineFailed,timelinePauseUntil},p_checked_at:at});
    if(error||!done) throw Error("publication failed");
    return json({ok:true,groups:wanted.size,successful,failed,observed,timelinePolled,timelineObserved,timelineFailed});
  }catch(e){
    console.warn("Live collector failed",e instanceof Error?e.message:"unknown");
    return json({error:"collector failed"},503);
  }finally{
    await db.rpc("rinvalo_release_live_worker",{p_lease:lease});
  }
});
