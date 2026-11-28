"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { type LiveScore } from "@/lib/live-provider";
import { mergeLiveScores, readLiveScores } from "@/lib/live-state";
import { supabase } from "@/lib/supabase";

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

type Scores = Record<string, LiveScore>;
const EMPTY: Scores = {};
let scores: Scores = EMPTY;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
let channel: RealtimeChannel | undefined;
let generation = 0;
let connected = false;
let lastRealtime = 0;
let pending: Promise<void> | undefined;

function accept(value: unknown) {
  const next = readLiveScores(value);
  if (!next) return;
  const merged = mergeLiveScores(scores, next);
  if (JSON.stringify(merged) === JSON.stringify(scores)) return;
  scores = merged;
  listeners.forEach(notify => notify());
}
function visible() {
  return listeners.size > 0 && document.visibilityState === "visible";
}
function clearTimer() {
  if (timer) clearTimeout(timer);
  timer = undefined;
}
function schedule() {
  clearTimer();
  if (!visible()) return;
  // Even a connected socket has an HTTP recovery path if events are missed.
  const healthy = connected && Date.now() - lastRealtime < 150_000;
  timer = setTimeout(() => { void poll(); }, healthy ? 90_000 : 30_000);
}
async function poll() {
  if (!visible()) return;
  if (pending) return pending;
  const started = generation;
  const work = (async () => {
    try {
      const r = await fetch("/live.json", { signal: AbortSignal.timeout(15_000), cache: "no-cache" });
      if (!r.ok) throw new Error("Live feed unavailable");
      const data: unknown = await r.json();
      if (started === generation && visible()) accept(data);
    } catch { /* keep last known scores */ }
  })();
  pending = work;
  try { await work; } finally {
    if (pending === work) pending = undefined;
    if (started !== generation && visible()) void poll();
    else schedule();
  }
}
function disconnect() {
  generation++;
  clearTimer();
  connected = false;
  lastRealtime = 0;
  const old = channel;
  channel = undefined;
  if (old) void supabase()?.removeChannel(old);
}
function connect() {
  if (!visible()) return;
  const sb = supabase();
  if (sb && !channel) {
    const current = generation;
    channel = sb.channel("rinvalo-live-scoreboard-" + current)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "rinvalo_live_feed", filter: "id=eq.1" }, event => {
        if (current !== generation || !visible()) return;
        const row = event.new as { scores?: unknown; checked_at?: string };
        const stamp = Date.parse(row.checked_at ?? "");
        if (!Number.isFinite(stamp) || Date.now() - stamp > 180_000) return;
        if (readLiveScores(row.scores)) {
          lastRealtime = Date.now();
          accept(row.scores);
          schedule();
        }
      })
      .subscribe(status => {
        if (current !== generation) return;
        connected = status === "SUBSCRIBED";
        if (connected) void poll();
        else schedule();
      });
  }
  void poll();
}
function onVisibility() {
  if (visible()) connect();
  else disconnect();
}
function subscribe(notify: () => void) {
  listeners.add(notify);
  if (listeners.size === 1) {
    document.addEventListener("visibilitychange", onVisibility);
    onVisibility();
  }
  return () => {
    listeners.delete(notify);
    if (listeners.size === 0) {
      document.removeEventListener("visibilitychange", onVisibility);
      disconnect();
    }
  };
}
const inactive = () => () => {};
const getSnapshot = () => scores;
const getServerSnapshot = () => EMPTY;

// One socket and one polling loop per visible tab, shared by all live widgets.
export function useLive(active: boolean): Scores {
  return useSyncExternalStore(active ? subscribe : inactive, getSnapshot, getServerSnapshot);
}
export function inPlayWindow(kickoff: string, now: number) {
  const k = Date.parse(kickoff);
  return k < now + 5 * 60_000 && k > now - 4 * 3600_000;
}
