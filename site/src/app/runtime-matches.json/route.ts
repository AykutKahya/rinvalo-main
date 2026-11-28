import { getRuntimeMatches, listSnapshot } from "@/lib/runtime-matches";

export const dynamic = "force-dynamic";

export async function GET() {
  const data = await getRuntimeMatches();
  if (!data) return Response.json({ error: "Match data temporarily unavailable" }, {
    status: 503, headers: { "Cache-Control": "no-store" },
  });
  return Response.json(listSnapshot(data), {
    headers: { "Cache-Control": "public, max-age=15, s-maxage=120, stale-while-revalidate=60" },
  });
}
