"use client";

import { useMemo,useState } from "react";
import { StandingsTable } from "./StandingsTable";
import { useClock,useLive,inPlayWindow } from "./useLive";
import { useRuntimeMatches } from "./useRuntimeMatches";
import { calculateLiveTable,mergeTableFixtures,type TableFixture } from "@/lib/live-table";
import type { Lang } from "@/lib/i18n";

export function LiveStandings({fixtures,code,cup=false,zones,lang}:{fixtures:TableFixture[];code:string;cup?:boolean;zones:{europe:number;relegation:number};lang:Lang}) {
  const now=useClock();
  const recent=useRuntimeMatches([]);
  const all=useMemo(()=>mergeTableFixtures(fixtures,recent,code,cup),[fixtures,recent,code,cup]);
  const active=now!==null && all.some(m=>m.status!=="finished" && m.status!=="postponed" && (inPlayWindow(m.kickoff,now)|| (Date.parse(m.kickoff)<=now && Date.parse(m.kickoff)>now-24*3600_000)));
  const live=useLive(active);
  const [officialOnly,setOfficialOnly]=useState(false);
  const table=useMemo(()=>calculateLiveTable(all,live,code,now??0),[all,live,code,now]);
  const projected=table.provisionalCount>0&&!officialOnly;
  return <>
    {(table.provisionalCount>0||table.staleCount>0)&&<div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
      <span className="muted" style={{fontSize:12.5}} role="status">{table.provisionalCount>0?(lang==="tr"?"Geçici canlı puan durumu · "+table.provisionalCount+" maç":"Provisional live standings · "+table.provisionalCount+" matches"):""}{table.staleCount>0?(lang==="tr"?" · Bazı canlı skorlar güncel değil":" · Some live scores are stale"):""}</span>
      {table.provisionalCount>0&&<button type="button" className="chip" aria-pressed={officialOnly} onClick={()=>setOfficialOnly(v=>!v)}>{officialOnly?(lang==="tr"?"Canlı tablo":"Live table"):(lang==="tr"?"Kesinleşmiş tablo":"Confirmed table")}</button>}
    </div>}
    <StandingsTable rows={projected?table.provisional:table.official} zones={zones} lang={lang} highlight={projected?table.active:[]} />
  </>;
}
