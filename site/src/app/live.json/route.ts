import { fetchLive } from "@/lib/liveFeed";
export const dynamic = "force-dynamic";
export async function GET(){
  try{
    return Response.json(await fetchLive(),{headers:{"Cache-Control":"public, max-age=0, must-revalidate","Vercel-CDN-Cache-Control":"public, s-maxage=15"}});
  }catch{
    return Response.json({error:"Live scoreboard temporarily unavailable"},{status:503,headers:{"Cache-Control":"no-store"}});
  }
}
