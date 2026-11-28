import {test} from "node:test";
import assert from "node:assert/strict";
import {calculateLiveTable,mergeTableFixtures,type TableFixture} from "./live-table";
const now=Date.parse("2026-11-28T13:30:00Z"), at=new Date(now).toISOString();
const a:TableFixture={id:"a-b",league:"super-lig",round:1,kickoff:"2026-11-20T12:00:00Z",home:"a",away:"b",status:"finished",hg:1,ag:0};
const b:TableFixture={...a,id:"b-a",round:2,kickoff:"2026-11-28T13:00:00Z",home:"b",away:"a",status:"scheduled",hg:null,ag:null};
test("goals provisionally change points but never confirmed standings or form",()=>{
 const draw=calculateLiveTable([a,b],{[b.id]:{status:"live",hg:0,ag:0,observedAt:at}},"super-lig",now);
 const win=calculateLiveTable([a,b],{[b.id]:{status:"live",hg:2,ag:0,observedAt:at}},"super-lig",now);
 assert.equal(draw.provisional.find(r=>r.team==="a")?.points,4);
 assert.equal(win.provisional[0].team,"b");
 assert.equal(win.official[0].points,3);
 assert.deepEqual(win.provisional.find(r=>r.team==="b")?.form,["M"]);
});
test("no double counting, postponed games or stale live scores",()=>{
 const final={...b,status:"finished" as const,hg:2,ag:0};
 const score={status:"live" as const,hg:3,ag:0,observedAt:at};
 assert.equal(calculateLiveTable([a,final],{[b.id]:score},"super-lig",now).provisionalCount,0);
 assert.equal(calculateLiveTable([a,{...b,status:"postponed"}],{[b.id]:score},"super-lig",now).provisionalCount,0);
 const stale=calculateLiveTable([a,b],{[b.id]:{...score,observedAt:new Date(now-240000).toISOString()}},"super-lig",now);
 assert.equal(stale.staleCount,1);assert.equal(stale.provisionalCount,0);
 assert.equal(mergeTableFixtures([a,final],[b],"super-lig",false)[1].status,"finished");
});
test("cup knockouts and other leagues never enter a league-phase table",()=>{
 const cup={...a,league:"ucl" as const};
 assert.equal(mergeTableFixtures([cup],[{...b,league:"ucl",round:9},b],"ucl",true).length,1);
});
