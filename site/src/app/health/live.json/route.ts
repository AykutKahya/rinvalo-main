import {evaluateLiveHealth} from "@/lib/live-health";
export const dynamic="force-dynamic";
export async function GET(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 const headers={"Cache-Control":"public, max-age=0, s-maxage=30"};
 try{
  if(!url||!key)throw Error("missing configuration");
  const res=await fetch(url+"/rest/v1/rinvalo_live_feed?id=eq.1&select=checked_at,coverage",{headers:{apikey:key},signal:AbortSignal.timeout(4000),next:{revalidate:30}});
  if(!res.ok)throw Error("unavailable");
  const rows=await res.json();
  const health=evaluateLiveHealth(rows[0]?.checked_at,rows[0]?.coverage);
  return Response.json(health,{status:health.status==="unhealthy"?503:200,headers});
 }catch{
  return Response.json({status:"unhealthy",reasons:["central_unreachable"]},{status:503,headers:{"Cache-Control":"no-store"}});
 }
}
