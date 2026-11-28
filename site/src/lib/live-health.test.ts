import {test} from "node:test";
import assert from "node:assert/strict";
import {evaluateLiveHealth} from "./live-health";
const now=Date.parse("2026-11-28T12:00:00Z"),c={groups:0,polled:0,successful:0,failed:0,observed:0};
test("idle periods are healthy, stale collectors are not",()=>{
 assert.equal(evaluateLiveHealth(new Date(now-30000).toISOString(),c,now).status,"healthy");
 assert.equal(evaluateLiveHealth(new Date(now-240000).toISOString(),c,now).status,"unhealthy");
});
test("provider outages and partial coverage are distinguished",()=>{
 const t=new Date(now).toISOString();
 assert.equal(evaluateLiveHealth(t,{...c,groups:2,polled:2,failed:2},now).status,"unhealthy");
 assert.equal(evaluateLiveHealth(t,{...c,groups:2,polled:2,failed:1,successful:1},now).status,"degraded");
 assert.equal(evaluateLiveHealth(t,null,now).status,"unhealthy");
});
