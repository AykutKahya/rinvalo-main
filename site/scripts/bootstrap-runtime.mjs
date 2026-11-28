import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const root = process.env.SUPABASE_URL;
if (!root) throw new Error("SUPABASE_URL missing");
const publicBase = root + "/storage/v1/object/public/site/data/";
const required = ["season.json", "cups.json", "predictions.json", "simulation.json", "history.json"];
const optional = ["squads.json", "market.json", "engine-backtest.json", "tracking.json", "europe.json", "prediction-history.json", "daily.json", "international.json", "ratings.json", "stats-current.json"];
const snapshots = ["runtime-matches.json", "runtime-site.json"];
if (process.argv[2] === "prepare") {
  mkdirSync("data", { recursive: true });
  for (const name of [...required, ...optional]) {
    const r = await fetch(publicBase + name, { signal: AbortSignal.timeout(30_000) });
    if (!r.ok) {
      if (optional.includes(name) && [400, 404].includes(r.status)) continue;
      throw new Error(name + ": HTTP " + r.status);
    }
    const bytes = Buffer.from(await r.arrayBuffer());
    JSON.parse(bytes.toString("utf8"));
    writeFileSync("data/" + name, bytes);
  }
  execFileSync(process.execPath, ["--import", "tsx", "scripts/runtime-matches.ts"], { stdio: "inherit" });
  execFileSync(process.execPath, ["--import", "tsx", "scripts/runtime-site.ts"], { stdio: "inherit" });
  const match = JSON.parse(readFileSync("data/runtime-matches.json", "utf8"));
  const site = JSON.parse(readFileSync("data/runtime-site.json", "utf8"));
  const decoded = JSON.parse(gunzipSync(Buffer.from(site.payload, "base64")).toString("utf8"));
  if (match.version !== 2 || !match.matches?.length || decoded.version !== 1 || !decoded.data["season.json"]?.fixtures?.length) throw new Error("Runtime data validation failed");
  console.log("Prepared " + match.matches.length + " matches and " + decoded.data["season.json"].fixtures.length + " league fixtures");
} else if (process.argv[2] === "publish") {
  const token = process.env.RINVALO_UPLOAD_TOKEN;
  if (!token || !snapshots.every(n => existsSync("data/" + n))) throw new Error("Missing upload configuration or snapshots");
  for (const name of snapshots) {
    const r = await fetch(root + "/functions/v1/upload?path=" + encodeURIComponent("data/" + name), {
      method: "POST", headers: { "x-upload-token": token }, body: readFileSync("data/" + name), signal: AbortSignal.timeout(120_000),
    });
    if (!r.ok) throw new Error(name + ": HTTP " + r.status);
    console.log("Published " + name);
  }
} else throw new Error("Use prepare or publish");
