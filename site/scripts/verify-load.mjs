import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
const base="http://127.0.0.1:3100";
// Bounded local seed-only load, never the production hostname.
const jobs=Array.from({length:60},(_,i)=>i%3===0?"/lig/super-lig":i%3===1?"/en/league/premier-league":"/");
const durations=[];let errors=0;let cursor=0;
await Promise.all(Array.from({length:8},async()=>{
 while(cursor<jobs.length){
  const path=jobs[cursor++],start=performance.now();
  try{const r=await fetch(base+path,{signal:AbortSignal.timeout(15000)});await r.arrayBuffer();if(!r.ok)errors++;}
  catch{errors++;}
  durations.push(performance.now()-start);
 }
}));
durations.sort((a,b)=>a-b);
const p95=durations[Math.ceil(durations.length*.95)-1];
console.log(JSON.stringify({requests:durations.length,concurrency:8,errors,p95Ms:Math.round(p95),maxMs:Math.round(durations.at(-1))}));
assert.equal(errors,0);
assert.ok(p95<10000,"local smoke p95 < 10s");
