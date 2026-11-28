import { fetchLive } from "@/lib/liveFeed";
export const dynamic = "force-dynamic";
export async function GET(){
  try{
    return Response.json(await fetchLive(),{headers:{"Cache-Control":"public, max-age=15, s-maxage=30, stale-while-revalidate=30, stale-if-error=120"}});
  }catch{
    return Response.json({error:"Live scoreboard temporarily unavailable"},{status:503,headers:{"Cache-Control":"no-store"}});
  }
}
