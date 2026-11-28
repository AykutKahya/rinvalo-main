import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { SITE_FILES, REQUIRED_FILES, validateSiteSnapshot, type SiteData, type SiteSnapshot, type SiteEnvelope } from "../src/lib/site-data-format";

const data: SiteData = {};
for (const name of SITE_FILES) {
  const path = `data/${name}`;
  if (!existsSync(path) && !REQUIRED_FILES.has(name)) continue;
  data[name] = JSON.parse(readFileSync(path, "utf8"));
}
const snapshot: SiteSnapshot = { version: 1, updatedAt: new Date().toISOString(), data };
if (!validateSiteSnapshot(snapshot)) throw new Error("Refusing to publish incomplete runtime site data");
const envelope: SiteEnvelope = { version: 1, updatedAt: snapshot.updatedAt, payload: gzipSync(JSON.stringify(snapshot)).toString("base64") };
if (envelope.payload.length > 16 * 1024 * 1024) throw new Error("Runtime snapshot exceeds size budget");
writeFileSync("data/runtime-site.json", JSON.stringify(envelope) + "\n");
console.log(`Runtime site snapshot: ${envelope.payload.length} bytes encoded, ${Object.keys(data).length} sources`);
