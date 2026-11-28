/**
 * Uploads the bot's output to Supabase Storage, but only what really changed: a file whose only
 * difference is a timestamp stays as it is, so the site is not rebuilt for nothing.
 *
 *   node scripts/push-data.mjs snapshot <dir>   -> remembers data/ and the logos before the run
 *   node scripts/push-data.mjs push <dir>       -> uploads the changes; prints changed=true|false
 *
 * Needs SUPABASE_URL and RINVALO_UPLOAD_TOKEN. Writes changed=… to $GITHUB_OUTPUT when set.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [mode, dir] = process.argv.slice(2);
const ASSETS = ["crests", "leagues"];
const VOLATILE = new Set(["updatedAt", "at", "madeAt"]);
/** Hand-edited in git (manual score fixes); never uploaded. */
const GIT_ONLY = new Set(["overrides.json"]);

/** One hash over every logo file, to tell whether the archive needs uploading. */
function assetsHash() {
  const h = createHash("sha256");
  for (const sub of ASSETS) {
    const folder = join("public", sub);
    if (!existsSync(folder)) continue;
    for (const name of readdirSync(folder).sort()) h.update(`${sub}/${name}\0`).update(readFileSync(join(folder, name)));
  }
  return h.digest("hex");
}

function strip(v) {
  if (Array.isArray(v)) return v.map(strip);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).filter(([k]) => !VOLATILE.has(k)).map(([k, x]) => [k, strip(x)]));
  return v;
}

function same(name) {
  const before = join(dir, "data", name);
  if (!existsSync(before)) return false;
  // Prediction timestamps determine whether a prediction can legitimately be graded.
  if (name === "runtime-matches.json") {
    try {
      const a = JSON.parse(readFileSync(before, "utf8"));
      const b = JSON.parse(readFileSync(join("data", name), "utf8"));
      return JSON.stringify(a.matches) === JSON.stringify(b.matches);
    } catch { return false; }
  }
  try {
    return JSON.stringify(strip(JSON.parse(readFileSync(before, "utf8")))) === JSON.stringify(strip(JSON.parse(readFileSync(join("data", name), "utf8"))));
  } catch {
    return false;
  }
}

/** Record counts of the files the site can't do without; a sharp drop means a source broke. */
const COUNT = {
  "season.json": (j) => j.fixtures?.length,
  "cups.json": (j) => j.fixtures?.length,
  "predictions.json": (j) => Object.keys(j.predictions ?? {}).length,
  "stats-current.json": (j) => (Array.isArray(j) ? j.length : undefined),
  "simulation.json": (j) => Object.keys(j.leagues ?? {}).length,
};

/** Files whose record count fell by more than 10% since the run started. */
function shrunk(names) {
  const out = [];
  for (const name of names) {
    const count = COUNT[name];
    const before = join(dir, "data", name);
    if (!count || !existsSync(before)) continue;
    try {
      const was = count(JSON.parse(readFileSync(before, "utf8"))) ?? 0;
      const now = count(JSON.parse(readFileSync(join("data", name), "utf8"))) ?? 0;
      if (was >= 20 && now < was * 0.9) out.push(`${name}: ${was} → ${now}`);
    } catch {
      out.push(`${name}: okunamadı`);
    }
  }
  return out;
}

async function upload(path, body) {
  const res = await fetch(`${process.env.SUPABASE_URL}/functions/v1/upload?path=${encodeURIComponent(path)}`, {
    method: "POST",
    headers: { "x-upload-token": process.env.RINVALO_UPLOAD_TOKEN ?? "" },
    body,
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
}

if (mode === "snapshot") {
  mkdirSync(dir, { recursive: true });
  cpSync("data", join(dir, "data"), { recursive: true });
  writeFileSync(join(dir, "assets.sha"), assetsHash());
} else if (mode === "push") {
  if (!process.env.SUPABASE_URL || !process.env.RINVALO_UPLOAD_TOKEN) throw new Error("SUPABASE_URL ve RINVALO_UPLOAD_TOKEN gerekli");
  // Produce a compact coherent runtime view from the final engine output.
  execFileSync(process.execPath, ["--import", "tsx", "scripts/runtime-matches.ts"], { stdio: "inherit" });
  execFileSync(process.execPath, ["--import", "tsx", "scripts/runtime-site.ts"], { stdio: "inherit" });
  const changed = readdirSync("data").filter((n) => n.endsWith(".json") && !GIT_ONLY.has(n) && !same(n));
  // Upload the small files first and the big ones last; the site reads them as one set at build time.
  const priority = (name) => name === "runtime-site.json" ? 2 : name === "runtime-matches.json" ? 1 : 0;
  changed.sort((a, b) => priority(a) - priority(b) || readFileSync(join("data", a)).length - readFileSync(join("data", b)).length);
  // Never publish a file that lost a big part of its records; the site keeps the last good set.
  // A new season starts with short files on purpose.
  const seasonOf = (d) => { try { return JSON.parse(readFileSync(join(d, "season.json"), "utf8")).season; } catch { return null; } };
  const rolled = seasonOf(join(dir, "data")) !== seasonOf("data");
  const lost = process.env.ALLOW_SHRINK === "1" || rolled ? [] : shrunk(changed);
  if (lost.length) {
    console.error(`Yükleme durduruldu, kayıt sayısı düştü (bilerek ise ALLOW_SHRINK=1):\n  ${lost.join("\n  ")}`);
    process.exit(1);
  }
  for (const name of changed) {
    await upload(`data/${name}`, readFileSync(join("data", name)));
    console.log(`yüklendi: data/${name}`);
  }
  const logos = assetsHash() !== readFileSync(join(dir, "assets.sha"), "utf8");
  if (logos) {
    await upload("assets.tar.gz", execFileSync("tar", ["-czf", "-", "-C", "public", ...ASSETS], { maxBuffer: 256 * 1024 * 1024 }));
    console.log("yüklendi: assets.tar.gz");
  }
  // These manifests are imported by the static team/logo components.
  const assetsChanged = logos || changed.some(name => ["crests.json", "cup-teams.json", "team-names.json"].includes(name));
  const any = changed.length > 0 || logos;
  console.log(any ? "Değişiklik yüklendi." : "Yalnız zaman damgaları değişti; yükleme yok.");
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${any}\nassets_changed=${assetsChanged}\n`);
} else {
  console.error("kullanım: push-data.mjs snapshot|push <dir>");
  process.exit(2);
}
