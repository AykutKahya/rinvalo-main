import { fetchLive } from "@/lib/liveFeed";

// Scores of games in play, fetched on request and cached at the edge for a minute. The site
// itself is not rebuilt for a goal.
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await fetchLive(), {
    headers: { "Cache-Control": "public, max-age=15, s-maxage=30, stale-while-revalidate=30" },
  });
}
