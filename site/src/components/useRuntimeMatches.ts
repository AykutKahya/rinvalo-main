"use client";

import { useEffect, useState } from "react";
import type { MatchView } from "@/lib/data";
import type { MatchSnapshot } from "@/lib/runtime-matches";

/** Keep the original SSR rows until a complete runtime snapshot arrives. */
export function useRuntimeMatches(initial: MatchView[]): MatchView[] {
  const [snapshot, setSnapshot] = useState<MatchSnapshot | null>(null);
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    const load = async () => {
      try {
        if (document.visibilityState === "visible") {
          const res = await fetch("/runtime-matches.json", { signal: controller.signal });
          if (!res.ok) return;
          const data = await res.json() as MatchSnapshot;
          if (!stopped && data.version === 2 && Array.isArray(data.matches) && data.matches.length > 0 && Number.isFinite(Date.parse(data.updatedAt))) {
            setSnapshot(prev => prev && Date.parse(prev.updatedAt) > Date.parse(data.updatedAt) ? prev : data);
          }
        }
      } catch {
        // A temporary outage must never replace a working match list with an empty one.
      } finally {
        if (!stopped) timer = setTimeout(load, 120_000);
      }
    };
    void load();
    return () => { stopped = true; controller.abort(); clearTimeout(timer); };
  }, []);
  return snapshot?.matches ?? initial;
}
