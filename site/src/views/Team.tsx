import { connection } from "next/server";
import { withRuntimeSiteData } from "@/lib/runtime-site";
import type { Metadata } from "next";
import Link from "next/link";
import { SectionNav } from "@/components/SectionNav";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { CalendarButton } from "@/components/CalendarButton";
import { CountUp } from "@/components/CountUp";
import { SeasonChart } from "@/components/SeasonChart";
import { Crest } from "@/components/Crest";
import { crumbs, JsonLd } from "@/components/JsonLd";
import { NotifyButton } from "@/components/NotifyButton";
import { FavoriteButton } from "@/components/FavoriteButton";
import { MatchRow } from "@/components/MatchRow";
import { Paged } from "@/components/Pager";
import { ProbBar } from "@/components/ProbBar";
import { Form } from "@/components/StandingsTable";
import { accuracy, getMatches, getSimulation, leagueTable, seasonTeams } from "@/lib/data";
import { fmt } from "@/lib/format";
import { alternates, dict, paths, type Lang } from "@/lib/i18n";
import { competitionName, leagueByCode, nameLang } from "@/lib/leagues";
import { teamSeries } from "@/lib/series";
import { siteUrl } from "@/lib/site";
import { team } from "@/lib/teams";

/** Club pages render on first visit and stay cached until the next deploy; building them ahead added minutes to every deploy. */
export function teamParams() {
  return [] as { slug: string }[];
}

function renderteamMetadata(slug: string, lang: Lang): Metadata {
  const n = team(slug, lang).name;
  const t = dict(lang).team;
  return { title: t.title(n), description: t.description(n), alternates: alternates(lang, "team", `/${slug}`) };
}

function renderTeam({ slug, lang }: { slug: string; lang: Lang }) {
  const entry = seasonTeams().find((t) => t.slug === slug);
  if (!entry) notFound();
  const f = fmt(lang);
  const d = dict(lang);
  const tt = d.team;
  const path = paths(lang);
  const t = team(slug, lang);
  // Undefined for clubs we only see in a European cup.
  const league = leagueByCode(entry.league);
  const matches = getMatches().filter((m) => m.home === slug || m.away === slug);
  const table = leagueTable(entry.league);
  const pos = table.findIndex((r) => r.team === slug);
  const row = table[pos];
  const outlook = getSimulation().leagues[entry.league]?.find((r) => r.team === slug);
  const now = Date.now();
  const next = matches.find((m) => m.status === "scheduled" && Date.parse(m.kickoff) > now);
  // League and cup games come from different lists: newest first by date, not by list order.
  const played = matches.filter((m) => m.status === "finished").sort((a, b) => b.kickoff.localeCompare(a.kickoff));
  const upcoming = matches.filter((m) => m.status !== "finished").slice(0, 6);
  const record = accuracy(matches);

  return (
    <>
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "SportsTeam",
            name: t.name,
            sport: "Football",
            url: `${siteUrl}${path.teamOf(slug)}`,
            memberOf: { "@type": "SportsOrganization", name: competitionName(entry.league, lang) },
          },
          crumbs([
            ["Rinvalo", path.home],
            [competitionName(entry.league, lang), path.leagueOf(entry.league)],
            [t.name, path.teamOf(slug)],
          ]),
        ]}
      />
      <div className="card team-head reveal" style={{ "--c1": t.colors[0], "--c2": t.colors[1] } as CSSProperties}>
        <Crest slug={slug} size="lg" />
        <div style={{ flex: 1, minWidth: 200 }}>
          <h1 style={{ fontSize: "clamp(24px,4vw,32px)", fontWeight: 800 }} lang={nameLang(entry.league)}>
            {t.name}
          </h1>
          <p className="muted" style={{ margin: "2px 0 8px" }}>
            <Link href={path.leagueOf(entry.league)}>{competitionName(entry.league, lang)}</Link>
            {row ? tt.standing(pos + 1, row.points) : ""}
          </p>
          {row && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <Form form={row.form} lang={lang} />
              <small className="muted">{tt.formNote}</small>
            </span>
          )}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <FavoriteButton slug={slug} name={t.name} lang={lang} />
          <NotifyButton kind="team" id={slug} lang={lang} look="button" />
          <CalendarButton slug={slug} lang={lang} />
          {league && (
            <Link href={`${path.compare}?a=${slug}`} className="btn ghost">
              {d.compare.cta}
            </Link>
          )}
        </div>
      </div>

      {league && (
        <div className="stat-row" style={{ marginTop: 16 }}>
          <div className="card stat">
            <b>{outlook ? <CountUp value={outlook.champion} lang={lang} /> : "–"}</b>
            <span>{tt.champion}</span>
          </div>
          <div className="card stat">
            <b>{outlook ? <CountUp value={outlook.europe} lang={lang} /> : "–"}</b>
            <span>{tt.top(league.zones.europe)}</span>
          </div>
          <div className="card stat">
            <b>{outlook ? <CountUp value={outlook.relegation} lang={lang} /> : "–"}</b>
            <span>{tt.relegation}</span>
          </div>
          <div className="card stat">
            <b>{outlook ? <CountUp value={Math.round(outlook.avgPoints)} kind="int" lang={lang} /> : "–"}</b>
            <span>{tt.points}</span>
          </div>
        </div>
      )}

      <SectionNav
        label={d.secnav.label}
        items={[
          league && { id: "sezon", label: d.secnav.team.season },
          upcoming.length > 0 && { id: "fikstur", label: d.secnav.team.next },
          { id: "sonuclar", label: d.secnav.team.played },
        ].filter((x): x is { id: string; label: string } => !!x)}
      />

      <div className="match-grid">
        <div className="stack">
          {league && (
            <div id="sezon">
              <SeasonChart series={teamSeries(slug, entry.league)} lang={lang} />
            </div>
          )}
          {upcoming.length > 0 && (
            <section id="fikstur" className="card group" style={{ margin: 0 }}>
              <div className="group-head">
                <span>{tt.upcoming}</span>
                <span>
              <span className="cols-p3">1 · X · 2 &nbsp;</span>
              {d.row.pick}
            </span>
              </div>
              {upcoming.map((m) => (
                <MatchRow key={m.id} m={m} showDate lang={lang} />
              ))}
            </section>
          )}
          <section id="sonuclar" className="card group" style={{ margin: 0 }}>
            <div className="group-head">
              <span>{tt.played}</span>
              <span>{record.n > 0 ? tt.hits(record.hits, record.n) : ""}</span>
            </div>
            <Paged items={played.map((m) => <MatchRow key={m.id} m={m} showDate lang={lang} />)} per={10} lang={lang} empty={<div className="empty">{tt.none}</div>} />
          </section>
        </div>
        <aside className="stack">
          {next && next.prediction && (
            <Link href={path.matchOf(next.id)} className="card feature">
              <div className="section-title" style={{ margin: 0 }}>
                <span className="eyebrow">{tt.next}</span>
                <span className="muted" style={{ fontSize: 12.5, fontWeight: 600 }}>
                  {f.longDay(next.kickoff)} {f.time(next.kickoff)}
                </span>
              </div>
              <div className="vs">
                <span>
                  <Crest slug={next.home} size="md" />
                  <br />
                  {team(next.home, lang).name}
                </span>
                <span className="big">
                  {next.prediction.score[0]}-{next.prediction.score[1]}
                </span>
                <span>
                  <Crest slug={next.away} size="md" />
                  <br />
                  {team(next.away, lang).name}
                </span>
              </div>
              <ProbBar p={next.prediction.p} lang={lang} />
              <span className="btn">{tt.go}</span>
            </Link>
          )}
        </aside>
      </div>
    </>
  );
}

// Keep the view's calculations and its existing markup unchanged; only the data scope changes.
export async function Team(props: Parameters<typeof renderTeam>[0]) {
  await connection();
  return withRuntimeSiteData(() => renderTeam(props));
}

export async function teamMetadata(...args: Parameters<typeof renderteamMetadata>): Promise<Metadata> {
  await connection();
  return withRuntimeSiteData(() => renderteamMetadata(...args));
}
