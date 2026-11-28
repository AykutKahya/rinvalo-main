"use client";

import { useEffect, useState } from "react";
import type { LiveScore } from "@/lib/liveFeed";
import { mergeLiveScores } from "@/lib/live-state";

export function useClock(): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 15_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

// Coalesce simultaneous requests from different live widgets in the same browser tab.
let pending: Promise<Record<string, LiveScore>> | undefined;
function loadScores() {
  if (!pending) {
    pending = fetch("/live.json", { signal: AbortSignal.timeout(15_000) })
      .then(async r => {
        if (!r.ok) throw new Error(`Live feed HTTP ${r.status}`);
        return await r.json() as Record<string, LiveScore>;
      })
      .finally(() => { pending = undefined; });
  }
  return pending;
}

export function useLive(active: boolean): Record<string, LiveScore> {
  const [scores, setScores] = useState<Record<string, LiveScore>>({});
  useEffect(() => {
    if (!active) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const incoming = await loadScores();
        if (!stop) setScores(old => mergeLiveScores(old, incoming));
      } catch {
        // Keep the last successful scores, not an empty response.
      } finally {
        if (!stop) timer = setTimeout(load, 60_000);
      }
    };
    void load();
    return () => { stop = true; clearTimeout(timer); };
  }, [active]);
  return scores;
}

export function inPlayWindow(kickoff: string, now: number) {
  const k = Date.parse(kickoff);
  return k < now + 5 * 60_000 && k > now - 3 * 3600_000;
}
