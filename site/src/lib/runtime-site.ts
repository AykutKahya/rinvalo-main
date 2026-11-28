import { cache } from "react";
import { unstable_cache } from "next/cache";
import { gzipSync, gunzipSync } from "node:zlib";
import { runWithSiteData } from "./site-data-context";
import { REQUIRED_FILES, SITE_FILES, validateSiteSnapshot, validSiteFile, type SiteData, type SiteEnvelope, type SiteSnapshot } from "./site-data-format";

const TTL = 300_000;
const MAX_CACHE_BYTES = 1_750_000; // below Vercel's per-entry Data Cache limit, including envelope overhead
const MAX_UNCOMPRESSED = 20 * 1024 * 1024;
type Memory = { base: string; snapshot: SiteSnapshot; expires: number };
let memory: Memory | undefined;
let pending: Promise<SiteSnapshot | null> | undefined;
let pendingBase = "";

export function decodeSiteEnvelope(value: unknown): SiteSnapshot {
  const env = value as SiteEnvelope;
  if (!env || env.version !== 1 || typeof env.payload !== "string" || env.payload.length > 16 * 1024 * 1024) throw new Error("Invalid snapshot envelope");
  const snapshot: unknown = JSON.parse(gunzipSync(Buffer.from(env.payload, "base64"), { maxOutputLength: MAX_UNCOMPRESSED }).toString("utf8"));
  if (!validateSiteSnapshot(snapshot) || snapshot.updatedAt !== env.updatedAt) throw new Error("Invalid site snapshot");
  return snapshot;
}
function encode(snapshot: SiteSnapshot): SiteEnvelope {
  return { version: 1, updatedAt: snapshot.updatedAt, payload: gzipSync(JSON.stringify(snapshot)).toString("base64") };
}

async function readSource(base: string): Promise<SiteEnvelope> {
  const response = await fetch(base + "runtime-site.json", { cache: "no-store", signal: AbortSignal.timeout(12_000) });
  if (response.ok) {
    const env = await response.json() as SiteEnvelope;
    decodeSiteEnvelope(env);
    return env;
  }
  if (response.status !== 404 && response.status !== 400) throw new Error(`Snapshot HTTP ${response.status}`);
  // First release only: read existing public files until the bot publishes its first atomic snapshot.
  const data: SiteData = {};
  await Promise.all(SITE_FILES.map(async name => {
    const res = await fetch(base + name, { cache: "no-store", signal: AbortSignal.timeout(12_000) });
    if (!res.ok) {
      if (!REQUIRED_FILES.has(name) && [400, 404].includes(res.status)) return;
      throw new Error(`${name}: HTTP ${res.status}`);
    }
    const value: unknown = await res.json();
    if (!validSiteFile(name, value)) throw new Error(`Invalid ${name}`);
    data[name] = value;
  }));
  const snapshot: SiteSnapshot = { version: 1, updatedAt: (data["season.json"] as { updatedAt: string }).updatedAt, data };
  if (!validateSiteSnapshot(snapshot)) throw new Error("Incomplete bootstrap");
  return encode(snapshot);
}

const cachedEnvelope = unstable_cache(async (base: string): Promise<SiteEnvelope | null> => {
  const envelope = await readSource(base);
  const snapshot = decodeSiteEnvelope(envelope);
  memory = { base, snapshot, expires: Date.now() + TTL };
  // Larger seasons use bounded instance-local caching rather than failing a cache write.
  return envelope.payload.length <= MAX_CACHE_BYTES ? envelope : null;
}, ["rinvalo-site-data-v1"], { revalidate: 300 });

async function load(base: string): Promise<SiteSnapshot | null> {
  if (memory?.base === base && memory.expires > Date.now()) return memory.snapshot;
  if (pending && pendingBase === base) return pending;
  pendingBase = base;
  const work = (async () => {
    try {
      let envelope = await cachedEnvelope(base);
      if (!envelope && memory?.base === base && memory.expires > Date.now()) return memory.snapshot;
      if (!envelope) envelope = await readSource(base);
      const snapshot = decodeSiteEnvelope(envelope);
      // Do not replace a newer in-process version with an older CDN or Data Cache entry.
      if (memory?.base === base && Date.parse(memory.snapshot.updatedAt) > Date.parse(snapshot.updatedAt)) return memory.snapshot;
      memory = { base, snapshot, expires: Date.now() + 60_000 };
      return snapshot;
    } catch (error) {
      console.warn("Runtime site data unavailable", error instanceof Error ? error.message : error);
      return memory?.base === base ? memory.snapshot : null;
    }
  })();
  pending = work;
  try { return await work; } finally { if (pending === work) pending = undefined; }
}

export const getSiteSnapshot = cache(async (): Promise<SiteSnapshot | null> => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return null;
  return load(`${url.replace(/\/$/, "")}/storage/v1/object/public/site/data/`);
});

export async function withRuntimeSiteData<T>(render: () => T | Promise<T>): Promise<T> {
  const snapshot = await getSiteSnapshot();
  // An outage uses the last good runtime generation or the files bundled with the deployment.
  return snapshot ? runWithSiteData(snapshot.data, render) : render();
}
