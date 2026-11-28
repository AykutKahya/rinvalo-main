import {test} from "node:test";
import assert from "node:assert/strict";
import {parseTimeline,mergeObservation} from "./live-provider";
import {readLiveScores} from "./live-state";
const row={idEvent:"2527839",idTimeline:"1",strTimeline:"Goal",strTimelineDetail:"Normal Goal",strHome:"Yes",strPlayer:"Mohamed Bayo",strAssist:"Afonso Sousa",intTime:"7"};
test("real timeline shape, identity, chronological order and event types",()=>{
 const events=parseTimeline({timeline:[{...row,idTimeline:"4",strTimeline:"subst",strTimelineDetail:"Substitution 1",strHome:"No",intTime:"45+2"},{...row,idTimeline:"2",strTimeline:"Card",strTimelineDetail:"Yellow Card",intTime:"13"},{...row,idTimeline:"3",strTimeline:"Card",strTimelineDetail:"Red Card",intTime:"34"},row,{...row,idEvent:"999",idTimeline:"99"},row]},"2527839")!;
 assert.deepEqual(events.map(e=>e.kind),["goal","yellow","red","substitution"]);
 assert.equal(events[0].player,"Mohamed Bayo");assert.equal(events[0].relatedPlayer,"Afonso Sousa");
 assert.equal(events[3].side,"away");assert.equal(events[3].extra,2);
});
test("missing, wrong match and unknown events cannot invent a timeline",()=>{
 assert.equal(parseTimeline({timeline:null},"1"),null);
 assert.equal(parseTimeline({timeline:[]},"1"),null);
 assert.equal(parseTimeline({timeline:[row]},"1"),null);
 assert.equal(parseTimeline({timeline:[{...row,strTimeline:"Goal",strTimelineDetail:"Goal cancelled"}]},"2527839"),null);
 assert.equal(parseTimeline({timeline:[{...row,strTimelineDetail:"Missed Penalty"}]},"2527839")?.[0].kind,"missed-penalty");
});
test("final whistle retains events and malformed events do not erase a valid score",()=>{
 const events=parseTimeline({timeline:[row]},"2527839")!;
 const live={status:"live" as const,hg:1,ag:0,events,timelineLimited:true};
 assert.deepEqual(mergeObservation(live,{status:"finished",hg:2,ag:0}).events,events);
 assert.equal(readLiveScores({match:{...live,events:[{id:"bad",kind:"goal",player:{bad:1}}]}})?.match.hg,1);
 assert.deepEqual(readLiveScores({match:{...live,events:[{id:"bad",kind:"goal",player:{bad:1}}]}})?.match.events,[]);
});
