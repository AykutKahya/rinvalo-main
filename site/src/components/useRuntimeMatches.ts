"use client";

import { useSyncExternalStore } from "react";
import type { MatchView } from "@/lib/data";
import type { MatchSnapshot } from "@/lib/runtime-matches";

let snapshot: MatchSnapshot | null=null;
let timer: ReturnType<typeof setTimeout>|undefined;
let pending:Promise<void>|undefined;
let controller:AbortController|undefined;
let generation=0;
const listeners=new Set<()=>void>();
const visible=()=>listeners.size>0 && document.visibilityState==="visible";
function stop(){
  generation++;
  if(timer) clearTimeout(timer);
  timer=undefined;
  controller?.abort();
  controller=undefined;
  pending=undefined;
}
function schedule(){
  if(timer) clearTimeout(timer);
  timer=undefined;
  if(visible()) timer=setTimeout(()=>{void load();},120_000);
}
async function load(){
  if(!visible()||pending) return;
  const current=generation;
  const abort=new AbortController();
  controller=abort;
  const work=(async()=>{
    try{
      const res=await fetch("/runtime-matches.json",{signal:AbortSignal.any([abort.signal,AbortSignal.timeout(15_000)])});
      if(!res.ok)return;
      const data=await res.json() as MatchSnapshot;
      if(current!==generation||!visible())return;
      if(data.version===2&&Array.isArray(data.matches)&&data.matches.length>0&&Number.isFinite(Date.parse(data.updatedAt))&&(!snapshot||Date.parse(data.updatedAt)>Date.parse(snapshot.updatedAt))){
        snapshot=data;
        listeners.forEach(fn=>fn());
      }
    }catch{/* retain last coherent snapshot */}
  })();
  pending=work;
  try{await work;}finally{if(pending===work){pending=undefined;controller=undefined;schedule();}}
}
function visibility(){if(visible())void load();else stop();}
function subscribe(fn:()=>void){
  listeners.add(fn);
  if(listeners.size===1){document.addEventListener("visibilitychange",visibility);visibility();}
  return()=>{listeners.delete(fn);if(!listeners.size){document.removeEventListener("visibilitychange",visibility);stop();}};
}
const getSnapshot=()=>snapshot;
const getServerSnapshot=()=>null;
export function useRuntimeMatches(initial:MatchView[]):MatchView[]{
  const data=useSyncExternalStore(subscribe,getSnapshot,getServerSnapshot);
  return data?.matches??initial;
}
