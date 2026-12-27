import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import React, { useMemo, useState } from "react";
import { ArrowRight, Check, ChevronDown, Loader2, Plus, Search, SlidersHorizontal, UserPlus } from "lucide-react";
import { BudgetDialog } from "@/components/budget-dialog";
import { WishlistCompare } from "@/components/wishlist-compare";
import { availableRows, isContractExpiring, seasonStartYear } from "@/lib/squad";
import { budgetFilter, excludeSquadPlayers } from "@/lib/transfer-suggestions";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { leagueLabel } from "@/lib/starting-squad";
import { careerDataQuery, savedLineupQuery, leaguesQuery, marketSearchQuery, targetsQuery } from "@/lib/career-queries";
import { SignPlayerDialog } from "@/components/sign-player-dialog";
import { PlayerAvatar } from "@/components/player-avatar";
import {
  addTransferTarget,
  removeTransferTarget,
  updateTransferTarget,
  type MarketPlayer,
  type MarketSearchInput,
  type MarketPreset,
} from "@/lib/market.functions";
import { buildSquad, sortedSeasons } from "@/lib/squad";
import {
  PRIORITY_META,
  analyseSquadNeeds,
  countedPosition,
  savedPositions,
  clubLevel,
  needCoverText,
  NO_URGENT_NEEDS,
  needPosition,
  needSearchPositions,
  squadAge,
  type PositionNeed,
} from "@/lib/squad-needs";
import { RANKED_SORT_LABEL, sortApplies, sortMarketPlayers } from "@/lib/market-sort";
import { positionFit } from "@/lib/formations";
import { POSITIONS, formatMoney, formatWage, normalizePosition, ovrTone, displayPotential } from "@/lib/football";

export const Route = createFileRoute("/_authenticated/karrierer/$id/marked")({
  staticData: { sitemap: false },
  validateSearch: (search: Record<string, unknown>): { position?: string; budget?: string } => {
    const raw = typeof search["position"] === "string" ? search["position"] : undefined;
    const position = raw ? (normalizePosition(raw) ?? undefined) : undefined;
    return { ...(position ? { position } : {}), ...(search["budget"] === "set" ? { budget: "set" } : {}) };
  },
  head: () => ({
    meta: [
      { title: "Transfer Market — Career Chronicles" },
      {
        name: "description",
        content:
          "Search over 18,000 FC 26 players by position, overall, potential, age, value and wage — and save your transfer targets.",
      },
      { property: "og:title", content: "Transfer Market — Career Chronicles" },
      {
        property: "og:description",
        content:
          "Find players you can buy within your transfer budget, and see if they are an upgrade on the squad.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MarketPage,
});

const SORT_LABELS: Record<NonNullable<MarketSearchInput["sort"]>, string> = {
  overall: "Highest OVR",
  potential: "Highest potential",
  value_desc: "Most expensive first",
  value_asc: "Cheapest first",
  age: "Youngest first",
};

const PRESET_LABELS: Record<MarketPreset, string> = {
  wonderkids: "Wonderkids",
  gems: "Gems",
  bargains: "Bargains",
  expiring: "Expiring",
  free_agents: "Free agents",
};

const PRESET_HINTS: Record<MarketPreset, string> = {
  wonderkids: "Max 21 years old, POT 80+ with at least +10 growth, ranked by potential per euro.",
  gems: "22-26 years old, POT 80+ with at least +4 growth, ranked by potential per euro.",
  bargains: "OVR 75+ ranked by the most quality per euro.",
  expiring: "Contract expires this year — can be signed cheaply or for free.",
  free_agents: "Players without a club right now.",
};

const PRIORITY_LABELS: Record<number, string> = { 1: "High", 2: "Medium", 3: "Low" };

/**
 * Turns two optional numeric text inputs into filter bounds.
 * An inverted range (min > max) is reported and applies no bounds.
 */
function range(
  minText: string,
  maxText: string,
): { min: number | null; max: number | null; invalid: boolean } {
  const min = minText.trim() === "" ? null : Number(minText);
  const max = maxText.trim() === "" ? null : Number(maxText);
  const invalid = min != null && max != null && min > max;
  if (invalid) return { min: null, max: null, invalid: true };
  return { min, max, invalid: false };
}

function RangeField({
  label,
  digits,
  min,
  max,
  onMin,
  onMax,
  minPlaceholder,
  maxPlaceholder,
}: {
  label: string;
  digits: number;
  min: string;
  max: string;
  onMin: (value: string) => void;
  onMax: (value: string) => void;
  minPlaceholder?: string;
  maxPlaceholder?: string;
}) {
  const invalid = range(min, max).invalid;
  const clean = (value: string) => value.replace(/\D/g, "").slice(0, digits);
  return (
    <div className="space-y-1">
      <span className="text-[13px] text-ov-muted">{label}</span>
      <div className="flex items-center gap-2">
        <Input
          inputMode="numeric"
          value={min}
          onChange={(event) => onMin(clean(event.target.value))}
          placeholder={minPlaceholder ?? "Min."}
          className="h-11 rounded-xl border-ov-line bg-ov-card text-[15px] shadow-none"
          aria-label={`${label} minimum`}
          aria-invalid={invalid}
        />
        <span className="text-[13px] text-ov-muted">–</span>
        <Input
          inputMode="numeric"
          value={max}
          onChange={(event) => onMax(clean(event.target.value))}
          placeholder={maxPlaceholder ?? "Max."}
          className="h-11 rounded-xl border-ov-line bg-ov-card text-[15px] shadow-none"
          aria-label={`${label} maximum`}
          aria-invalid={invalid}
        />
      </div>
      {invalid && (
        <p className="text-[13px] text-ov-warn">Minimum must not be greater than maximum.</p>
      )}
    </div>
  );
}

function MarketPage() {
  const { id } = useParams({ from: "/_authenticated/karrierer/$id/marked" });
  const { position: searchPosition, budget: budgetAction } = Route.useSearch();
  const { data: career } = useSuspenseQuery(careerDataQuery(id));
  const queryClient = useQueryClient();

  const [term, setTerm] = useState("");
  const [submittedTerm, setSubmittedTerm] = useState("");
  const [positions, setPositions] = useState<string[]>(searchPosition ? [searchPosition] : []);
  const [minOverall, setMinOverall] = useState("");
  const [maxOverall, setMaxOverall] = useState("");
  const [minPotential, setMinPotential] = useState("");
  const [maxPotential, setMaxPotential] = useState("");
  const [minAge, setMinAge] = useState("");
  const [maxAge, setMaxAge] = useState("");
  const [league, setLeague] = useState("all");
  const [minValue, setMinValue] = useState("");
  const [maxValue, setMaxValue] = useState("");
  const [minWage, setMinWage] = useState("");
  const [maxWage, setMaxWage] = useState("");
  const [foot, setFoot] = useState("all");
  const [sort, setSort] = useState<NonNullable<MarketSearchInput["sort"]>>("overall");
  const [preset, setPreset] = useState<MarketPreset | null>(null);
  const [page, setPage] = useState(0);
  const [needsOpen, setNeedsOpen] = useState(false);
  const [focusPosition, setFocusPosition] = useState<string | null>(searchPosition ?? null);
  const [signing, setSigning] = useState<MarketPlayer | null>(null);


  const seasons = sortedSeasons(career.seasons);
  const activeSeasonId = career.career.current_season_id ?? seasons[0]?.id ?? null;
  const squad = useMemo(
    () => buildSquad(career.seasons, career.players, career.snapshots, activeSeasonId, career.fcPlayers),
    [career, activeSeasonId],
  );

  /** Who the club already owns, so they are never offered back to it. */
  const squadIdentities = useMemo(
    () =>
      squad.map((row) => ({
        name: row.player.name,
        age: row.current?.age ?? null,
        fcPlayerId: row.player.fc_player_id ?? null,
      })),
    [squad],
  );
  const ownedIds = useMemo(
    () => [...new Set(squadIdentities.flatMap((member) => (member.fcPlayerId ? [member.fcPlayerId] : [])))].sort(),
    [squadIdentities],
  );

  const savedLineup = useQuery(savedLineupQuery(id, activeSeasonId));
  const saved = useMemo(() => savedPositions(savedLineup.data), [savedLineup.data]);

  /** Best overall currently in the squad per position (RM counts as RW, LM as LW). */
  const bestByPosition = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of availableRows(squad)) {
      const pos = countedPosition(row, saved);
      const ovr = row.current?.overall;
      if (!pos || ovr == null) continue;
      if (!map.has(pos) || (map.get(pos) ?? 0) < ovr) map.set(pos, ovr);
    }
    return map;
  }, [squad, saved]);

  const activeSeasonLabel = seasons.find((season) => season.id === activeSeasonId)?.label ?? null;
  const needs = useMemo(
    () => analyseSquadNeeds(squad, activeSeasonLabel ? seasonStartYear(activeSeasonLabel) : null, saved),
    [squad, activeSeasonLabel, saved],
  );
  // Same players as the needs ranking: loaned-out players are left out.
  const level = useMemo(() => clubLevel(availableRows(squad)), [squad]);
  const squadAvgAge = useMemo(() => squadAge(availableRows(squad)), [squad]);
  const highNeeds = needs.filter((need) => need.priority === "high").length;


  // Only send a bound pair when it is valid; an inverted range is reported instead.
  const ovr = range(minOverall, maxOverall);
  const pot = range(minPotential, maxPotential);
  const age = range(minAge, maxAge);
  const value = range(minValue, maxValue);
  const wage = range(minWage, maxWage);
  const invalidRanges = [
    ovr.invalid ? "OVR" : null,
    pot.invalid ? "Potential" : null,
    age.invalid ? "Age" : null,
    value.invalid ? "Value" : null,
    wage.invalid ? "Wage" : null,
  ].filter((label): label is string => label != null);

  const filters: MarketSearchInput = {
    query: submittedTerm || undefined,
    positions: positions.length > 0 ? positions : undefined,
    minOverall: ovr.min,
    maxOverall: ovr.max,
    minPotential: pot.min,
    maxPotential: pot.max,
    minAge: age.min,
    maxAge: age.max,
    league: league === "all" ? null : (league.split("|")[0] ?? null),
    leagueCountry: league === "all" ? null : league.split("|")[1] || null,
    minValue: value.min,
    maxValue: value.max,
    minWage: wage.min,
    maxWage: wage.max,
    foot: foot === "all" ? null : (foot as "Left" | "Right"),
    preset,
    sort,
    page,
    // Looking a player up by name still finds him; browsing never lists owned players.
    ...(!submittedTerm && ownedIds.length > 0 ? { excludeIds: ownedIds } : {}),
  };

  const results = useQuery(marketSearchQuery(filters));
  const leagues = useQuery(leaguesQuery());
  const targets = useQuery(targetsQuery(id));

  const addTarget = useServerFn(addTransferTarget);
  const removeTarget = useServerFn(removeTransferTarget);

  const targetIds = useMemo(
    () => new Set((targets.data ?? []).map((target) => target.fc_players?.id).filter(Boolean)),
    [targets.data],
  );

  const toggleTarget = useMutation({
    mutationFn: async (player: MarketPlayer) => {
      if (targetIds.has(player.id)) {
        return removeTarget({ data: { careerId: id, fcPlayerId: player.id } });
      }
      return addTarget({
        data: {
          careerId: id,
          fcPlayerId: player.id,
          expectedPrice: player.value_eur ?? null,
        },
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["transfer-targets", id] }),
  });

  function resetPage() {
    setPage(0);
  }

  function togglePosition(position: string) {
    resetPage();
    setFocusPosition(null);
    setPositions((current) =>
      current.includes(position)
        ? current.filter((value) => value !== position)
        : [...current, position],
    );
  }

  const budget = career.career.transfer_budget;
  const total = results.data?.total ?? 0;
  const pageSize = results.data?.pageSize ?? 50;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  const targetSpend = (targets.data ?? []).reduce(
    (sum, target) => sum + Number(target.expected_price ?? 0),
    0,
  );

  /** OVR difference vs. the best squad player on any of the player's positions. */
  function upgradeDelta(player: MarketPlayer): number | null {
    if (player.overall == null) return null;
    const values = player.positions
      .map((position) => bestByPosition.get(needPosition(position) ?? position))
      .filter((value): value is number => typeof value === "number");
    if (values.length === 0) return null;
    return player.overall - Math.max(...values);
  }

  /** Applies the market filters that fit a squad need. */
  function applyNeed(need: PositionNeed) {
    resetPage();
    setPreset(null);
    setFocusPosition(need.position);
    setPositions(needSearchPositions(need.position));
    setMinOverall(String(need.suggestion.minOverall));
    setMaxOverall(String(need.suggestion.maxOverall));
    setMinPotential(need.suggestion.minPotential == null ? "" : String(need.suggestion.minPotential));
    setMaxPotential("");
    setMinAge("");
    setMaxAge(need.suggestion.maxAge == null ? "" : String(need.suggestion.maxAge));
    setMinValue("");
    setMaxValue(budget != null && budget > 0 ? String(Math.round(budget)) : "");
    setSort("overall");
    setTerm("");
    setSubmittedTerm("");
  }

  /** Ranks suggestions: natural fits for the position first, then quality and growth. */
  const fitScore = (player: MarketPlayer, position: string) => {
    const list = player.positions.map((p) => needPosition(p) ?? p);
    const wanted = needPosition(position) ?? position;
    const natural = list[0] === wanted ? 200 : list.includes(wanted) ? 100 : 0;
    const growth = Math.max(0, (player.potential ?? 0) - (player.overall ?? 0));
    return natural + (player.overall ?? 0) + growth / 2;
  };
  const visiblePlayers = useMemo(() => {
    const found = results.data?.players ?? [];
    const rows = submittedTerm ? found : excludeSquadPlayers(found, squadIdentities, seasons.length);
    // Quick picks keep their own ranking; everything else follows the chosen sort exactly.
    return sortApplies(preset) ? sortMarketPlayers(rows, sort) : rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results.data, sort, preset, submittedTerm, squadIdentities]);

  const topNeeds = needs.filter((need) => need.urgent).slice(0, 2);
  const shortlistPosition = focusPosition ?? topNeeds[0]?.position ?? needs[0]?.position ?? null;

  // Suggestions: only the needed position or a closely related one.
  const [wantsWithinBudget, setWantsWithinBudget] = useState(true);
  const withinBudget = budgetFilter(budget, wantsWithinBudget);
  const suggestPositions = useMemo(
    () =>
      shortlistPosition
        ? POSITIONS.filter((p) =>
            needSearchPositions(shortlistPosition).some((slot) => positionFit(slot, p) !== "out"),
          ).map(String)
        : [],
    [shortlistPosition],
  );
  const suggestionFilters: MarketSearchInput = {
    positions: suggestPositions.length > 0 ? suggestPositions : undefined,
    maxValue: withinBudget.maxValue ?? undefined,
    sort: "overall",
    page: 0,
    ...(ownedIds.length > 0 ? { excludeIds: ownedIds } : {}),
  };
  const suggestionResults = useQuery({
    ...marketSearchQuery(suggestionFilters),
    enabled: shortlistPosition != null,
  });
  const suggestions = useMemo(() => {
    if (!shortlistPosition) return [];
    const slots = needSearchPositions(shortlistPosition);
    return excludeSquadPlayers(suggestionResults.data?.players ?? [], squadIdentities, seasons.length)
      .filter((player) =>
        player.positions.some((p) =>
          slots.some((slot) => positionFit(slot, normalizePosition(p) ?? p) !== "out"),
        ),
      )
      .filter(
        (player) =>
          withinBudget.maxValue == null || Number(player.value_eur ?? 0) <= withinBudget.maxValue,
      )
      .sort((a, b) => fitScore(b, shortlistPosition) - fitScore(a, shortlistPosition));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggestionResults.data, shortlistPosition, withinBudget.maxValue, squadIdentities]);

  const updateTarget = useServerFn(updateTransferTarget);
  const editTarget = useMutation({
    mutationFn: (input: { targetId: string; priority?: number; expectedPrice?: number | null }) =>
      updateTarget({ data: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["transfer-targets", id] }),
  });
  const removeWish = useMutation({
    mutationFn: (fcPlayerId: string) => removeTarget({ data: { careerId: id, fcPlayerId } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["transfer-targets", id] }),
  });
  const seasonLabel = seasons.find((season) => season.id === activeSeasonId)?.label ?? null;
  const startYear = seasonLabel ? seasonStartYear(seasonLabel) : null;
  const expiring = squad
    .filter((row) => isContractExpiring(row, startYear))
    .sort((a, b) => (b.current?.overall ?? 0) - (a.current?.overall ?? 0));
  const wageTotal = squad.reduce((sum, row) => sum + Number(row.current?.wage ?? 0), 0);
  const OUTLINE =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-ov-line px-4 text-[15px] text-ov-text transition-colors duration-200 hover:bg-ov-card disabled:opacity-50";
  const PRIMARY =
    "inline-flex min-h-11 items-center justify-center rounded-xl bg-ov-accent px-5 text-[15px] font-medium text-ov-bg transition-opacity duration-200 hover:opacity-90";
  const TEXT_BUTTON =
    "inline-flex min-h-11 items-center text-[15px] text-ov-muted underline-offset-4 transition-colors duration-200 hover:text-ov-text hover:underline";
  const SLIM_ROW =
    "overview-row flex min-h-14 w-full items-center justify-between gap-4 border-b border-ov-line py-3 text-left text-[15px]";
  const TAB =
    "relative min-h-11 rounded-none border-0 bg-transparent px-0 text-[15px] font-normal text-ov-muted shadow-none transition-colors duration-200 hover:text-ov-text data-[state=active]:bg-transparent data-[state=active]:font-medium data-[state=active]:text-ov-text data-[state=active]:shadow-none after:absolute after:inset-x-0 after:bottom-0 after:hidden after:h-0.5 after:rounded-t-full after:bg-ov-accent data-[state=active]:after:block";
  const LABEL = "text-[13px] text-ov-muted";

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const wishlistPlayers = (targets.data ?? []).flatMap((target) => (target.fc_players ? [target.fc_players] : []));
  const activeFilters =
    positions.length +
    [minOverall, maxOverall, minPotential, maxPotential, minAge, maxAge, minValue, maxValue, minWage, maxWage].filter(
      (v) => v !== "",
    ).length +
    (league !== "all" ? 1 : 0) +
    (foot !== "all" ? 1 : 0) +
    (preset ? 1 : 0);

  function resetAll() {
    resetPage();
    setPositions([]);
    setFocusPosition(null);
    setMinOverall("");
    setMaxOverall("");
    setMinPotential("");
    setMaxPotential("");
    setMinAge("");
    setMaxAge("");
    setMinValue("");
    setMaxValue("");
    setMinWage("");
    setMaxWage("");
    setLeague("all");
    setFoot("all");
    setTerm("");
    setSubmittedTerm("");
    setPreset(null);
  }

  const [budgetOpen, setBudgetOpen] = useState(budgetAction === "set");
  const rowActions = (player: MarketPlayer) => ({
    delta: upgradeDelta(player),
    isTarget: targetIds.has(player.id),
    pending: toggleTarget.isPending,
    onToggle: () => toggleTarget.mutate(player),
    onSign: () => setSigning(player),
  });

  return (
    <div className="space-y-10 text-ov-text">
      <BudgetDialog careerId={id} budget={budget} open={budgetOpen} onOpenChange={setBudgetOpen} />
      <section aria-labelledby="transfers-heading">
        <h2 id="transfers-heading" className={LABEL}>Transfers</h2>
        {/* Budget on one line. */}
        <p className="mt-1 flex flex-wrap items-center gap-x-3 text-[15px]">
          <span>
            {budget == null ? "No transfer budget set" : `Budget ${formatMoney(budget)}`}
            <span className="text-ov-muted"> · Wages {formatWage(wageTotal)}</span>
          </span>
          <button type="button" onClick={() => setBudgetOpen(true)} className={TEXT_BUTTON} aria-label={budget == null ? "Set budget" : "Edit budget"}>
            {budget == null ? "Set budget" : "Edit"}
          </button>
        </p>
      </section>

      <Tabs defaultValue={budgetAction === "set" ? "suggestions" : "search"} className="space-y-8">
        <TabsList className="flex h-auto w-full justify-start gap-7 rounded-none border-b border-ov-line bg-transparent p-0">
          <TabsTrigger value="search" className={TAB}>Search</TabsTrigger>
          <TabsTrigger value="targets" className={TAB}>
            Wishlist ({targets.data?.length ?? 0})
          </TabsTrigger>
          <TabsTrigger value="suggestions" className={TAB}>Suggestions</TabsTrigger>
        </TabsList>

      <TabsContent value="search" className="mt-0 space-y-2">
        <form
          className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            resetPage();
            setSubmittedTerm(term.trim());
          }}
        >
          <div className="relative col-span-2 min-w-0 sm:col-span-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ov-muted" strokeWidth={1.75} aria-hidden />
            <Input
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder="Search by name or club"
              className="h-11 rounded-xl border-ov-line bg-ov-card pl-10 text-[15px] shadow-none"
              aria-label="Search by name or club"
            />
          </div>
          <button
            type="button"
            className={`${OUTLINE} justify-self-start`}
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
          >
            <SlidersHorizontal className="h-4 w-4 text-ov-muted" strokeWidth={1.75} aria-hidden /> Filters
            {activeFilters > 0 && <span className="text-[13px] text-ov-muted">{activeFilters}</span>}
          </button>
          <button type="submit" className={PRIMARY}>
            Search
          </button>
        </form>

        {filtersOpen && (
        <div className="space-y-6 border-b border-ov-line py-6">
          <div>
            <p className={`mb-2 ${LABEL}`}>Sort</p>
            <Select
              value={sort}
              disabled={!sortApplies(preset)}
              onValueChange={(value) => {
                resetPage();
                setSort(value as NonNullable<MarketSearchInput["sort"]>);
              }}
            >
              <SelectTrigger
                aria-label="Sort"
                {...(sortApplies(preset) ? {} : { title: "This quick pick ranks by value for money" })}
                className="h-11 w-56 rounded-xl border-ov-line bg-ov-card text-[15px] shadow-none"
              >
                <SelectValue>{sortApplies(preset) ? SORT_LABELS[sort] : RANKED_SORT_LABEL}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {Object.entries(SORT_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div role="group" aria-label="Quick picks">
            <p className={`mb-2 ${LABEL}`}>Quick picks{preset ? ` · ${PRESET_LABELS[preset]}` : ""}</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(PRESET_LABELS) as MarketPreset[]).map((key) => {
                const active = preset === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      resetPage();
                      setPreset(active ? null : key);
                    }}
                    aria-pressed={active}
                    className={`min-h-11 rounded-xl border px-4 text-[15px] transition-colors duration-200 ${
                      active ? "border-ov-text text-ov-text" : "border-ov-line text-ov-muted hover:text-ov-text"
                    }`}
                  >
                    {PRESET_LABELS[key]}
                  </button>
                );
              })}
            </div>
            {preset && <p className={`mt-2 ${LABEL}`}>{PRESET_HINTS[preset]}</p>}
          </div>

          <div>
            <p className={`mb-2 ${LABEL}`}>Position</p>
            <div className="flex flex-wrap gap-2">
              {POSITIONS.map((position) => {
                const active = positions.includes(position);
                return (
                  <button
                    key={position}
                    type="button"
                    onClick={() => togglePosition(position)}
                    aria-pressed={active}
                    className={`min-h-11 min-w-12 rounded-xl border px-3 text-[15px] transition-colors duration-200 ${
                      active ? "border-ov-text text-ov-text" : "border-ov-line text-ov-muted hover:text-ov-text"
                    }`}
                  >
                    {position}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <RangeField label="OVR" digits={2} min={minOverall} max={maxOverall}
              onMin={(value) => { resetPage(); setMinOverall(value); }}
              onMax={(value) => { resetPage(); setMaxOverall(value); }}
              minPlaceholder="e.g. 70" maxPlaceholder="e.g. 78" />
            <RangeField label="Potential" digits={2} min={minPotential} max={maxPotential}
              onMin={(value) => { resetPage(); setMinPotential(value); }}
              onMax={(value) => { resetPage(); setMaxPotential(value); }}
              minPlaceholder="e.g. 80" maxPlaceholder="e.g. 90" />
            <RangeField label="Age" digits={2} min={minAge} max={maxAge}
              onMin={(value) => { resetPage(); setMinAge(value); }}
              onMax={(value) => { resetPage(); setMaxAge(value); }}
              minPlaceholder="e.g. 16" maxPlaceholder="e.g. 23" />
            <RangeField label="Value (€)" digits={12} min={minValue} max={maxValue}
              onMin={(value) => { resetPage(); setMinValue(value); }}
              onMax={(value) => { resetPage(); setMaxValue(value); }}
              minPlaceholder="e.g. 0" maxPlaceholder="e.g. 40000000" />
            <RangeField label="Wage (€ per week)" digits={9} min={minWage} max={maxWage}
              onMin={(value) => { resetPage(); setMinWage(value); }}
              onMax={(value) => { resetPage(); setMaxWage(value); }}
              minPlaceholder="e.g. 0" maxPlaceholder="e.g. 100000" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <label className={`space-y-1 ${LABEL}`}>
              Foot
              <Select
                value={foot}
                onValueChange={(value) => {
                  resetPage();
                  setFoot(value);
                }}
              >
                <SelectTrigger aria-label="Preferred foot" className="h-11 rounded-xl border-ov-line bg-ov-card text-[15px] text-ov-text shadow-none">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="Right">Right</SelectItem>
                  <SelectItem value="Left">Left</SelectItem>
                </SelectContent>
              </Select>
            </label>
            <label className={`space-y-1 ${LABEL}`}>
              League
              <Select
                value={league}
                onValueChange={(value) => {
                  resetPage();
                  setLeague(value);
                }}
              >
                <SelectTrigger aria-label="League" className="h-11 rounded-xl border-ov-line bg-ov-card text-[15px] text-ov-text shadow-none">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All leagues</SelectItem>
                  {(leagues.data ?? []).map((entry) => (
                    <SelectItem key={`${entry.name}|${entry.country ?? ""}`} value={`${entry.name}|${entry.country ?? ""}`}>
                      {leagueLabel(entry.name, entry.country)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {budget != null && (
              <button
                type="button"
                className={OUTLINE}
                onClick={() => {
                  resetPage();
                  setMaxValue(String(budget));
                }}
              >
                Within budget ({formatMoney(budget)})
              </button>
            )}
            <button type="button" className={TEXT_BUTTON} onClick={resetAll}>
              Reset filters
            </button>
          </div>
        </div>
        )}

        <button
          type="button"
          className={SLIM_ROW}
          onClick={() => setNeedsOpen((open) => !open)}
          aria-expanded={needsOpen}
        >
          <span className="flex min-w-0 items-center gap-3">
            {highNeeds > 0 && <span className="size-1.5 shrink-0 rounded-full bg-ov-warn" aria-hidden />}
            <span>Cover my gaps{highNeeds > 0 ? ` · ${highNeeds}` : ""}</span>
          </span>
          <ChevronDown className={`size-4 shrink-0 text-ov-muted transition-transform duration-200 ${needsOpen ? "rotate-180" : ""}`} aria-hidden />
        </button>

        {needsOpen && (
          <section aria-label="Squad analysis" className="pb-4">
            <p className={`py-3 ${LABEL}`}>
              Club level {level ?? "–"} OVR
              {squadAvgAge != null ? ` · average age ${squadAvgAge} yrs` : ""} · Choose a position to filter
              the search to realistic players for that role.
            </p>
            <ul>
              {needs.map((need) => {
                const meta = PRIORITY_META[need.priority];
                const active = focusPosition === need.position;
                return (
                  <li key={need.position}>
                    <button
                      type="button"
                      onClick={() => applyNeed(need)}
                      aria-pressed={active}
                      className={`${SLIM_ROW} ${active ? "bg-ov-card" : ""}`}
                    >
                      <span className="min-w-0 px-1">
                        <span className="block">
                          <span className="font-medium">{need.label}</span>
                          <span className="text-ov-muted"> · {meta.label}</span>
                        </span>
                        <span className={`mt-1 block ${LABEL}`}>{need.reason}</span>
                        <span className={`mt-1 block ${LABEL}`}>
                          {needCoverText(need)} · {need.lineup ? "Starter" : "Best"} {need.bestOverall ?? "–"} OVR · Avg {need.averageOverall ?? "–"} OVR · Depth {need.depth} / {need.required}
                        </span>
                      </span>
                      <ArrowRight className="size-4 shrink-0 text-ov-muted" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {invalidRanges.length > 0 && (
          <p className="py-2 text-[13px] text-ov-warn">
            Invalid range in: {invalidRanges.join(", ")}. Minimum must not be greater than
            maximum — the filter is temporarily ignored.
          </p>
        )}

        <div className={`flex min-h-11 items-center justify-between pt-4 ${LABEL}`}>
          <span>
            {results.isFetching ? (
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Searching…
              </span>
            ) : (
              `${total.toLocaleString("en-GB")} players found`
            )}
          </span>
          {pageCount > 1 && (
            <span className="flex items-center gap-1">
              <button type="button" className={TEXT_BUTTON + " disabled:opacity-40"} disabled={page === 0} onClick={() => setPage((current) => Math.max(0, current - 1))}>
                Previous
              </button>
              <span>
                Page {page + 1} of {pageCount}
              </span>
              <button type="button" className={TEXT_BUTTON + " disabled:opacity-40"} disabled={page + 1 >= pageCount} onClick={() => setPage((current) => current + 1)}>
                Next
              </button>
            </span>
          )}
        </div>

        <ul aria-label="Search results" className="border-t border-ov-line">
          {visiblePlayers.map((player) => (
            <PlayerRow key={player.id} player={player} {...rowActions(player)} />
          ))}
          {!results.isFetching && (results.data?.players.length ?? 0) === 0 && (
            <li className="py-10 text-[15px] text-ov-muted">No players match your filters.</li>
          )}
        </ul>
      </TabsContent>

      <TabsContent value="targets" className="mt-0 space-y-2">
        <p className="flex flex-wrap items-center gap-x-3 text-[15px]">
          <span>
            {targets.data?.length ?? 0} {(targets.data?.length ?? 0) === 1 ? "target" : "targets"} · Expected spend {formatMoney(targetSpend)}
            {budget != null && <> of {formatMoney(budget)} budget · Remaining {budget - targetSpend < 0 ? "-" : ""}{formatMoney(Math.abs(budget - targetSpend))}</>}
          </span>
          {budget == null && (
            <button type="button" onClick={() => setBudgetOpen(true)} className={TEXT_BUTTON}>
              Set budget
            </button>
          )}
          {wishlistPlayers.length >= 2 && (
            <button type="button" onClick={() => setCompareOpen(true)} className={TEXT_BUTTON}>
              Compare
            </button>
          )}
        </p>
        <WishlistCompare players={wishlistPlayers} open={compareOpen} onOpenChange={setCompareOpen} />
        <ul aria-label="Wishlist" className="border-t border-ov-line">
          {(targets.data ?? []).map((target) => {
            const p = target.fc_players;
            if (!p) return null;
            return (
              <PlayerRow
                key={target.id}
                player={p}
                {...rowActions(p)}
                isTarget
                pending={toggleTarget.isPending || removeWish.isPending}
                onToggle={() => removeWish.mutate(p.id)}
                footer={`${PRIORITY_LABELS[target.priority] ?? "Medium"} priority${
                  target.expected_price != null ? ` · Expected price ${formatMoney(Number(target.expected_price))}` : ""
                }`}
              >
                <div className="flex flex-wrap items-end gap-3">
                  <label className={`space-y-1 ${LABEL}`}>
                    Expected price
                    <input
                      key={`${target.id}-${target.expected_price ?? ""}`}
                      defaultValue={target.expected_price == null ? "" : String(Math.round(Number(target.expected_price)))}
                      inputMode="numeric"
                      aria-label={`Expected price for ${p.short_name}`}
                      className="block h-11 w-36 rounded-xl border border-ov-line bg-ov-card px-3 text-[15px] text-ov-text tabular-nums outline-none focus:border-ov-muted"
                      onBlur={(e) => {
                        const raw = e.target.value.trim();
                        const next = raw === "" ? null : Number(raw.replace(/[^\d.]/g, ""));
                        if (next != null && !Number.isFinite(next)) return;
                        const current = target.expected_price == null ? null : Number(target.expected_price);
                        if (next === current) return;
                        editTarget.mutate({ targetId: target.id, expectedPrice: next });
                      }}
                    />
                  </label>
                  <Select
                    value={String(target.priority)}
                    onValueChange={(v) => editTarget.mutate({ targetId: target.id, priority: Number(v) })}
                  >
                    <SelectTrigger className="h-11 w-44 rounded-xl border-ov-line bg-ov-card text-[15px] shadow-none" aria-label="Priority">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[1, 2, 3].map((n) => (
                        <SelectItem key={n} value={String(n)}>
                          {PRIORITY_LABELS[n]} priority
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </PlayerRow>
            );
          })}
          {(targets.data?.length ?? 0) === 0 && (
            <li className="py-10 text-[15px] text-ov-muted">
              Your wishlist is empty. Add players from Search or Suggestions.
            </li>
          )}
        </ul>
      </TabsContent>

      <TabsContent value="suggestions" className="mt-0 space-y-10">
        <section aria-labelledby="transfer-needs">
          <h3 id="transfer-needs" className={`mb-2 ${LABEL}`}>Needs</h3>
          {topNeeds.map((need) => (
            <button
              key={need.position}
              type="button"
              onClick={() => applyNeed(need)}
              aria-label={`Find ${need.position}`}
              aria-pressed={shortlistPosition === need.position}
              className={SLIM_ROW}
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="size-1.5 shrink-0 rounded-full bg-ov-warn" aria-hidden />
                <span className="min-w-0">
                  <span className="block">{need.label} · {need.lineup ? "Starter" : "Best"} {need.bestOverall ?? "–"} OVR, club level {level ?? "–"}</span>
                  <span className={`mt-1 block ${LABEL}`}>{needCoverText(need)}</span>
                </span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-ov-muted" aria-hidden />
            </button>
          ))}
          {topNeeds.length === 0 && (
            <p className="border-b border-ov-line py-4 text-[15px]">
              {NO_URGENT_NEEDS}
              <span className={`mt-1 block ${LABEL}`}>
                Every key position is covered at the club's level{level == null ? "" : ` (${level})`}.
              </span>
            </p>
          )}
        </section>

        <section aria-labelledby="transfer-suggested">
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <h3 id="transfer-suggested" className={LABEL}>
              {shortlistPosition ? `Suggested ${shortlistPosition} targets` : "Suggested targets"}
            </h3>
            <div className="text-right">
              <label className={`inline-flex min-h-11 items-center gap-2 ${LABEL} ${withinBudget.enabled ? "" : "opacity-60"}`}>
                <input
                  type="checkbox"
                  checked={withinBudget.checked}
                  disabled={!withinBudget.enabled}
                  aria-describedby={withinBudget.hint ? "within-budget-hint" : undefined}
                  onChange={(e) => setWantsWithinBudget(e.target.checked)}
                  className="h-4 w-4 accent-[var(--ov-text)]"
                />
                Within budget
              </label>
              {withinBudget.hint && (
                <p id="within-budget-hint" className={LABEL}>
                  {withinBudget.hint}
                </p>
              )}
            </div>
          </div>
          <ul className="border-t border-ov-line">
            {suggestions.slice(0, 6).map((player) => (
              <PlayerRow key={player.id} player={player} {...rowActions(player)} />
            ))}
            {suggestions.length === 0 && (
              <li className="py-10 text-[15px] text-ov-muted">
                {suggestionResults.isFetching ? "Loading players…" : "No suitable players found."}
              </li>
            )}
          </ul>
        </section>

        <section aria-labelledby="transfer-expiring">
          <div className="flex items-center justify-between gap-4">
            <h3 id="transfer-expiring" className={LABEL}>Expiring contracts</h3>
            {expiring.length > 6 ? (
              <Link to="/karrierer/$id/trup" params={{ id }} search={{ contract: "expiring" }} className={TEXT_BUTTON}>
                See all ({expiring.length})
              </Link>
            ) : (
              <span className={`inline-flex min-h-11 items-center ${LABEL}`}>Within the next season</span>
            )}
          </div>
          <ul className="border-t border-ov-line">
            {expiring.slice(0, 6).map((row) => (
              <li key={row.player.id}>
                <Link
                  to="/karrierer/$id/spiller/$playerId"
                  params={{ id, playerId: row.player.id }}
                  aria-label={`Renew ${row.player.name}`}
                  className={`${SLIM_ROW} min-h-[72px]`}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{row.player.name}</span>
                    <span className={`mt-1 block ${LABEL}`}>
                      {row.position ?? "Position not set"} · {row.current?.overall ?? "–"} OVR · {row.current?.age ?? "–"} yrs
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 text-ov-muted">Renew <ArrowRight className="size-4" aria-hidden /></span>
                </Link>
              </li>
            ))}
            {expiring.length === 0 && (
              <li className="py-10 text-[15px] text-ov-muted">No contracts expire this season.</li>
            )}
          </ul>
        </section>
      </TabsContent>
      <SignPlayerDialog
        careerId={id}
        seasonId={activeSeasonId}
        seasonLabel={seasons.find((season) => season.id === activeSeasonId)?.label ?? null}
        player={signing}
        budget={budget}
        onOpenChange={(open) => {
          if (!open) setSigning(null);
        }}
      />
      </Tabs>
    </div>
  );
}

function growthOf(player: MarketPlayer): number {
  return (player.potential ?? 0) - (player.overall ?? 0);
}

function pricePerPoint(player: MarketPlayer): string | null {
  const value = Number(player.value_eur ?? 0);
  if (!player.overall || value <= 0) return null;
  return formatMoney(Math.round(value / player.overall));
}

/**
 * One player: name, position and value on the left, OVR on the right and one
 * add button. Tapping the row opens the detail view, where signing lives.
 */
function PlayerRow({
  player,
  delta,
  isTarget,
  pending,
  onToggle,
  onSign,
  footer,
  children,
}: {
  player: MarketPlayer;
  delta: number | null;
  isTarget: boolean;
  pending: boolean;
  onToggle: () => void;
  onSign: () => void;
  footer?: string;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const value = formatMoney(player.value_eur == null ? null : Number(player.value_eur));
  return (
    <li className="border-b border-ov-line">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={`${player.short_name}, details`}
          className="overview-row grid min-h-[72px] grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-3 text-left text-[15px]"
        >
          <span className="min-w-0">
            <span className="block truncate font-medium">{player.short_name}</span>
            <span className="mt-1 block truncate text-[13px] text-ov-muted">
              {player.positions.slice(0, 3).join(" · ") || "–"} · {value}
            </span>
            {footer && <span className="mt-1 block truncate text-[13px] text-ov-muted">{footer}</span>}
          </span>
          <span className="flex shrink-0 items-baseline gap-2">
            <span className="text-xl tabular-nums">{player.overall ?? "–"}</span>
            <span className="text-[13px] text-ov-muted">OVR</span>
          </span>
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={onToggle}
          aria-pressed={isTarget}
          aria-label={isTarget ? "Remove from wishlist" : "Add to wishlist"}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-ov-line text-ov-text transition-colors duration-200 hover:bg-ov-card disabled:opacity-50"
        >
          {isTarget ? <Check className="size-4" strokeWidth={1.75} aria-hidden /> : <Plus className="size-4" strokeWidth={1.75} aria-hidden />}
        </button>
      </div>
      {open && (
        <div className="space-y-4 pb-6 pt-1 text-[13px] text-ov-muted">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
            <PlayerAvatar name={player.short_name} src={player.face_url} size="sm" />
            <p className="min-w-0 truncate">
              {player.club_name ?? "No club"} · {player.league_name ?? "–"}
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-x-4 gap-y-3 sm:grid-cols-6">
            {[
              ["Age", player.age ?? "–"],
              ["POT", displayPotential(player.overall, player.potential) ?? "–"],
              ["vs. squad", delta == null ? "–" : delta > 0 ? `+${delta}` : delta],
              ["Wage", formatWage(player.wage_eur == null ? null : Number(player.wage_eur))],
              ["Contract", player.contract_until ?? "–"],
              ["Foot", player.preferred_foot === "Left" ? "Left" : "Right"],
              ["PAC", player.pace ?? "–"],
              ["SHO", player.shooting ?? "–"],
              ["PAS", player.passing ?? "–"],
              ["DRI", player.dribbling ?? "–"],
              ["DEF", player.defending ?? "–"],
              ["PHY", player.physic ?? "–"],
            ].map(([label, stat]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd className={`mt-0.5 text-[15px] tabular-nums ${label === "vs. squad" && delta != null && delta > 0 ? "text-ov-accent" : "text-ov-text"}`}>{stat}</dd>
              </div>
            ))}
          </dl>
          <p className="flex flex-wrap gap-x-3 gap-y-1">
            {growthOf(player) > 0 && <span className="text-ov-accent">+{growthOf(player)} growth</span>}
            {pricePerPoint(player) && <span>{pricePerPoint(player)} per OVR point</span>}
            {player.release_clause_eur != null && (
              <span>Release clause {formatMoney(Number(player.release_clause_eur))}</span>
            )}
          </p>
          {children}
          <button
            type="button"
            onClick={onSign}
            aria-label={`Sign ${player.short_name}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-ov-line px-4 text-[15px] text-ov-text transition-colors duration-200 hover:bg-ov-card"
          >
            <UserPlus className="size-4 text-ov-muted" strokeWidth={1.75} aria-hidden /> Sign player
          </button>
        </div>
      )}
    </li>
  );
}
