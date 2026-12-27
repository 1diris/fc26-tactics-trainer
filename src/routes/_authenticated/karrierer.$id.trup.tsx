import { contractEndYear, contractSortValue, squadRole } from "@/lib/import-photos";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowDownWideNarrow, ArrowLeft, ArrowRight, ArrowUpNarrowWide, ArrowUpRight, ChevronDown, Search, SlidersHorizontal, Upload, UserPlus } from "lucide-react";
import { careerDataQuery } from "@/lib/career-queries";
import {
  averageOf,
  buildSquad,
  contractYear,
  isContractExpiring,
  seasonStartYear,
  sortedSeasons,
  squadHeadline,
  type SquadRow,
} from "@/lib/squad";
import { POSITION_GROUPS, formatMoney, formatWage } from "@/lib/football";
import { autoMatchSquad } from "@/lib/fc-match.functions";
import { reviewFlags } from "@/lib/fc-auto-match";
import { FcMatchDialog } from "@/components/fc-match-dialog";
import { SellPlayerDialog } from "@/components/sell-player-dialog";
import { EmptySquad } from "@/components/empty-squad";
import { AddPlayerDialog } from "@/components/add-player-dialog";
import { STARTING_SQUAD_NOTE } from "@/lib/starting-squad";
import { PlayerAvatar } from "@/components/player-avatar";

export const Route = createFileRoute("/_authenticated/karrierer/$id/trup")({
  staticData: { sitemap: false },
  validateSearch: (search: Record<string, unknown>): { contract?: "expiring" } =>
    search["contract"] === "expiring" ? { contract: "expiring" } : {},
  head: () => ({
    meta: [
      { title: "Squad — Career Chronicles" },
      {
        name: "description",
        content:
          "Your entire FC 26 squad in one table: overall, potential, age, market value, wage and contract expiry.",
      },
      { property: "og:title", content: "Squad — Career Chronicles" },
      {
        property: "og:description",
        content: "Sort and filter your FC 26 squad by position, age, potential and value.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SquadPage,
});

type SortKey =
  | "name"
  | "position"
  | "overall"
  | "potential"
  | "age"
  | "market_value"
  | "wage"
  | "contract"
  | "status";

const columns: { key: SortKey; label: string; numeric?: boolean }[] = [
  { key: "name", label: "Player" },
  { key: "position", label: "Pos" },
  { key: "overall", label: "OVR", numeric: true },
  { key: "potential", label: "POT", numeric: true },
  { key: "age", label: "Age", numeric: true },
  { key: "market_value", label: "Value", numeric: true },
  { key: "wage", label: "Wage", numeric: true },
  { key: "contract", label: "Contract", numeric: true },
  { key: "status", label: "Status" },
];

/** Group labels in the design language of the dashboard. */
const GROUPS: { key: string; label: string }[] = [
  { key: "alle", label: "All" },
  { key: "Målmand", label: "Goalkeeper" },
  { key: "Forsvar", label: "Defence" },
  { key: "Midtbane", label: "Midfield" },
  { key: "Angreb", label: "Attack" },
];

function groupOfPosition(position: string | null): string {
  if (!position) return "Ukendt";
  for (const [group, list] of Object.entries(POSITION_GROUPS)) {
    if (list.includes(position)) return group;
  }
  return "Ukendt";
}

function groupLabel(group: string): string {
  return GROUPS.find((entry) => entry.key === group)?.label ?? "Unknown";
}

/** Match status as plain text; amber only when the user has something to do. */
function StatusBadge({ row, review }: { row: SquadRow; review?: string | undefined }) {
  if (review) return <span title={review} className="text-ov-warn">Needs review</span>;
  return row.fc ? <span>Matched</span> : <span className="text-ov-warn">Unmatched</span>;
}

type ContractStatus = { label: string; tone: "danger" | "warn" | "muted" };

function contractStatus(row: SquadRow, seasonLabel: string | null): ContractStatus | null {
  const startYear = seasonLabel ? seasonStartYear(seasonLabel) : null;
  const text = row.current?.contract_until ?? null;
  // "9m" or "2y 9m" from the game is kept as written and placed by the season it ends in.
  const year = contractYear(text) ?? contractEndYear(text, startYear);
  if (year === null) return null;
  const shown = contractYear(text) === null && text ? text : String(year);
  if (startYear === null) return { label: shown, tone: "muted" };
  if (year <= startYear) return { label: `${shown} · expiring`, tone: "danger" };
  if (year <= startYear + 1) return { label: `${shown} · soon`, tone: "warn" };
  return { label: shown, tone: "muted" };
}

function sortValue(row: SquadRow, key: SortKey, startYear: number | null): string | number | null {
  switch (key) {
    case "name":
      return row.player.name.toLowerCase();
    case "position":
      return row.position ?? "";
    case "status":
      return row.fc ? 1 : 0;
    case "contract":
      return contractSortValue(row.current?.contract_until, startYear);
    case "potential":
      return row.potential;
    case "market_value":
      return row.estimatedValue;
    default:
      return row.current?.[key] ?? null;
  }
}

function toNumber(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function SquadPage() {
  const { id } = useParams({ from: "/_authenticated/karrierer/$id/trup" });
  const { data } = useSuspenseQuery(careerDataQuery(id));
  const onlyExpiring = Route.useSearch().contract === "expiring";
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("alle");
  const [ageMin, setAgeMin] = useState("");
  const [ageMax, setAgeMax] = useState("");
  const [ovrMin, setOvrMin] = useState("");
  const [ovrMax, setOvrMax] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("overall");
  const [asc, setAsc] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [matchTarget, setMatchTarget] = useState<SquadRow | null>(null);
  const [sellTarget, setSellTarget] = useState<SquadRow | null>(null);
  const [addingPlayer, setAddingPlayer] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [hiddenCols, setHiddenCols] = useState<SortKey[]>([]);
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(COLS_STORAGE_KEY);
      if (saved) setHiddenCols(JSON.parse(saved));
      else if (window.innerWidth < 768) setHiddenCols(["age", "market_value", "wage", "contract"]);
    } catch {
      /* ignore */
    }
  }, []);
  const toggleCol = (key: SortKey) => {
    setHiddenCols((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      try {
        window.localStorage.setItem(COLS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };
  const show = (key: SortKey) => !hiddenCols.includes(key);

  const queryClient = useQueryClient();
  const runAutoMatch = useServerFn(autoMatchSquad);

  const autoMatch = useMutation({
    mutationFn: () => runAutoMatch({ data: { careerId: id } }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["career", id] });
      if (result.checked === 0) toast.success("All players are already matched.");
      else
        toast.success(
          `${result.matched} of ${result.checked} players matched automatically.` +
            (result.review > 0 ? ` ${result.review} need review.` : "") +
            (result.remaining - result.review > 0
              ? ` ${result.remaining - result.review} have no database player.`
              : ""),
        );
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const seasons = sortedSeasons(data.seasons);
  const activeSeason =
    seasons.find((season) => season.id === data.career.current_season_id) ?? seasons[0];

  const all = useMemo(
    () =>
      buildSquad(
        data.seasons,
        data.players,
        data.snapshots,
        activeSeason?.id ?? null,
        data.fcPlayers,
      ).filter((row) => row.current !== null),
    [data, activeSeason?.id],
  );

  // Existing links are only flagged here; nothing is changed without the user.
  // Ages are compared with database age plus the seasons played so far.
  const seasonsPlayed = Math.max(0, seasons.findIndex((season) => season.id === activeSeason?.id));
  const reviews = useMemo(
    () =>
      reviewFlags(
        all.map((row) => ({
          id: row.player.id,
          name: row.player.name,
          age: row.current?.age ?? null,
          seasonsPlayed,
          position: row.position,
          source: row.player.fc_match_source ?? null,
          match: row.fc,
        })),
      ),
    [all, seasonsPlayed],
  );
  const [onlyReview, setOnlyReview] = useState(false);
  const showOnlyReview = onlyReview && reviews.size > 0;

  const ageRangeInvalid =
    toNumber(ageMin) !== null && toNumber(ageMax) !== null && toNumber(ageMin)! > toNumber(ageMax)!;
  const ovrRangeInvalid =
    toNumber(ovrMin) !== null && toNumber(ovrMax) !== null && toNumber(ovrMin)! > toNumber(ovrMax)!;

  const rows = useMemo(() => {
    const minAge = toNumber(ageMin);
    const maxAge = toNumber(ageMax);
    const minOvr = toNumber(ovrMin);
    const maxOvr = toNumber(ovrMax);

    const startYear = activeSeason ? seasonStartYear(activeSeason.label) : null;
    const filtered = all.filter((row) => {
      if (onlyExpiring && !isContractExpiring(row, startYear)) return false;
      if (showOnlyReview && !reviews.has(row.player.id)) return false;
      const matchesSearch = row.player.name.toLowerCase().includes(search.trim().toLowerCase());
      const groupPositions = group === "alle" ? null : POSITION_GROUPS[group];
      const matchesGroup =
        !groupPositions || (row.position ? groupPositions.includes(row.position) : false);
      const age = row.current?.age ?? null;
      const matchesAge =
        (minAge === null || (age !== null && age >= minAge)) &&
        (maxAge === null || (age !== null && age <= maxAge));
      const overall = row.current?.overall ?? null;
      const matchesOvr =
        (minOvr === null || (overall !== null && overall >= minOvr)) &&
        (maxOvr === null || (overall !== null && overall <= maxOvr));
      return matchesSearch && matchesGroup && matchesAge && matchesOvr;
    });

    return filtered.sort((a, b) => {
      const left = sortValue(a, sortKey, startYear);
      const right = sortValue(b, sortKey, startYear);
      if (left === null && right === null) return 0;
      if (left === null) return 1;
      if (right === null) return -1;
      const result = left < right ? -1 : left > right ? 1 : 0;
      return asc ? result : -result;
    });
  }, [all, search, group, ageMin, ageMax, ovrMin, ovrMax, sortKey, asc, onlyExpiring, activeSeason, showOnlyReview, reviews]);

  const selected = useMemo(
    () => all.find((row) => row.player.id === selectedId) ?? null,
    [all, selectedId],
  );

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) setAsc(!asc);
    else {
      setSortKey(key);
      setAsc(key === "name" || key === "position" || key === "age");
    }
  };

  const changeSort = (key: SortKey) => {
    setSortKey(key);
    setAsc(key === "name" || key === "position" || key === "age");
  };

  function resetFilters() {
    setSearch("");
    setGroup("alle");
    setAgeMin("");
    setAgeMax("");
    setOvrMin("");
    setOvrMax("");
  }

  if (selected) {
    return (
      <>
        <PlayerDetailPanel
          careerId={id}
          row={selected}
          review={reviews.get(selected.player.id)}
          seasonLabel={activeSeason?.label ?? null}
          onBack={() => setSelectedId(null)}
          onMatch={() => setMatchTarget(selected)}
          onSell={() => setSellTarget(selected)}
        />
        <Dialogs
          careerId={id}
          data={data}
          matchTarget={matchTarget}
          setMatchTarget={setMatchTarget}
          sellTarget={sellTarget}
          setSellTarget={setSellTarget}
        />
      </>
    );
  }

  const avg = (values: (number | null | undefined)[]) => {
    const list = values.filter((v): v is number => typeof v === "number");
    return list.length ? (list.reduce((s, v) => s + v, 0) / list.length).toFixed(1) : "–";
  };
  // Same Avg. OVR as Overview: loaned-out players are counted but not averaged.
  const headline = squadHeadline(all);
  const avgOvr = headline.avgOvr != null ? headline.avgOvr.toFixed(1) : "–";
  const avgPot = avg(all.map((r) => r.potential));
  const startYear = activeSeason?.label ? seasonStartYear(activeSeason.label) : null;

  const LINE_GROUPS: { key: string; label: string }[] = [
    { key: "Målmand", label: "Goalkeepers" },
    { key: "Forsvar", label: "Defenders" },
    { key: "Midtbane", label: "Midfielders" },
    { key: "Angreb", label: "Attackers" },
    { key: "Ukendt", label: "Unknown" },
  ];
  const grouped = LINE_GROUPS.map((g) => ({
    ...g,
    rows: rows.filter((r) => groupOfPosition(r.position) === g.key),
  })).filter((g) => g.rows.length > 0);

  const SEGMENTS = [
    { key: "alle", label: "All" },
    { key: "Målmand", label: "GK" },
    { key: "Forsvar", label: "DEF" },
    { key: "Midtbane", label: "MID" },
    { key: "Angreb", label: "ATT" },
  ];
  const tableCols: { key: SortKey; label: string }[] = [
    { key: "name", label: "Player" },
    { key: "age", label: "Age" },
    { key: "overall", label: "OVR" },
    { key: "potential", label: "POT" },
    { key: "market_value", label: "Value" },
    { key: "wage", label: "Wage/wk" },
    { key: "contract", label: "Contract" },
  ];
  const visibleCols = tableCols.filter((c) => show(c.key));
  const controlClass =
    "h-11 rounded-xl border border-ov-line bg-ov-card px-3 text-[15px] text-ov-text placeholder:text-ov-muted outline-none transition-colors duration-200 focus:border-ov-muted";
  const quietButton =
    "inline-flex min-h-11 items-center gap-2 rounded-xl border border-ov-line px-4 text-[15px] text-ov-text transition-colors duration-200 hover:bg-ov-card disabled:opacity-50";
  const slimRow =
    "overview-row flex min-h-14 w-full items-center justify-between gap-4 border-b border-ov-line py-3 text-left text-[15px]";
  const activeFilters =
    (group !== "alle" ? 1 : 0) + (ageMin || ageMax ? 1 : 0) + (ovrMin || ovrMax ? 1 : 0);

  if (data.players.length === 0) return <EmptySquad careerId={id} />;

  if (all.length === 0) {
    return (
      <section className="py-8 text-ov-text">
        <h2 className="text-xl font-medium">No players yet</h2>
        <p className="mt-3 max-w-md text-[15px] leading-relaxed text-ov-muted">
          Take photos of the Status and Finance tabs. TV photos work.
        </p>
        <Link
          to="/karrierer/$id/import"
          params={{ id }}
          className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-ov-accent px-5 text-[15px] font-medium text-ov-bg sm:w-auto"
        >
          <Upload className="size-4" strokeWidth={1.75} aria-hidden /> Import squad photos
        </Link>
      </section>
    );
  }

  return (
    <div className="space-y-10 text-ov-text">
      <section aria-labelledby="squad-heading" className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
        <div className="min-w-0">
          <h2 id="squad-heading" className="text-[13px] text-ov-muted">Squad</h2>
          <p className="mt-2 text-[15px] leading-relaxed">
            {headline.label} · Avg. OVR {avgOvr} · Avg. POT {avgPot}
          </p>
        </div>
        <Link to="/karrierer/$id/import" params={{ id }} className={`${quietButton} shrink-0`}>
          <Upload className="h-4 w-4 text-ov-muted" strokeWidth={1.75} aria-hidden /> Import
        </Link>
      </section>

      <section aria-label="Squad list" className="space-y-2">
        {/* One row: search and a single Filters button. */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ov-muted" strokeWidth={1.75} aria-hidden />
            <input
              placeholder="Search player…"
              value={search}
              aria-label="Search player"
              onChange={(event) => setSearch(event.target.value)}
              className={`${controlClass} w-full pl-10`}
            />
          </div>
          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="squad-filters"
            onClick={() => setFiltersOpen(!filtersOpen)}
            className={quietButton}
          >
            <SlidersHorizontal className="h-4 w-4 text-ov-muted" strokeWidth={1.75} aria-hidden /> Filters
            {activeFilters > 0 && <span className="text-[13px] text-ov-muted">{activeFilters}</span>}
          </button>
        </div>

        {filtersOpen && (
          <div id="squad-filters" className="space-y-6 border-b border-ov-line py-6">
            <div>
              <p className="mb-2 text-[13px] text-ov-muted">Position</p>
              <div className="flex flex-wrap gap-2">
                {SEGMENTS.map((entry) => (
                  <button
                    key={entry.key}
                    type="button"
                    aria-pressed={group === entry.key}
                    onClick={() => setGroup(entry.key)}
                    className={`min-h-11 rounded-xl border px-4 text-[15px] transition-colors duration-200 ${
                      group === entry.key ? "border-ov-text text-ov-text" : "border-ov-line text-ov-muted hover:text-ov-text"
                    }`}
                  >
                    {entry.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="squad-sort" className="mb-2 block text-[13px] text-ov-muted">Sort</label>
              <div className="flex flex-wrap gap-2">
                <select
                  id="squad-sort"
                  value={sortKey}
                  onChange={(event) => changeSort(event.target.value as SortKey)}
                  className={controlClass}
                >
                  <option value="overall">OVR</option>
                  <option value="potential">POT</option>
                  <option value="age">Age</option>
                  <option value="market_value">Value</option>
                  <option value="contract">Contract</option>
                  {!["overall", "potential", "age", "market_value", "contract"].includes(sortKey) && (
                    <option value={sortKey}>{tableCols.find((c) => c.key === sortKey)?.label ?? sortKey}</option>
                  )}
                </select>
                <button type="button" onClick={() => setAsc(!asc)} className={quietButton}>
                  {asc ? <ArrowUpNarrowWide className="h-4 w-4 text-ov-muted" strokeWidth={1.75} aria-hidden /> : <ArrowDownWideNarrow className="h-4 w-4 text-ov-muted" strokeWidth={1.75} aria-hidden />}
                  {asc ? "Low → High" : "High → Low"}
                </button>
              </div>
            </div>

            <div>
              <p className="mb-2 text-[13px] text-ov-muted">Age and OVR</p>
              <div className="flex flex-wrap gap-2">
                {[
                  ["Age min", ageMin, setAgeMin, ageRangeInvalid],
                  ["Age max", ageMax, setAgeMax, ageRangeInvalid],
                  ["OVR min", ovrMin, setOvrMin, ovrRangeInvalid],
                  ["OVR max", ovrMax, setOvrMax, ovrRangeInvalid],
                ].map(([label, value, setter, invalid]) => (
                  <input
                    key={label as string}
                    inputMode="numeric"
                    placeholder={label as string}
                    aria-label={label as string}
                    value={value as string}
                    onChange={(e) => (setter as (v: string) => void)(e.target.value)}
                    className={`${controlClass} w-24 ${invalid ? "border-ov-warn" : ""}`}
                  />
                ))}
              </div>
              {(ageRangeInvalid || ovrRangeInvalid) && (
                <p className="mt-2 text-[13px] text-ov-warn">Min cannot be higher than max.</p>
              )}
            </div>

            <fieldset>
              <legend className="mb-2 text-[13px] text-ov-muted">Columns</legend>
              <div className="flex flex-wrap gap-2">
                {tableCols
                  .filter((c) => c.key !== "name")
                  .map((c) => (
                    <label
                      key={c.key}
                      className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-4 text-[15px] transition-colors duration-200 ${
                        show(c.key) ? "border-ov-text text-ov-text" : "border-ov-line text-ov-muted"
                      }`}
                    >
                      <input type="checkbox" className="sr-only" checked={show(c.key)} onChange={() => toggleCol(c.key)} />
                      {c.label}
                    </label>
                  ))}
              </div>
            </fieldset>

            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => autoMatch.mutate()} disabled={autoMatch.isPending} className={quietButton}>
                {autoMatch.isPending ? "Matching…" : "Auto-match squad"}
              </button>
              <button type="button" onClick={resetFilters} className="min-h-11 px-3 text-[15px] text-ov-muted transition-colors duration-200 hover:text-ov-text">
                Reset
              </button>
            </div>
          </div>
        )}

        {reviews.size > 0 && (
          <button
            type="button"
            aria-pressed={showOnlyReview}
            onClick={() => setOnlyReview(!showOnlyReview)}
            className={slimRow}
          >
            <span className="flex min-w-0 items-center gap-3">
              <span className="size-1.5 shrink-0 rounded-full bg-ov-warn" aria-hidden />
              <span>
                {showOnlyReview
                  ? "Show all players"
                  : `${reviews.size} ${reviews.size === 1 ? "player needs" : "players need"} review`}
              </span>
            </span>
            <ArrowRight className="size-4 shrink-0 text-ov-muted" aria-hidden />
          </button>
        )}

        {showOnlyReview && (
          <p className="pt-3 text-[13px] text-ov-muted">
            Database match is uncertain. Open a player to confirm or change it.
          </p>
        )}

        {onlyExpiring && (
          <Link to="/karrierer/$id/trup" params={{ id }} className={slimRow}>
            <span className="min-w-0">
              Showing {rows.length} expiring {rows.length === 1 ? "contract" : "contracts"} · Show all players
            </span>
            <ArrowRight className="size-4 shrink-0 text-ov-muted" aria-hidden />
          </Link>
        )}

        {/* List: no outer card, thin dividers. */}
        {rows.length === 0 ? (
          <p className="py-10 text-[15px] text-ov-muted">No players match the filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[15px]" style={{ minWidth: `${150 + (visibleCols.length - 1) * 72}px` }}>
              <thead>
                <tr className="border-b border-ov-line text-[13px] text-ov-muted">
                  {visibleCols.map((column) => (
                    <th
                      key={column.key}
                      scope="col"
                      className={`py-3 font-normal ${column.key === "name" ? "sticky left-0 z-10 bg-ov-bg pr-4 text-left" : "pl-4 text-right"}`}
                    >
                      <button type="button" className="min-h-11 transition-colors duration-200 hover:text-ov-text" onClick={() => toggleSort(column.key)}>
                        {column.label}
                        {sortKey === column.key ? (asc ? " ↑" : " ↓") : ""}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              {grouped.map((g) => (
                <tbody key={g.key}>
                  <tr>
                    <td colSpan={visibleCols.length} className="pb-2 pt-8 text-[13px] text-ov-muted">
                      {g.label}
                    </td>
                  </tr>
                  {g.rows.map((row) => {
                    const ovr = row.current?.overall ?? null;
                    const pot = row.potential;
                    const year = contractEndYear(row.current?.contract_until, startYear);
                    const expiring = year !== null && startYear !== null && year <= startYear;
                    return (
                      <tr
                        key={row.player.id}
                        onClick={() => setSelectedId(row.player.id)}
                        className="group cursor-pointer border-b border-ov-line transition-colors duration-200 hover:bg-ov-card"
                      >
                        <td className="sticky left-0 z-10 bg-ov-bg py-3 pr-4 transition-colors duration-200 group-hover:bg-ov-card">
                          <button
                            type="button"
                            className="block min-h-11 w-full text-left"
                            onClick={(event) => {
                              event.stopPropagation();
                              setSelectedId(row.player.id);
                            }}
                          >
                            <span className="block font-medium">{row.player.name}</span>
                            <span className="mt-1 block text-[13px] text-ov-muted">
                              {row.position ?? "Position not set"}
                              {row.onLoan && <span> · On loan</span>}
                              {reviews.has(row.player.id) && (
                                <span title={reviews.get(row.player.id)} className="text-ov-warn"> · Needs review</span>
                              )}
                            </span>
                          </button>
                        </td>
                        {show("age") && <td className="py-3 pl-4 text-right tabular-nums text-ov-muted">{row.current?.age ?? "–"}</td>}
                        {show("overall") && <td className="py-3 pl-4 text-right text-xl tabular-nums">{ovr ?? "–"}</td>}
                        {show("potential") && <td className="py-3 pl-4 text-right tabular-nums">
                          {pot == null ? (
                            <span className="text-ov-muted">–</span>
                          ) : ovr !== null && pot > ovr ? (
                            <span className="inline-flex items-center gap-0.5 text-ov-accent">
                              {pot}
                              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                            </span>
                          ) : (
                            <span className="text-ov-muted">{pot}</span>
                          )}
                        </td>}
                        {show("market_value") && <td className="py-3 pl-4 text-right tabular-nums">{formatMoney(row.estimatedValue)}{row.current?.market_value == null && row.estimatedValue != null ? " (est.)" : ""}</td>}
                        {show("wage") && <td className="py-3 pl-4 text-right tabular-nums text-ov-muted">{formatWage(row.current?.wage)}</td>}
                        {show("contract") && <td className="py-3 pl-4 text-right tabular-nums text-ov-muted">
                          <span className="inline-flex items-center gap-2">
                            {expiring && <span className="h-1.5 w-1.5 rounded-full bg-ov-warn" aria-hidden />}
                            {year ?? row.current?.contract_until ?? "–"}
                          </span>
                        </td>}
                      </tr>
                    );
                  })}
                </tbody>
              ))}
            </table>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 text-[13px] text-ov-muted">
          <span>
            Showing {rows.length} of {all.length} players
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-ov-warn" aria-hidden /> Contract expires this season
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ArrowUpRight className="h-3.5 w-3.5 text-ov-accent" aria-hidden /> Room to grow
            </span>
          </div>
        </div>
      </section>

      <details className="ov-section border-t border-ov-line">
        <summary>Squad distribution and wages <ChevronDown className="ov-chevron size-4" aria-hidden /></summary>
        <div className="grid gap-6 pb-6 sm:grid-cols-4">
          {([{ label: "Goalkeeper", group: "Målmand" }, { label: "Defence", group: "Forsvar" }, { label: "Midfield", group: "Midtbane" }, { label: "Attack", group: "Angreb" }] as const).map(({ label, group }) => {
            const groupRows = all.filter((row) => row.position && (POSITION_GROUPS[group] ?? []).includes(row.position));
            const average = averageOf(groupRows.map((row) => row.current?.overall));
            return <p key={group} className="text-[15px]">{label}<span className="mt-1 block text-[13px] text-ov-muted">{groupRows.length} players · Avg. OVR {average != null ? Math.round(average) : "–"}</span></p>;
          })}
        </div>
        <p className="border-t border-ov-line py-4 text-[15px] text-ov-muted">Wages / week <span className="ml-2 tabular-nums text-ov-text">{formatMoney(all.reduce((sum, row) => sum + (row.current?.wage ?? 0), 0) || null)}</span></p>
      </details>

      {data.career.starting_squad_at && (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
          <p className="min-w-0 text-[13px] leading-snug text-ov-muted">{STARTING_SQUAD_NOTE}</p>
          <button
            type="button"
            onClick={() => setAddingPlayer(true)}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-ov-line px-4 text-[15px] text-ov-text transition-colors duration-200 hover:bg-ov-card"
          >
            <UserPlus className="size-4 text-ov-muted" strokeWidth={1.75} aria-hidden /> Add player
          </button>
        </div>
      )}
      <AddPlayerDialog
        careerId={id}
        seasonId={activeSeason?.id ?? null}
        ownedFcIds={data.players.flatMap((player) => (player.fc_player_id ? [player.fc_player_id] : []))}
        open={addingPlayer}
        onOpenChange={setAddingPlayer}
      />

      <Dialogs
        careerId={id}
        data={data}
        matchTarget={matchTarget}
        setMatchTarget={setMatchTarget}
        sellTarget={sellTarget}
        setSellTarget={setSellTarget}
      />
    </div>
  );
}

const COLS_STORAGE_KEY = "cc-squad-hidden-cols";

function PlayerDetailPanel({
  careerId,
  row,
  review,
  seasonLabel,
  onBack,
  onMatch,
  onSell,
}: {
  careerId: string;
  row: SquadRow;
  review?: string | undefined;
  seasonLabel: string | null;
  onBack: () => void;
  onMatch: () => void;
  onSell: () => void;
}) {
  const contract = contractStatus(row, seasonLabel);
  const originalOvr = row.fc?.overall ?? null;
  const currentOvr = row.current?.overall ?? null;
  const growth = originalOvr !== null && currentOvr !== null ? currentOvr - originalOvr : null;

  const stats: { label: string; value: React.ReactNode }[] = [
    { label: "OVR", value: currentOvr ?? "–" },
    { label: "POT", value: row.potential ?? "–" },
    { label: "Age", value: row.current?.age ?? "–" },
    { label: row.current?.market_value == null && row.estimatedValue != null ? "Value (est.)" : "Value", value: formatMoney(row.estimatedValue) },
    { label: "Wage", value: formatWage(row.current?.wage) },
    { label: "Contract", value: contract?.label ?? row.current?.contract_until ?? "–" },
    { label: "Group", value: groupLabel(groupOfPosition(row.position)) },
    ...(squadRole(row.current?.stats) ? [{ label: "Squad role", value: squadRole(row.current?.stats) }] : []),
  ];

  const quiet =
    "inline-flex min-h-11 items-center rounded-xl border border-ov-line px-4 text-[15px] text-ov-text transition-colors duration-200 hover:bg-ov-card";

  return (
    <div className="space-y-10 text-ov-text">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-11 items-center gap-2 text-[15px] text-ov-muted transition-colors duration-200 hover:text-ov-text"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden /> Back to squad
      </button>

      <section>
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4">
          <PlayerAvatar name={row.player.name} src={row.fc?.face_url} size="lg" />
          <div className="min-w-0">
            <h2 className="truncate text-xl font-medium tracking-[-0.02em]">{row.player.name}</h2>
            <p className="mt-1 text-[13px] text-ov-muted">
              {row.position ?? "Position not set"}
              {row.onLoan ? " · On loan" : ""} ·{" "}
              <StatusBadge row={row} review={review} />
            </p>
          </div>
          <p className="flex shrink-0 items-baseline gap-2">
            <span className="text-[48px] font-light leading-none tracking-[-0.04em] tabular-nums">{currentOvr ?? "–"}</span>
            <span className="text-[13px] text-ov-muted">OVR</span>
          </p>
        </div>

        <dl className="mt-8 grid grid-cols-2 gap-x-6 sm:grid-cols-3">
          {stats.slice(1).map((stat) => (
            <div key={stat.label} className="border-b border-ov-line py-4">
              <dt className="text-[13px] text-ov-muted">{stat.label}</dt>
              <dd className="mt-1 text-[15px] tabular-nums">{stat.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h3 className="text-[13px] text-ov-muted">Career development</h3>
        <p className="mt-2 flex flex-wrap items-center gap-3 text-[15px]">
          <span className="text-ov-muted">FC 26 start {originalOvr ?? "–"}</span>
          <ArrowRight className="h-4 w-4 text-ov-muted" aria-hidden />
          <span>Career now {currentOvr ?? "–"}</span>
          {growth !== null && growth !== 0 && (
            <span className={`tabular-nums ${growth > 0 ? "text-ov-accent" : "text-ov-muted"}`}>
              {growth > 0 ? "+" : ""}
              {growth}
            </span>
          )}
        </p>
        {review && <p className="mt-4 text-[13px] text-ov-warn">Needs review: {review}</p>}
        <p className={`mt-4 text-[13px] ${row.fc ? "text-ov-muted" : "text-ov-warn"}`}>
          {row.fc ? `Matched with ${row.fc.short_name} (${row.fc.overall}/${row.fc.potential})` : "No FC 26 match yet."}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" className={quiet} onClick={onMatch}>
            {row.fc ? "Change match" : "Match player"}
          </button>
          <Link to="/karrierer/$id/spiller/$playerId" params={{ id: careerId, playerId: row.player.id }} className={quiet}>
            Full profile
          </Link>
          <button type="button" className={`${quiet} text-ov-danger`} onClick={onSell}>
            Sell player
          </button>
        </div>
      </section>
    </div>
  );
}

function Dialogs({
  careerId,
  data,
  matchTarget,
  setMatchTarget,
  sellTarget,
  setSellTarget,
}: {
  careerId: string;
  data: { career: { transfer_budget: number | string | null } };
  matchTarget: SquadRow | null;
  setMatchTarget: (row: SquadRow | null) => void;
  sellTarget: SquadRow | null;
  setSellTarget: (row: SquadRow | null) => void;
}) {
  return (
    <>
      {matchTarget && (
        <FcMatchDialog
          careerId={careerId}
          playerId={matchTarget.player.id}
          playerName={matchTarget.player.name}
          currentMatch={matchTarget.fc}
          open
          onOpenChange={(next) => {
            if (!next) setMatchTarget(null);
          }}
        />
      )}

      <SellPlayerDialog
        careerId={careerId}
        playerId={sellTarget?.player.id ?? null}
        playerName={sellTarget?.player.name ?? null}
        suggestedFee={sellTarget?.estimatedValue ?? null}
        valueIsEstimated={sellTarget?.current?.market_value == null && sellTarget?.estimatedValue != null}
        budget={data.career.transfer_budget == null ? null : Number(data.career.transfer_budget)}
        onOpenChange={(next) => {
          if (!next) setSellTarget(null);
        }}
      />
    </>
  );
}
