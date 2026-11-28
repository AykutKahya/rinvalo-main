import {chromium} from "playwright";
import assert from "node:assert/strict";
const root=process.env.NEXT_PUBLIC_SUPABASE_URL;
const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
assert.ok(root&&key,"Public browser configuration missing");
const response=await fetch(root+"/storage/v1/object/public/site/data/runtime-matches.json",{signal:AbortSignal.timeout(10000)});
assert.ok(response.ok,"Current fixture snapshot available");
const snapshot=await response.json();
const state=await fetch(root+"/rest/v1/rinvalo_live_feed?id=eq.1&select=scores",{headers:{apikey:key},signal:AbortSignal.timeout(10000)});
assert.ok(state.ok,"Public score read");
const [{scores}]=await state.json();
const now=Date.now();
const active=snapshot.matches.find(m=>scores[m.id]?.status==="live"&&m.status!=="finished"&&m.status!=="postponed"&&Math.abs(Date.parse(m.kickoff)-now)<4*3600000);
if(!active){
 console.log("SKIP actual match rendering: no active match at this moment");
}
const selected=active??snapshot.matches.find(m=>m.status==="scheduled");
assert.ok(selected,"Fixture available");
// Outside a live match, trigger the real subscription using a local browser-only fixture.
// No database writes and no invented score are sent to the public service.
const row={...selected,kickoff:active?selected.kickoff:new Date(now-60000).toISOString(),status:"scheduled",hg:null,ag:null};
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({timezoneId:"Europe/Istanbul"});
 let events=0,subscriptions=0,last=null;
 const sockets=new Set();
 page.on("websocket",socket=>{
  if(!socket.url().includes("/realtime/v1/websocket"))return;
  sockets.add(socket);
  socket.on("framereceived",frame=>{
   try{
    const msg=JSON.parse(String(frame.payload));
    const event=Array.isArray(msg)?msg[3]:msg.event;
    const payload=Array.isArray(msg)?msg[4]:msg.payload;
    if(event==="phx_reply"&&payload?.status==="ok"&&payload?.response?.postgres_changes?.length)subscriptions++;
    if(event==="postgres_changes"){
     const record=payload?.data?.record;
     if(record?.scores&&record?.checked_at){events++;last=record.scores[row.id]??null;}
    }
   }catch{}
  });
 });
 await page.route("**/runtime-matches.json",r=>r.fulfill({status:200,contentType:"application/json",body:JSON.stringify({version:2,updatedAt:new Date(now).toISOString(),matches:[row]})}));
 // Make HTTP fallback impossible, so a rendered real score must come from the WebSocket.
 await page.route("**/live.json",r=>r.fulfill({status:503,contentType:"application/json",body:'{"error":"isolated test outage"}'}));
 await page.goto("http://127.0.0.1:3101/",{waitUntil:"domcontentloaded"});
 await page.waitForFunction(()=>document.querySelector(".mrow")!==null,{},{timeout:20000});
 const deadline=Date.now()+100000;
 while(Date.now()<deadline&&events===0)await new Promise(r=>setTimeout(r,500));
 assert.ok(events>0,"Real Postgres Changes event delivered to Chromium");
 assert.equal(sockets.size,1,"One shared realtime connection");
 if(active&&last&&(last.status==="live"||last.status==="finished")){
  const rowNode=page.locator('.mrow[href="/mac/'+row.id+'"]');
  await rowNode.waitFor({state:"visible",timeout:10000});
  const expected=[String(last.hg),String(last.ag)];
  for(let i=0;i<40;i++){
   const goals=await rowNode.locator(".g").allTextContents();
   if(JSON.stringify(goals)===JSON.stringify(expected))break;
   await new Promise(r=>setTimeout(r,250));
  }
  assert.deepEqual(await rowNode.locator(".g").allTextContents(),expected,"Actual socket score renders without HTTP fallback");
  console.log("PASS actual Realtime score rendered for "+row.id);
 }
 console.log("PASS read-only real browser Realtime delivery; events="+events+" subscriptions="+subscriptions);
}finally{await browser.close();}
