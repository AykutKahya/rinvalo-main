import { test } from "node:test";
import assert from "node:assert/strict";
import { parseScore, parseProgress, mergeObservation } from "./live-provider";
const now=Date.parse("2026-11-28T12:00:00Z");
test("unknown status and fake scheduled 0-0 are not live",()=>{
  assert.equal(parseScore({strStatus:"NS",intHomeScore:"0",intAwayScore:"0"},now),null);
  assert.equal(parseScore({intHomeScore:"1",intAwayScore:"0"},now),null);
  assert.equal(parseScore({strStatus:"FT",intHomeScore:null,intAwayScore:"0"},now),null);
});
test("preserve real zero and optional reported stoppage time",()=>{
  const s=parseScore({strStatus:"2H",strProgress:"90+4",intHomeScore:"0",intAwayScore:0},now)!;
  assert.equal(s.status,"live");assert.equal(s.hg,0);assert.equal(s.minute,90);assert.equal(s.extra,4);
  assert.deepEqual(parseProgress(""),{minute:null,extra:null});
  assert.deepEqual(parseProgress("HT"),{minute:null,extra:null});
});
test("final state does not regress and old observations are rejected",()=>{
  const final=parseScore({strStatus:"FT",intHomeScore:2,intAwayScore:1},now)!;
  const old=parseScore({strStatus:"2H",intHomeScore:1,intAwayScore:1},now-60000)!;
  assert.deepEqual(mergeObservation(final,old),final);
  assert.deepEqual(mergeObservation({...old,observedAt:final.observedAt},old),{...old,observedAt:final.observedAt});
});
