"use client";

import type { Lang } from "@/lib/i18n";
import type { MatchEvent } from "@/lib/live-provider";
import { useClock,useLive } from "./useLive";

const labels:Record<MatchEvent["kind"],[string,string]>={goal:["Gol","Goal"],yellow:["Sarı kart","Yellow card"],red:["Kırmızı kart","Red card"],substitution:["Oyuncu değişikliği","Substitution"],var:["VAR","VAR"],"missed-penalty":["Kaçan penaltı","Missed penalty"]};
const symbols:Record<MatchEvent["kind"],string>={goal:"●",yellow:"▮",red:"▮",substitution:"⇄",var:"VAR","missed-penalty":"×"};
const colors:Partial<Record<MatchEvent["kind"],string>>={goal:"#22a06b",yellow:"#d69e00",red:"#dc4545","missed-penalty":"#dc4545"};
export function MatchTimeline({id,kickoff,home,away,lang,status}:{id:string;kickoff:string;home:string;away:string;lang:Lang;status:string}){
  const now=useClock();
  const k=Date.parse(kickoff);
  const active=now!==null&&status!=="postponed"&&k<=now&&k>now-24*3600_000;
  const score=useLive(active)[id];
  const events=score?.events;
  if(!active||!events?.length)return null;
  const tr=lang==="tr";
  return <section className="card card-pad" aria-label={tr?"Maç olayları":"Match events"}>
    <div className="section-title" style={{margin:"0 0 10px"}}><h2>{tr?"Maç olayları":"Match events"}</h2></div>
    <p className="muted" style={{fontSize:12.5,margin:"0 0 12px"}}>{tr?"Kaynağın sunduğu olaylar · Eksik veya gecikmeli olabilir.":"Available source events · May be incomplete or delayed."}</p>
    <div style={{display:"grid",gap:0}}>
      {events.map(e=><div key={e.id} style={{display:"grid",gridTemplateColumns:"45px 25px minmax(0,1fr)",gap:8,padding:"10px 0",alignItems:"center",borderBottom:"1px solid var(--line, rgba(128,128,128,.18))"}}>
        <b className="num">{e.minute===null?"–":e.minute+(e.extra?"+"+e.extra:"")+"′"}</b>
        <span aria-hidden="true" style={{color:colors[e.kind],fontWeight:700,textAlign:"center"}}>{symbols[e.kind]}</span>
        <div style={{minWidth:0,overflowWrap:"anywhere"}}>
          <b>{e.player??labels[e.kind][tr?0:1]}</b>
          <div className="muted" style={{fontSize:12}}>
            {labels[e.kind][tr?0:1]}{e.detail==="own-goal"?(tr?" (kendi kalesine)":" (own goal)"):e.detail==="penalty"?(tr?" (penaltı)":" (penalty)"):e.detail==="second-yellow"?(tr?" (ikinci sarı)":" (second yellow)"):""}{e.side?" · "+(e.side==="home"?home:away):""}
            {e.relatedPlayer?" · "+(e.kind==="goal"?(tr?"Asist: ":"Assist: "):e.kind==="substitution"?(tr?"Diğer oyuncu: ":"Other player: "):"")+e.relatedPlayer:""}
          </div>
        </div>
      </div>)}
    </div>
    {score?.timelineLimited&&<p className="muted" style={{fontSize:12,margin:"12px 0 0"}}>{tr?"Ücretsiz kaynak en fazla 5 olay gösterir; tam maç dökümü değildir.":"The free source returns at most 5 events; this is not a full match timeline."}</p>}
  </section>;
}
