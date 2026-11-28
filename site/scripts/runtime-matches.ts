import { writeFileSync } from "node:fs";
import { getMatches } from "../src/lib/data";
import { lite } from "../src/lib/picks";
import type { MatchSnapshot } from "../src/lib/runtime-matches";

const DAY = 86_400_000;
const now = Date.parse(process.env.RINVALO_NOW ?? new Date().toISOString());
if (!Number.isFinite(now)) throw new Error("Invalid bot time");
const matches = getMatches()
  .filter(m => Date.parse(m.kickoff) > now - 4 * DAY && Date.parse(m.kickoff) < now + 14 * DAY)
  .map(m => {
    const row = lite(m);
    if (row.prediction && m.prediction) row.prediction.madeAt = m.prediction.madeAt;
    return row;
  });
if (!matches.length) {
  console.warn("No matches in runtime window; keeping the previous snapshot.");
} else {
const snapshot: MatchSnapshot = { version: 1, updatedAt: new Date(now).toISOString(), matches };
writeFileSync("data/runtime-matches.json", JSON.stringify(snapshot) + "\n");
}
