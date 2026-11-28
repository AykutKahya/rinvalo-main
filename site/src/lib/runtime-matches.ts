import type { MatchView } from "./data";

export type MatchSnapshot = { version: 1; updatedAt: string; matches: MatchView[] };

/** The bot publishes a small coherent fixture/prediction snapshot after its other uploads.
 * Do not download the full multi-megabyte predictions file for every live request.
 */
export async function getRuntimeMatches(): Promise<MatchSnapshot | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return null;
  try {
    const res = await fetch(`${url}/storage/v1/object/public/site/data/runtime-matches.json`, {
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 60 },
    });
    if (!res.ok) throw new Error(`Storage HTTP ${res.status}`);
    const data = await res.json() as MatchSnapshot;
    if (data.version !== 1 || !Array.isArray(data.matches) || data.matches.length === 0 || !Number.isFinite(Date.parse(data.updatedAt))
      || !data.matches.every(m => typeof m.id === "string" && Number.isFinite(Date.parse(m.kickoff)))) {
      throw new Error("Invalid runtime match snapshot");
    }
    return data;
  } catch (error) {
    console.warn("Runtime matches unavailable; using bundled data", error instanceof Error ? error.message : error);
    return null;
  }
}
