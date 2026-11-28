"use client";

import type { ReactNode } from "react";
import { dict, type Lang } from "@/lib/i18n";
import { inPlayWindow, useClock, useLive } from "./useLive";

export function LiveScoreHeader({ id, kickoff, status, lang, prediction, children }: {
  id: string; kickoff: string; status: string; lang: Lang; prediction: string | null; children: ReactNode;
}) {
  const now = useClock();
  const active = now !== null && status !== "finished" && status !== "postponed" &&
    (status === "live" || inPlayWindow(kickoff, now));
  const score = useLive(active)[id];
  if (!score || score.status === "scheduled" || score.hg === null || score.ag === null
    || status === "finished" || status === "postponed") return <>{children}</>;
  const t = dict(lang);
  return <>
    <span className="mh-label">{score.status === "finished" ? t.match.result : t.row.live}</span>
    <span className="mh-score" aria-live="polite">{score.hg}-{score.ag}</span>
    {prediction && <span className="mh-pick">{t.match.ourPick(prediction)}</span>}
  </>;
}
