import { cache } from "react";
import { unstable_cache } from "next/cache";
import { getMatch, toView, type MatchView } from "./data";
import type { Fixture, PredictionsFile, SeasonFile } from "./types";
import { lite } from "./picks";

export type MatchSnapshot = { version: 2; updatedAt: string; matches: MatchView[] };
const DAY = 86_400_000;

export function matchWindow(matches: MatchView[], now: number): MatchView[] {
  return matches.filter(m => {
    const k = Date.parse(m.kickoff);
    return k > now - 4 * DAY && k < now + 14 * DAY;
  });
}

export function listSnapshot(snapshot: MatchSnapshot): MatchSnapshot {
  return { ...snapshot, matches: snapshot.matches.map(m => {
    const row = lite(m);
    if (row.prediction && m.prediction) row.prediction.madeAt = m.prediction.madeAt;
    return row;
  }) };
}

function valid(data: MatchSnapshot) {
  return data.version === 2 && Number.isFinite(Date.parse(data.updatedAt))
    && Array.isArray(data.matches) && data.matches.length > 0
    && data.matches.every(m => typeof m.id === "string" && Number.isFinite(Date.parse(m.kickoff))
      && typeof m.home === "string" && typeof m.away === "string" && typeof m.league === "string"
      && ["scheduled", "finished", "postponed", "live"].includes(m.status)
      && (!m.prediction || (m.prediction.p?.length === 3 && m.prediction.score?.length === 2 && m.prediction.grid?.length > 0)));
}

async function readJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`Storage HTTP ${response.status}`);
  return await response.json() as T;
}

// Initial transition only: reconstruct the current window from the already public files.
// The cached result is compact; the multi-megabyte predictions source is not cached by Next.
const bootstrap = unstable_cache(async (base: string): Promise<MatchSnapshot> => {
  const [season, cups, predictions] = await Promise.all([
    readJson<SeasonFile>(base + "season.json"),
    readJson<{ fixtures: Fixture[] }>(base + "cups.json"),
    readJson<PredictionsFile>(base + "predictions.json"),
  ]);
  const matches = matchWindow([...season.fixtures, ...cups.fixtures]
    .sort((a,b) => a.kickoff.localeCompare(b.kickoff)).map(f => toView(f, predictions.predictions)), Date.now());
  const snapshot: MatchSnapshot = { version: 2, updatedAt: season.updatedAt, matches };
  if (!valid(snapshot)) throw new Error("Invalid bootstrap snapshot");
  return snapshot;
}, ["rinvalo-runtime-bootstrap-v2"], { revalidate: 300 });

// Read a coherent window published by the bot. No write access or privileged credentials.
export const getRuntimeMatches = cache(async (): Promise<MatchSnapshot | null> => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return null;
  const base = `${url}/storage/v1/object/public/site/data/`;
  try {
    const response = await fetch(base + "runtime-matches.json", {
      signal: AbortSignal.timeout(8000), next: { revalidate: 60 },
    });
    if (response.status === 404 || response.status === 400) return await bootstrap(base);
    if (!response.ok) throw new Error(`Storage HTTP ${response.status}`);
    const snapshot = await response.json() as MatchSnapshot;
    if (!valid(snapshot)) throw new Error("Invalid runtime match snapshot");
    return snapshot;
  } catch (error) {
    console.warn("Runtime matches unavailable; using bundled data", error instanceof Error ? error.message : error);
    return null;
  }
});

export const getRuntimeMatch = cache(async (id: string): Promise<MatchView | undefined> => {
  const snapshot = await getRuntimeMatches();
  return snapshot?.matches.find(m => m.id === id) ?? getMatch(id);
});
