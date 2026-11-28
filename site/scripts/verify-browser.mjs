import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const base="http://127.0.0.1:3100";
const season=JSON.parse(readFileSync("data/season.json","utf8"));
const fixture=season.fixtures.find(m=>m.league==="super-lig"&&m.status==="scheduled");
assert.ok(fixture,"Seed has a future Süper Lig fixture");
const now=Date.parse(fixture.kickoff)+30*60000;
const browser=await chromium.launch({headless:true});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function waitFor(fn,desc){
 for(let i=0;i<80;i++){if(await fn())return;await pause(150);}
 throw Error("Timeout: "+desc);
}
try{
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:"block"});
  const page=await context.newPage();
  const errors=[];
  page.on("pageerror",err=>errors.push(err.message));
  let state="draw",liveCalls=0;
  await page.clock.install({time:new Date(now)});
  await page.route("**/runtime-matches.json",route=>route.fulfill({status:503,contentType:"application/json",body:'{"error":"test outage"}'}));
  await page.route("**/live.json",route=>{
   liveCalls++;
   if(state==="outage")return route.fulfill({status:503,contentType:"application/json",body:'{"error":"test outage"}'});
   return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({[fixture.id]:{status:"live",hg:state==="goal"?2:0,ag:0,minute:30,observedAt:new Date(now+(state==="goal"?60000:0)).toISOString(),source:"thesportsdb"}})});
  });
  await page.goto(base+"/lig/super-lig#puan",{waitUntil:"domcontentloaded"});
  const panel=page.locator("#panel-puan");
  await waitFor(async()=>await panel.isVisible()&&await panel.getByRole("button",{name:"Kesinleşmiş tablo"}).isVisible(),"live table "+width);
  const row=panel.locator("tbody tr").filter({has:page.locator('a[href="/takim/'+fixture.home+'"]')});
  // Team links can vary by locale; use the exact visible home row from its team slug.
  const home=panel.locator("tbody tr").filter({has:page.locator('a[href$="/'+fixture.home+'"]')});
  assert.equal(await home.count(),1);
  const points=async()=>Number(await home.locator("td b").textContent());
  const draw=await points();
  await panel.getByRole("button",{name:"Kesinleşmiş tablo"}).click();
  assert.equal(await points(),draw-1,"confirmed table excludes provisional draw");
  await panel.getByRole("button",{name:"Canlı tablo"}).click();
  state="goal";
  await page.clock.runFor(32000);
  await waitFor(async()=>await points()===draw+2,"goal updates table");
  state="outage";
  await page.clock.runFor(32000);
  await waitFor(async()=>liveCalls>=3,"outage request");
  assert.equal(await points(),draw+2,"last good score survives outage");
  const callsBefore=liveCalls;
  await page.clock.runFor(32000);
  assert.ok(liveCalls-callsBefore<=2,"coalesced polling");
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2);
  assert.equal(overflow,false,"page must not overflow at "+width);
  assert.deepEqual(errors,[],"browser errors");
  await context.close();
  console.log("PASS "+width+"px live standings, goal, outage, confirmed table and overflow");
 }
}finally{await browser.close();}
