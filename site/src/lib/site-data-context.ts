import { AsyncLocalStorage } from "node:async_hooks";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SiteData, SiteFile } from "./site-data-format";

type Context = { data: SiteData; memo: Map<unknown, unknown> };
const scope = new AsyncLocalStorage<Context>();

// Request isolation: never mutate a process-global fixture or prediction map.
export function runWithSiteData<T>(data: SiteData, render: () => T): T {
  return scope.run({ data, memo: new Map() }, render);
}
export function readSiteJson<T>(name: string, fallback: T): T {
  const ctx = scope.getStore();
  if (ctx && Object.hasOwn(ctx.data, name)) return ctx.data[name as SiteFile] as T;
  let text: string;
  try { text = readFileSync(join(process.cwd(), "data", name), "utf8"); }
  catch { return fallback; }
  try { return JSON.parse(text) as T; }
  catch (err) { throw new Error(`data/${name} bozuk: ${(err as Error).message}`); }
}

// Keep CLI/build behavior unchanged; each runtime render gets its own derived values.
export function cacheSiteValue<T>(load: () => T): () => T {
  let value: T | undefined, done = false;
  const key = {};
  return () => {
    const ctx = scope.getStore();
    if (ctx) {
      if (!ctx.memo.has(key)) ctx.memo.set(key, load());
      return ctx.memo.get(key) as T;
    }
    if (!done) { value = load(); done = true; }
    return value as T;
  };
}
