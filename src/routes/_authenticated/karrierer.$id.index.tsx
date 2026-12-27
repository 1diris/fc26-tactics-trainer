import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { ArrowRight, Upload } from "lucide-react";
import { EmptySquad } from "@/components/empty-squad";
import { CareerChallengeCard } from "@/components/career-challenge-card";
import { careerDataQuery, savedLineupQuery } from "@/lib/career-queries";
import { averageOf, buildSquad, sortedSeasons, isContractExpiring, seasonStartYear, squadHeadline } from "@/lib/squad";
import { analyseSquadNeeds, NO_URGENT_NEEDS, savedPositions } from "@/lib/squad-needs";
import { formatMoney } from "@/lib/football";

export const Route = createFileRoute("/_authenticated/karrierer/$id/")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Career overview — Career Chronicles" },
      { name: "description", content: "Your squad at a glance: average OVR, the needs that matter, top players and challenge progress." },
      { property: "og:title", content: "Career overview — Career Chronicles" },
      { property: "og:description", content: "A clear overview of your squad, priorities and career challenge." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CareerOverview,
});

function CareerOverview() {
  const { id } = useParams({ from: "/_authenticated/karrierer/$id/" });
  const { data } = useSuspenseQuery(careerDataQuery(id));
  const seasons = sortedSeasons(data.seasons);
  const activeSeason = seasons.find((season) => season.id === data.career.current_season_id) ?? seasons[0];
  const activeSeasonId = activeSeason?.id ?? null;
  const allRows = useMemo(
    () => buildSquad(data.seasons, data.players, data.snapshots, activeSeasonId, data.fcPlayers),
    [data, activeSeasonId],
  );
  const rows = allRows.filter((row) => row.current !== null);
  const startYear = activeSeason ? seasonStartYear(activeSeason.label) : null;
  const savedLineup = useQuery(savedLineupQuery(id, activeSeasonId));
  const saved = useMemo(() => savedPositions(savedLineup.data), [savedLineup.data]);
  const needs = useMemo(() => analyseSquadNeeds(allRows, startYear, saved), [allRows, startYear, saved]);

  if (data.players.length === 0) {
    return (
      <div className="minimal-overview">
        <EmptySquad careerId={id} />
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="minimal-overview space-y-10">
        <section className="py-8">
          <h2 className="text-xl font-medium">No squad data for {activeSeason?.label}</h2>
          <p className="mt-3 max-w-md text-[15px] leading-relaxed text-ov-muted">Take photos of the Status and Finance tabs. TV photos work.</p>
          <Link to="/karrierer/$id/import" params={{ id }} className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-ov-accent px-5 text-[15px] font-medium text-ov-bg">
            <Upload className="size-4" aria-hidden /> Import squad photos
          </Link>
        </section>
      </div>
    );
  }

  const value = (row: (typeof rows)[number]) => row.current?.market_value ?? row.estimatedValue ?? 0;
  // Loaned-out players are counted in the squad but left out of Avg. OVR.
  const headline = squadHeadline(rows);
  const avgOvr = headline.avgOvr;
  const avgAge = averageOf(rows.map((row) => row.current?.age));
  const totalValue = rows.reduce((sum, row) => sum + value(row), 0);
  const expiring = rows.filter((row) => isContractExpiring(row, startYear));
  const topPlayers = [...rows].sort((a, b) => (b.current?.overall ?? 0) - (a.current?.overall ?? 0)).slice(0, 3);
  // Presentation only: the shared ranking and contract calculation are unchanged.
  const attentionNeeds = needs.filter((need) => need.urgent).slice(0, expiring.length > 0 ? 2 : 3);
  const attentionClass = "overview-row group flex min-h-16 items-center justify-between gap-4 border-b border-ov-line py-4 text-[15px]";

  return (
    <div className="minimal-overview space-y-10">
      <section aria-labelledby="overview-rating">
        <h2 id="overview-rating" className="text-[13px] text-ov-muted">Avg. OVR</h2>
        <p className="mt-2 text-[56px] font-light leading-none tracking-[-0.04em] tabular-nums">{avgOvr != null ? avgOvr.toFixed(1) : "–"}</p>
        <p className="mt-4 text-[13px] text-ov-muted">{headline.label} · {formatMoney(totalValue || null)}{rows.some((row) => row.current?.market_value == null && row.estimatedValue != null) ? " (est.)" : ""} · {avgAge != null ? avgAge.toFixed(1) : "–"} yrs</p>
      </section>

      <section aria-labelledby="overview-attention">
        <h2 id="overview-attention" className="mb-2 text-[13px] text-ov-muted">Needs attention</h2>
        {attentionNeeds.map((need) => {
          const detail = need.naturalCount === 0 ? "No natural player" : need.gap > 0
            ? `${need.bestOverall ?? "–"} OVR, ${need.gap} below club level`
            : need.bestExpiring ? "Best player's contract expiring" : "No natural backup";
          return (
            <Link key={need.position} to="/karrierer/$id/marked" params={{ id }} search={{ position: need.position }} className={attentionClass}>
              <span className="flex min-w-0 items-center gap-3"><span className="size-1.5 shrink-0 rounded-full bg-ov-warn" aria-hidden /><span>{need.label} · {detail}</span></span>
              <ArrowRight className="size-4 shrink-0 text-ov-muted" aria-hidden />
            </Link>
          );
        })}
        {expiring.length > 0 && (
          <Link to="/karrierer/$id/trup" params={{ id }} search={{ contract: "expiring" }} className={attentionClass}>
            <span className="flex min-w-0 items-center gap-3"><span className="size-1.5 shrink-0 rounded-full bg-ov-warn" aria-hidden /><span>{expiring.length} {expiring.length === 1 ? "contract" : "contracts"} expiring</span></span>
            <ArrowRight className="size-4 shrink-0 text-ov-muted" aria-hidden />
          </Link>
        )}
        {attentionNeeds.length === 0 && expiring.length === 0 && <p className="py-4 text-[15px]">{NO_URGENT_NEEDS}</p>}
      </section>

      <section aria-labelledby="overview-top-players">
        <div className="flex items-center justify-between gap-4">
          <h2 id="overview-top-players" className="text-[13px] text-ov-muted">Top players</h2>
          <Link to="/karrierer/$id/trup" params={{ id }} className="overview-row inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-[15px] text-ov-muted">See all <ArrowRight className="size-4" aria-hidden /></Link>
        </div>
        <ul>
          {topPlayers.map((row) => (
            <li key={row.player.id}>
              <Link to="/karrierer/$id/spiller/$playerId" params={{ id, playerId: row.player.id }} className={`${attentionClass} min-h-[72px]`}>
                <span className="min-w-0"><span className="block truncate font-medium">{row.player.name}</span><span className="mt-1 block text-[13px] text-ov-muted">{row.position ?? "Position not set"}{row.onLoan ? " · On loan" : ""}</span></span>
                <span className="flex shrink-0 items-baseline gap-2"><span className="text-xl font-normal tabular-nums">{row.current?.overall ?? "–"}</span><span className="text-[13px] text-ov-muted">OVR</span></span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <CareerChallengeCard compact careerId={id} club={data.career.club} seasonLabel={activeSeason?.label} seasonIndex={Math.max(1, seasons.findIndex((season) => season.id === activeSeasonId) + 1)} />
    </div>
  );
}
