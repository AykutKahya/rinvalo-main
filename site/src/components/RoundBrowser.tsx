"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { MatchView } from "@/lib/data";
import { fmt } from "@/lib/format";
import { dict, type Lang } from "@/lib/i18n";
import { useFavorites } from "./favorites";
import { MatchRow } from "./MatchRow";
import { useClock,useLive,inPlayWindow } from "./useLive";
import { applyLiveScore } from "@/lib/live-state";

/**
 * Steps through a league's matchdays or a cup's stages. `labels[i]` names `rounds[i]`. A league page
 * sends only the rounds around the current one; picking another opens that round's own page.
 */
export function RoundBrowser({ matches, rounds, labels, initial, lang, weekBase, partial = false }: { matches: MatchView[]; rounds: number[]; labels: string[]; initial: number; lang: Lang; weekBase?: string; partial?: boolean }) {
  const [round, setShown] = useState(initial);
  const router = useRouter();
  const loaded = new Set(matches.map((m) => m.round));
  const setRound = (r: number) => (partial && weekBase && !loaded.has(r) ? router.push(`${weekBase}/${r}`) : setShown(r));
  const at = Math.max(rounds.indexOf(round), 0);
  const { favorites } = useFavorites();
  const t = dict(lang);
  const f = fmt(lang);
  const clock=useClock();
  const live=useLive(clock!==null && matches.some(m=>m.round===round && m.status!=="finished" && m.status!=="postponed" && inPlayWindow(m.kickoff,clock)));
  const list = matches.filter((m) => m.round === round).map(m=>applyLiveScore(m,live[m.id])).sort((a, b) => a.kickoff.localeCompare(b.kickoff));
  const byDay = new Map<string, MatchView[]>();
  for (const m of list) {
    const k = f.longDay(m.kickoff);
    byDay.set(k, [...(byDay.get(k) ?? []), m]);
  }
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 12 }}>
        <button className="btn ghost" onClick={() => setRound(rounds[Math.max(0, at - 1)])} disabled={at <= 0} aria-label={t.rounds.prev}>
          ←
        </button>
        <label style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
          <select id="round-select" value={round} onChange={(e) => setRound(Number(e.target.value))} className="chip" style={{ fontSize: 15, padding: "8px 12px" }}>
            {rounds.map((r, i) => (
              <option key={r} value={r}>
                {labels[i]}
              </option>
            ))}
          </select>
        </label>
        <button className="btn ghost" onClick={() => setRound(rounds[Math.min(rounds.length - 1, at + 1)])} disabled={at >= rounds.length - 1} aria-label={t.rounds.next}>
          →
        </button>
      </div>
      {[...byDay.entries()].map(([d, ms]) => (
        <div key={d} className="card group">
          <div className="group-head">
            <span>{d}</span>
            <span>
                  <span className="cols-p3">1 · X · 2 &nbsp;</span>
                  {t.row.pick}
                </span>
          </div>
          {ms.map((m) => (
            <MatchRow key={m.id} m={m} favorites={favorites} lang={lang} live={live[m.id]} now={clock} />
          ))}
        </div>
      ))}
      {list.length === 0 && <div className="card empty">{t.rounds.empty}</div>}
      {weekBase && list.length > 0 && (
        <Link href={`${weekBase}/${round}`} className="week-link">
          {t.rounds.page}
        </Link>
      )}
    </div>
  );
}
