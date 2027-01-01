import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowRight, ChevronDown, Copy, Download, MoreHorizontal } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { PitchView, type PitchNode } from "@/components/tactics/pitch-view";
import { careerDataQuery, savedLineupQuery } from "@/lib/career-queries";
import { deleteTactic, getTactic, listTactics, saveTactic } from "@/lib/tactics.functions";
import { buildSquad, seasonStartYear, sortedSeasons, type SquadRow } from "@/lib/squad";
import {
  FORMATIONS,
  TACTIC_SETTING_GROUPS,
  defaultSettings,
  findFormation,
  positionFit,
  type TacticSettings,
} from "@/lib/formations";
import {
  findRole,
  normalizeRoles,
  roleHint,
  rolesFor,
  type RoleFocus,
  type RoleMastery,
  type SlotRole,
} from "@/lib/roles";
import { decodeTactic, encodeTactic } from "@/lib/tactic-code";
import { EmptySquad } from "@/components/empty-squad";
import { emptyPositions, lineupAverageAge, lineupLineAverages, suggestLineup, type LineupSuggestion } from "@/lib/lineup";
import { biggestSquadNeed, needCoverText, NO_URGENT_NEEDS, savedPositions } from "@/lib/squad-needs";
import { TACTICAL_VISIONS } from "@/lib/tactical-visions";
import { TacticLoadGuard } from "@/lib/tactic-load-guard";
import { pitchPlayerName } from "@/lib/pitch-display-name";
import { coverAt, coverLabel, coveringPlayers, ratingAt, slotBackups } from "@/lib/position-cover";
import { depthLayout } from "@/lib/depth-layout";

const PITCH_VIEW_KEY = "cc:tactics-pitch-view";

export const Route = createFileRoute("/_authenticated/karrierer/$id/taktik")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Tactics — Career Chronicles" }, { name: "description", content: "Build and save your Career Mode formations, player roles and team tactics." }, { property: "og:title", content: "Tactics — Career Chronicles" }, { property: "og:description", content: "Plan your lineup and manage team tactics." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: TacticsPage,
});

function TacticsPage() {
  const { id } = useParams({ from: "/_authenticated/karrierer/$id/taktik" });
  const { data } = useSuspenseQuery(careerDataQuery(id));
  const queryClient = useQueryClient();
  const fetchTactic = useServerFn(getTactic);
  const persist = useServerFn(saveTactic);
  const fetchTacticList = useServerFn(listTactics);
  const removeTactic = useServerFn(deleteTactic);

  const seasons = sortedSeasons(data.seasons);
  const seasonId = data.career.current_season_id ?? seasons[0]?.id ?? null;

  const [tacticName, setTacticName] = useState("Standard");
  const [newName, setNewName] = useState("");
  const [renameName, setRenameName] = useState("");
  const [nameDialog, setNameDialog] = useState<"none" | "new" | "rename">("none");

  const tacticListQuery = useQuery({
    queryKey: ["tactic-list", id, seasonId],
    queryFn: () => fetchTacticList({ data: { careerId: id, seasonId } }),
  });

  const tacticQuery = useQuery({
    queryKey: ["tactic", id, seasonId, tacticName],
    queryFn: () => fetchTactic({ data: { careerId: id, seasonId, name: tacticName } }),
  });

  // Squad needs follow the saved lineup, not unsaved edits, as on Overview and Transfers.
  const savedLineup = useQuery(savedLineupQuery(id, seasonId));

  const loadGuard = useRef(new TacticLoadGuard());
  const loadKey = JSON.stringify([id, seasonId, tacticName]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const lineupLoaded = loadedKey === loadKey && tacticQuery.isSuccess && !tacticQuery.isFetching;
  const [formation, updateFormation] = useState("4-3-3");
  const [lineup, updateLineup] = useState<Record<string, string | null>>({});
  const [settings, updateSettings] = useState<TacticSettings>(() => defaultSettings());
  const [roles, updateRoles] = useState<Record<string, SlotRole>>({});
  const [notes, updateNotes] = useState("");
  const setFormation: typeof updateFormation = (value) => { loadGuard.current.edit(loadKey); updateFormation(value); };
  const setLineup: typeof updateLineup = (value) => { loadGuard.current.edit(loadKey); updateLineup(value); };
  const setSettings: typeof updateSettings = (value) => { loadGuard.current.edit(loadKey); updateSettings(value); };
  const setRoles: typeof updateRoles = (value) => { loadGuard.current.edit(loadKey); updateRoles(value); };
  const setNotes: typeof updateNotes = (value) => { loadGuard.current.edit(loadKey); updateNotes(value); };
  const [activeSlot, setActiveSlot] = useState<string | null>(null);
  const isMobile = useIsMobile();
  const [suggestion, setSuggestion] = useState<LineupSuggestion | null>(null);
  const [tab, setTab] = useState("team");
  const [activeVision, setActiveVision] = useState<string | null>(null);
  const [importCode, setImportCode] = useState("");
  const [benchSearch, setBenchSearch] = useState("");
  // Starts as "Starting XI" on the server and the first render; the saved choice is read afterwards.
  const [pitchView, setPitchViewState] = useState<"xi" | "depth">("xi");
  useEffect(() => {
    try {
      if (window.localStorage.getItem(PITCH_VIEW_KEY) === "depth") setPitchViewState("depth");
    } catch {
      // Storage unavailable: keep the default.
    }
  }, []);
  function setPitchView(next: "xi" | "depth") {
    setPitchViewState(next);
    try {
      window.localStorage.setItem(PITCH_VIEW_KEY, next);
    } catch {
      // Storage unavailable: the choice lasts for this visit only.
    }
  }
  const [benchSort, setBenchSort] = useState<"ovr" | "age" | "position" | "name">("ovr");

  useEffect(() => {
    const tactic = tacticQuery.data;
    const ready = tacticQuery.isSuccess && !tacticQuery.isFetching;
    const apply = loadGuard.current.consume(loadKey, ready);
    if (!ready) return;
    setLoadedKey(loadKey);
    if (!apply) return;
    setSuggestion(null);
    if (!tactic) {
      updateFormation("4-3-3");
      updateLineup({});
      updateRoles({});
      updateSettings(defaultSettings());
      updateNotes("");
      return;
    }
    const stored = (tactic.settings as (TacticSettings & { roles?: unknown }) | null) ?? {};
    const { roles: storedRoles, ...rest } = stored as Record<string, unknown>;
    updateFormation(tactic.formation);
    updateLineup((tactic.lineup as Record<string, string | null>) ?? {});
    updateSettings({ ...defaultSettings(), ...(rest as TacticSettings) });
    updateRoles(
      normalizeRoles(
        findFormation(tactic.formation).slots,
        (storedRoles as Record<string, SlotRole> | undefined) ?? null,
      ),
    );
    updateNotes(tactic.notes ?? "");
  }, [loadKey, tacticQuery.data, tacticQuery.isSuccess, tacticQuery.isFetching]);

  const rows = useMemo(
    () => buildSquad(data.seasons, data.players, data.snapshots, seasonId, data.fcPlayers),
    [data, seasonId],
  );
  const rowById = useMemo(() => new Map(rows.map((row) => [row.player.id, row])), [rows]);

  const shape = findFormation(formation);
  const usedIds = new Set(Object.values(lineup).filter(Boolean) as string[]);

  useEffect(() => {
    updateRoles((prev) => normalizeRoles(shape.slots, prev));
  }, [formation]);

  const tacticList = tacticListQuery.data ?? [];
  const activeTactic = tacticList.find((item) => item.name === tacticName) ?? null;

  function currentPayload(name: string) {
    return {
      careerId: id,
      seasonId,
      name,
      formation,
      lineup,
      settings,
      roles,
      notes: notes.trim() ? notes.trim() : null,
    };
  }

  function refreshTactics() {
    queryClient.invalidateQueries({ queryKey: ["tactic", id, seasonId] });
    queryClient.invalidateQueries({ queryKey: ["tactic-list", id, seasonId] });
  }

  const saveMutation = useMutation({
    mutationFn: () => persist({ data: currentPayload(tacticName) }),
    onSuccess: () => {
      toast.success("Tactics saved");
      refreshTactics();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const saveAsMutation = useMutation({
    mutationFn: (name: string) => persist({ data: currentPayload(name) }),
    onSuccess: (_result, name) => {
      toast.success(`Saved as "${name}"`);
      setTacticName(name);
      setNameDialog("none");
      setNewName("");
      refreshTactics();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const renameMutation = useMutation({
    mutationFn: async (name: string) => {
      await persist({ data: currentPayload(name) });
      if (activeTactic) await removeTactic({ data: { id: activeTactic.id } });
      return name;
    },
    onSuccess: (name) => {
      toast.success(`Renamed to "${name}"`);
      setTacticName(name);
      setNameDialog("none");
      setRenameName("");
      refreshTactics();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!activeTactic) throw new Error("Nothing to delete");
      await removeTactic({ data: { id: activeTactic.id } });
    },
    onSuccess: () => {
      toast.success("Tactic deleted");
      const next = tacticList.find((item) => item.name !== tacticName);
      setTacticName(next?.name ?? "Standard");
      refreshTactics();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  function coveredPositions(row: SquadRow | null | undefined): string[] {
    if (!row) return [];
    const list = new Set<string>();
    if (row.position) list.add(row.position);
    for (const position of row.fc?.positions ?? []) list.add(position.trim().toUpperCase());
    return [...list];
  }

  const hints = shape.slots
    .map((slot) => {
      const row = lineup[slot.id] ? rowById.get(lineup[slot.id]!) : null;
      if (!row) return null;
      const hint = roleHint(slot.position, roles[slot.id], coveredPositions(row));
      return hint
        ? { slotId: slot.id, text: `${slot.position} – ${row.player.name}: ${hint}` }
        : null;
    })
    .filter((value): value is { slotId: string; text: string } => Boolean(value));

  function assign(slotId: string, playerId: string | null) {
    setLineup((prev) => {
      const next: Record<string, string | null> = { ...prev };
      if (playerId) {
        for (const [key, value] of Object.entries(next)) {
          if (value === playerId) next[key] = null;
        }
      }
      next[slotId] = playerId;
      return next;
    });
  }

  function swapSlotPlayers(sourceSlotId: string, targetSlotId: string) {
    if (sourceSlotId === targetSlotId) return;
    setLineup((prev) => ({
      ...prev,
      [sourceSlotId]: prev[targetSlotId] ?? null,
      [targetSlotId]: prev[sourceSlotId] ?? null,
    }));
  }

  function handleDropOnSlot(
    targetSlotId: string,
    payload: { playerId: string; sourceSlotId: string | null },
  ) {
    if (payload.sourceSlotId) {
      swapSlotPlayers(payload.sourceSlotId, targetSlotId);
    } else {
      assign(targetSlotId, payload.playerId);
    }
  }

  function handleDropOnBench(event: React.DragEvent) {
    event.preventDefault();
    try {
      const raw = event.dataTransfer.getData("application/json");
      if (!raw) return;
      const payload = JSON.parse(raw) as { playerId: string; sourceSlotId: string | null };
      if (!payload.sourceSlotId) return;
      setLineup((prev) => ({ ...prev, [payload.sourceSlotId!]: null }));
    } catch {
      // Ignore malformed drag payloads.
    }
  }

  function setSlotRole(slotId: string, position: string, roleId: string) {
    const found = findRole(position, roleId);
    if (!found) return;
    setRoles((prev) => ({
      ...prev,
      [slotId]: {
        role: found.id,
        focus: found.focuses.includes(prev[slotId]?.focus as RoleFocus)
          ? prev[slotId]!.focus
          : found.focuses.includes("Balanced")
            ? "Balanced"
            : found.focuses[0]!,
        mastery: prev[slotId]?.mastery ?? "base",
      },
    }));
  }

  function setSlotFocus(slotId: string, focus: RoleFocus) {
    setRoles((prev) => {
      const current = prev[slotId];
      if (!current) return prev;
      return { ...prev, [slotId]: { ...current, focus } };
    });
  }

  function setSlotMastery(slotId: string, mastery: RoleMastery) {
    setRoles((prev) => {
      const current = prev[slotId];
      if (!current) return prev;
      return { ...prev, [slotId]: { ...current, mastery } };
    });
  }

  function autoFill() {
    if (!lineupLoaded) return;
    const result = suggestLineup(shape, rows);
    setLineup(result.lineup);
    setRoles((prev) => normalizeRoles(shape.slots, { ...result.roles, ...prev }));
    setSuggestion(result);
    setActiveSlot(null);
    toast.success("Strongest lineup suggested");
  }

  const startersOvr = shape.slots
    .map((slot) => rowById.get(lineup[slot.id] ?? "")?.current?.overall)
    .filter((value): value is number => typeof value === "number");
  const avgOvr =
    startersOvr.length > 0
      ? Math.round(startersOvr.reduce((sum, value) => sum + value, 0) / startersOvr.length)
      : null;
  const outOfPosition = shape.slots.filter((slot) => {
    const row = rowById.get(lineup[slot.id] ?? "");
    return row ? positionFit(slot.position, row.position) === "out" : false;
  }).length;

  const filled = shape.slots.filter((slot) => lineup[slot.id]).length;
  const emptySlots = shape.slots.length - filled;
  const emptyList = emptyPositions(shape.slots, lineup);
  const firstEmptySlot = shape.slots.find((slot) => !lineup[slot.id]);
  const lineAverages = lineupLineAverages(shape.slots, lineup, rowById);
  const avgAge = lineupAverageAge(shape.slots, lineup, rowById);

  function numValue(key: string, fallback: number) {
    const raw = Number(settings[key]);
    return Number.isFinite(raw) ? raw : fallback;
  }

  const bench = rows
    .filter((row) => !usedIds.has(row.player.id))
    .sort((a, b) => (b.current?.overall ?? 0) - (a.current?.overall ?? 0));

  const visibleBench = useMemo(() => {
    const query = benchSearch.trim().toLowerCase();
    const filtered = query
      ? bench.filter((row) => row.player.name.toLowerCase().includes(query))
      : bench;
    if (benchSort === "ovr") return filtered;
    return [...filtered].sort((a, b) => {
      if (benchSort === "age") {
        const aAge = a.current?.age ?? Number.POSITIVE_INFINITY;
        const bAge = b.current?.age ?? Number.POSITIVE_INFINITY;
        return aAge - bAge;
      }
      if (benchSort === "position") {
        return (a.position ?? "~").localeCompare(b.position ?? "~");
      }
      return a.player.name.localeCompare(b.player.name);
    });
  }, [bench, benchSearch, benchSort]);

  // Backups per slot and the spacing for the Depth view (derived, nothing stored).
  const backupsBySlot = slotBackups(shape.slots, lineup, rows);
  const depthSpacing = depthLayout(shape.slots);

  const nodes: PitchNode[] = shape.slots.map((slot) => {
    const row = lineup[slot.id] ? rowById.get(lineup[slot.id]!) : undefined;
    const spacing = depthSpacing.slots[slot.id];
    return {
      backups: (backupsBySlot[slot.id]?.shown ?? []).map((backup) => ({
        id: backup.row.player.id,
        name: pitchPlayerName(backup.row.player.name),
        rating: backup.cover.rating,
      })),
      ...(spacing ? { depthY: spacing.y, depthWidth: spacing.width } : {}),
      id: slot.id,
      position: slot.position,
      x: slot.x,
      y: slot.y,
      playerId: row?.player.id ?? null,
      playerName: row ? pitchPlayerName(row.player.name) : null,
      playerFullName: row?.player.name ?? null,
      faceUrl: row?.fc?.face_url ?? null,
      overall: row ? ratingAt(row, slot.position) : null,
      roleLabel: findRole(slot.position, roles[slot.id]?.role)?.label ?? "—",
      mastery: roles[slot.id]?.mastery ?? "base",
      fit: row ? positionFit(slot.position, row.position) : null,
    };
  });

  const code = encodeTactic({ formation, lineup, roles, settings });
  const masteryCount = shape.slots.filter(
    (slot) => (roles[slot.id]?.mastery ?? "base") !== "base",
  ).length;
  const activeSlotShape = activeSlot ? shape.slots.find((slot) => slot.id === activeSlot) : null;

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Tactic code copied");
    } catch {
      toast.error("Could not copy the code");
    }
  }

  function importTactic() {
    const parsed = decodeTactic(importCode);
    if (!parsed) {
      toast.error("Invalid tactic code");
      return;
    }
    const nextShape = findFormation(parsed.formation);
    setFormation(nextShape.name);
    setLineup(parsed.lineup);
    setRoles(normalizeRoles(nextShape.slots, parsed.roles));
    setSettings({ ...defaultSettings(), ...parsed.settings });
    setSuggestion(null);
    setImportCode("");
    setTab("team");
    toast.success(`Tactic imported (${nextShape.name})`);
  }

  // --- Depth chart + recommendation (derived, nothing stored) ---
  const depthRows = shape.slots.map((slot) => {
    const row = lineup[slot.id] ? rowById.get(lineup[slot.id]!) : undefined;
    // Every backup for the position; the starter is rated for this slot.
    const backups = backupsBySlot[slot.id]?.total ?? 0;
    return { slot, row, ovr: row ? ratingAt(row, slot.position) : null, backups };
  });
  const topXiOvr = Math.max(0, ...depthRows.map((d) => d.ovr ?? 0));
  const filledOvrs = depthRows.map((d) => d.ovr).filter((v): v is number => v !== null);
  const lowestXiOvr = filledOvrs.length ? Math.min(...filledOvrs) : null;
  const weakSlotIds = new Set(
    depthRows
      .filter(
        (d) =>
          d.row &&
          ((positionFit(d.slot.position, d.row.position) === "out" && !coverAt(d.row, d.slot.position)) ||
            (d.ovr !== null && d.ovr === lowestXiOvr && lowestXiOvr < topXiOvr)),
      )
      .map((d) => d.slot.id),
  );
  const lineName = (pos: string) => {
    if (["RB", "LB", "RWB", "LWB"].includes(pos)) return { plural: "Full backs", short: "full backs" };
    if (pos === "CB") return { plural: "Centre backs", short: "centre backs" };
    if (pos === "GK") return { plural: "Goalkeepers", short: "goalkeepers" };
    if (["CDM", "CM", "CAM"].includes(pos)) return { plural: "Central midfielders", short: "midfielders" };
    if (["RW", "LW", "RM", "LM"].includes(pos)) return { plural: "Wingers", short: "wingers" };
    return { plural: "Strikers", short: "strikers" };
  };
  const recTarget =
    [...depthRows].filter((d) => d.row).sort((a, b) => (a.ovr ?? 0) - (b.ovr ?? 0) || a.backups - b.backups)[0] ??
    null;
  const recLine = recTarget ? lineName(recTarget.slot.position) : null;
  const seasonLabel = seasons.find((season) => season.id === seasonId)?.label ?? null;
  const squadNeed = biggestSquadNeed(rows, seasonLabel ? seasonStartYear(seasonLabel) : null, savedPositions(savedLineup.data));
  const lineupSubtitle = suggestion ? "Suggested lineup — natural positions first" : tacticQuery.data && JSON.stringify(lineup) === JSON.stringify(tacticQuery.data.lineup) ? "Your saved lineup" : filled > 0 ? "Your current lineup" : "Choose players or use Suggest lineup";
  const pitchNodes = nodes.map((n) => ({
    ...n,
    tone: !n.playerId
      ? ("normal" as const)
      : weakSlotIds.has(n.id)
        ? ("weak" as const)
        : n.overall !== null && n.overall === topXiOvr
          ? ("top" as const)
          : ("normal" as const),
  }));
  const PRIORITY = ["4-3-3", "4-2-3-1", "4-4-2", "3-5-2"];
  const formationOptions = [
    ...PRIORITY.filter((n) => FORMATIONS.some((f) => f.name === n)),
    ...FORMATIONS.map((f) => f.name).filter((n) => !PRIORITY.includes(n)),
  ];
  const LABEL = "text-[13px] text-ov-muted";
  const CONTROL = "h-11 rounded-xl border-ov-line bg-ov-card text-[15px] shadow-none";
  const SECONDARY =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-ov-line px-4 text-[15px] text-ov-text transition-colors duration-200 hover:bg-ov-card disabled:opacity-40";
  const PRIMARY =
    "inline-flex min-h-11 items-center justify-center rounded-xl bg-ov-accent px-5 text-[15px] font-medium text-ov-bg transition-opacity duration-200 hover:opacity-90 disabled:opacity-50";
  const SLIM_ROW =
    "overview-row flex min-h-14 w-full items-center justify-between gap-4 border-b border-ov-line py-3 text-left text-[15px]";
  const TAB =
    "relative min-h-11 flex-none rounded-none border-0 bg-transparent px-0 text-[15px] font-normal text-ov-muted shadow-none transition-colors duration-200 hover:text-ov-text data-[state=active]:bg-transparent data-[state=active]:font-medium data-[state=active]:text-ov-text data-[state=active]:shadow-none after:absolute after:inset-x-0 after:bottom-0 after:hidden after:h-0.5 after:rounded-t-full after:bg-ov-accent data-[state=active]:after:block";
  const TAB_LIST = "flex h-auto w-full justify-start gap-7 overflow-x-auto rounded-none border-b border-ov-line bg-transparent p-0";

  return (
    <div className="space-y-10 text-ov-text">
      <section aria-labelledby="tactics-heading" className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
        <div className="min-w-0">
          <h2 id="tactics-heading" className={LABEL}>Tactics</h2>
          <p className="mt-2 text-[15px]">{lineupSubtitle}</p>
        </div>
        <div>
          <p className={`mb-1.5 ${LABEL}`}>Formation</p>
          <Select
            value={formation}
            onValueChange={(value) => {
              setFormation(value);
              setSuggestion(null);
              setActiveSlot(null);
            }}
          >
            <SelectTrigger className={`${CONTROL} w-32`} aria-label="Select formation">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {formationOptions.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </section>

      {data.players.length === 0 && <EmptySquad careerId={id} />}

      {rows.length === 0 && data.players.length > 0 && (
        <p className="text-[15px] text-ov-muted">
          Import your squad first, then you can place the players on the pitch.
        </p>
      )}

      {/* 1. Pitch */}
      <section aria-label="Pitch" className="mx-auto w-full max-w-[560px]">
        <div role="group" aria-label="Pitch view" className="mb-3 grid grid-cols-2 gap-1 rounded-xl border border-ov-line p-1">
          {(
            [
              ["xi", "Starting XI"],
              ["depth", "Depth"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={pitchView === value}
              onClick={() => setPitchView(value)}
              className={`min-h-11 rounded-lg text-[15px] transition-colors duration-200 ${
                pitchView === value ? "bg-ov-control text-ov-text" : "text-ov-muted hover:text-ov-text"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <PitchView
          depth={pitchView === "depth"}
          depthHeight={depthSpacing.height}
          nodes={pitchNodes}
          selectedId={activeSlot}
          onSelect={(slotId) => {
            setActiveSlot(slotId);
          }}
          onDropOnSlot={handleDropOnSlot}
        />
        <div className={`mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 ${LABEL}`}>
          <span className="flex items-center gap-1.5">
            <i className="h-2.5 w-2.5 rounded-full border-2 border-ov-text" /> Top rated
          </span>
          <span className="flex items-center gap-1.5">
            <i className="h-2.5 w-2.5 rounded-full border-2 border-ov-warn" /> Weak spot
          </span>
          <span className="ml-auto touch-pitch-hint">Tap a position to change player</span>
          <span className="ml-auto desktop-pitch-hint">Tap or drag a position to edit</span>
        </div>
      </section>

      {/* 2. Suggest lineup and Save tactics */}
      <section aria-label="Lineup actions" className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className={SECONDARY} onClick={autoFill} disabled={rows.length === 0 || !lineupLoaded}>
            Suggest lineup
          </button>
          <button
            type="button"
            className={PRIMARY}
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending ? "Saving…" : "Save tactics"}
          </button>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <Select value={tacticName} onValueChange={setTacticName}>
            <SelectTrigger className={`${CONTROL} w-full`} aria-label="Select tactic">
              <SelectValue placeholder="Standard" />
            </SelectTrigger>
            <SelectContent>
              {(tacticList.length > 0 ? tacticList.map((item) => item.name) : [tacticName]).map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DropdownMenu>
            <DropdownMenuTrigger
              className="inline-flex size-11 items-center justify-center rounded-xl border border-ov-line text-ov-text transition-colors duration-200 hover:bg-ov-card"
              aria-label="Tactic actions"
            >
              <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onSelect={() => {
                  setNewName("");
                  setNameDialog("new");
                }}
              >
                Save as new
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!activeTactic}
                onSelect={() => {
                  setRenameName(tacticName);
                  setNameDialog("rename");
                }}
              >
                Rename
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-ov-danger focus:text-ov-danger"
                disabled={!activeTactic || tacticList.length <= 1 || deleteMutation.isPending}
                onSelect={() => deleteMutation.mutate()}
              >
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {nameDialog !== "none" && (
          <div className="space-y-2 pt-2">
            <label htmlFor="tactic-name" className={`block ${LABEL}`}>
              {nameDialog === "new" ? "Name for the new tactic" : "New name for this tactic"}
            </label>
            <div className="flex flex-wrap gap-2">
              <Input
                id="tactic-name"
                autoFocus
                value={nameDialog === "new" ? newName : renameName}
                onChange={(event) =>
                  nameDialog === "new" ? setNewName(event.target.value) : setRenameName(event.target.value)
                }
                placeholder="e.g. Home – high press"
                className={`${CONTROL} min-w-0 flex-1`}
              />
              <button
                type="button"
                className={SECONDARY}
                onClick={() => {
                  const value = (nameDialog === "new" ? newName : renameName).trim();
                  if (!value) {
                    toast.error("Enter a name");
                    return;
                  }
                  if (nameDialog === "new") saveAsMutation.mutate(value);
                  else renameMutation.mutate(value);
                }}
                disabled={saveAsMutation.isPending || renameMutation.isPending}
              >
                {nameDialog === "new" ? "Save" : "Rename"}
              </button>
              <button type="button" className={`${SECONDARY} border-transparent text-ov-muted`} onClick={() => setNameDialog("none")}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {suggestion && (
          <div className="space-y-2 pt-4">
            <div className="flex items-start justify-between gap-4">
              <p className="text-[15px]">
                Recommended starting XI ({shape.name})
                <span className={`mt-1 block ${LABEL}`}>Your strongest lineup based on the current squad.</span>
              </p>
              <button type="button" className={`${SECONDARY} border-transparent text-ov-muted`} onClick={() => setSuggestion(null)}>
                Hide
              </button>
            </div>
            <p className={LABEL}>
              Total OVR {suggestion.totalOvr} · Avg OVR {suggestion.avgOvr ?? "–"} · Natural {suggestion.naturalCount} · Secondary {suggestion.okCount} · Out of position {suggestion.outCount}
            </p>
            {suggestion.reasons.length > 0 && (
              <ul className={`space-y-1 ${LABEL}`}>
                {suggestion.reasons.map((reason) => (
                  <li key={reason} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ov-warn" aria-hidden />
                    {reason}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* 3. One line for the weakest position, then the collapsed sections. */}
      <section aria-label="Lineup details">
        {emptyList.length > 0 && (
          <button
            type="button"
            className={`${SLIM_ROW} border-t`}
            onClick={() => setActiveSlot(firstEmptySlot?.id ?? null)}
          >
            <span className="flex min-w-0 items-center gap-3">
              <span className="size-1.5 shrink-0 rounded-full bg-ov-warn" aria-hidden />
              <span className="min-w-0">
                {emptyList.length === 1 ? "Empty position" : "Empty positions"}: {emptyList.join(", ")}
              </span>
            </span>
            <ArrowRight className="size-4 shrink-0 text-ov-muted" aria-hidden />
          </button>
        )}
        {recTarget && recLine && (
          <Link
            to="/karrierer/$id/marked"
            params={{ id }}
            search={{ position: recTarget.slot.position } as never}
            aria-label={`Weakest position in this lineup: ${recTarget.slot.position}. Find ${recLine.short}`}
            title={
              recTarget.backups === 0
                ? `No backup for ${recTarget.slot.position} on the bench — an injury leaves a hole in the XI.`
                : `${recTarget.row?.player.name} at ${recTarget.slot.position} (${recTarget.ovr ?? "–"} OVR) is among the weakest in your XI, with ${recTarget.backups} backup${recTarget.backups === 1 ? "" : "s"}.`
            }
            className={`${SLIM_ROW} ${emptyList.length > 0 ? "" : "border-t"}`}
          >
            <span className="flex min-w-0 items-center gap-3">
              <span className="size-1.5 shrink-0 rounded-full bg-ov-warn" aria-hidden />
              <span className="min-w-0">
                Weakest position: {recTarget.slot.position} · {recTarget.row?.player.name} {recTarget.ovr ?? "–"} OVR,{" "}
                {recTarget.backups === 0 ? "no backup" : `${recTarget.backups} backup${recTarget.backups === 1 ? "" : "s"}`}
              </span>
            </span>
            <ArrowRight className="size-4 shrink-0 text-ov-muted" aria-hidden />
          </Link>
        )}

        <details className={`ov-section ${(recTarget && recLine) || emptyList.length > 0 ? "" : "border-t border-ov-line"}`}>
          <summary>Depth chart <ChevronDown className="ov-chevron size-4" aria-hidden /></summary>
          <div className="overflow-x-auto pb-6">
            <table className="w-full min-w-[320px] text-[15px]">
              <thead>
                <tr className={`border-b border-ov-line ${LABEL}`}>
                  <th className="py-2.5 pr-3 text-left font-normal">Pos</th>
                  <th className="px-2 py-2.5 text-left font-normal">Starter</th>
                  <th className="px-2 py-2.5 text-right font-normal">OVR</th>
                  <th className="py-2.5 pl-3 text-right font-normal">Backups</th>
                </tr>
              </thead>
              <tbody>
                {depthRows.map((d) => (
                  <tr
                    key={d.slot.id}
                    onClick={() => {
                      setActiveSlot(d.slot.id);
                    }}
                    className="cursor-pointer border-b border-ov-line transition-colors duration-200 hover:bg-ov-card"
                  >
                    <td className="py-3 pr-3 text-[13px] text-ov-muted">{d.slot.position}</td>
                    <td className="px-2 py-3">
                      <button type="button" className="min-h-11 text-left" onClick={() => setActiveSlot(d.slot.id)}>
                        {d.row?.player.name ?? <span className="text-ov-muted">Empty</span>}
                      </button>
                    </td>
                    <td className="px-2 py-3 text-right tabular-nums">{d.ovr ?? "–"}</td>
                    <td className="py-3 pl-3 text-right tabular-nums text-ov-muted">
                      <span className="inline-flex items-center gap-2">
                        {d.backups === 0 && <span className="h-1.5 w-1.5 rounded-full bg-ov-warn" aria-hidden />}
                        {d.backups}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>

        <details className="ov-section">
          <summary>Team overview <ChevronDown className="ov-chevron size-4" aria-hidden /></summary>
          <div className="space-y-6 pb-6">
            <p className="text-[15px]">
              {squadNeed ? `${squadNeed.label} is your biggest need` : NO_URGENT_NEEDS}
              <span className={`mt-1 block ${LABEL}`}>
                {squadNeed
                  ? `${needCoverText(squadNeed)}. ${squadNeed.reason}`
                  : "Every key position is covered at the club's level."}
              </span>
            </p>
            <dl className="grid grid-cols-3 gap-x-6 gap-y-4">
              {(
                [
                  ["Defence", lineAverages.defense],
                  ["Midfield", lineAverages.midfield],
                  ["Attack", lineAverages.attack],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <dt className={LABEL}>{label}</dt>
                  <dd className="mt-1 text-[32px] font-light leading-none tracking-[-0.03em] tabular-nums">
                    {typeof value === "number" ? Math.round(value) : "–"}
                  </dd>
                </div>
              ))}
            </dl>
            <dl className="grid grid-cols-3 gap-x-6 gap-y-4 sm:grid-cols-5">
              {(
                [
                  ["GK", lineAverages.gk],
                  ["Avg OVR", avgOvr],
                  ["Avg age", avgAge],
                  ["Filled", `${filled}/11`],
                  ["Out of pos.", outOfPosition],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <dt className={LABEL}>{label}</dt>
                  <dd className="mt-1 text-[15px] tabular-nums">{value ?? "–"}</dd>
                </div>
              ))}
            </dl>
            {emptySlots > 0 && <p className={LABEL}>{emptySlots} empty slot(s)</p>}
            {hints.length > 0 && (
              <ul>
                {hints.map((hint) => (
                  <li key={hint.slotId}>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSlot(hint.slotId);
                      }}
                      className={`${SLIM_ROW} text-[13px] text-ov-muted`}
                    >
                      <span className="flex items-start gap-3">
                        <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-ov-warn" aria-hidden />
                        {hint.text}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </details>

        <details
          className="ov-section"
          onDragOver={(event) => event.preventDefault()}
          onDrop={handleDropOnBench}
        >
          <summary>
            <span>Bench <span className="text-ov-muted">· {bench.length}</span></span>
            <ChevronDown className="ov-chevron size-4" aria-hidden />
          </summary>
          <div className="space-y-3 pb-6">
            <p className={LABEL}>Bench and rest of squad. Drag a player onto the pitch, or tap a position to choose from this list.</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
              <Input
                value={benchSearch}
                onChange={(event) => setBenchSearch(event.target.value)}
                placeholder="Search players…"
                aria-label="Search bench"
                className={CONTROL}
              />
              <Select value={benchSort} onValueChange={(value) => setBenchSort(value as typeof benchSort)}>
                <SelectTrigger className={`${CONTROL} w-full sm:w-56`} aria-label="Sort bench">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ovr">OVR (highest first)</SelectItem>
                  <SelectItem value="age">Age (youngest first)</SelectItem>
                  <SelectItem value="position">Position (A–Z)</SelectItem>
                  <SelectItem value="name">Name (A–Z)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <ul className="max-h-96 overflow-y-auto text-[15px]">
              {visibleBench.map((row) => (
                <li
                  key={row.player.id}
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.setData(
                      "application/json",
                      JSON.stringify({ playerId: row.player.id, sourceSlotId: null }),
                    );
                    event.dataTransfer.effectAllowed = "move";
                  }}
                  className="flex min-h-14 cursor-grab items-center justify-between gap-3 border-b border-ov-line py-2 active:cursor-grabbing"
                >
                  <span className="min-w-0">
                    <span className="block truncate">{row.player.name}</span>
                    <span className={`block ${LABEL}`}>{row.position ?? "Position not set"}{row.onLoan ? " · On loan" : ""}</span>
                  </span>
                  <span className="shrink-0 tabular-nums">{row.current?.overall ?? "–"}</span>
                </li>
              ))}
              {bench.length === 0 && (
                <li className="py-4 text-ov-muted">All players are in the starting lineup.</li>
              )}
              {bench.length > 0 && visibleBench.length === 0 && (
                <li className="py-4 text-ov-muted">No players match your search.</li>
              )}
            </ul>
          </div>
        </details>

        <details className="ov-section">
          <summary>Team tactics <ChevronDown className="ov-chevron size-4" aria-hidden /></summary>
          <div className="pb-6">
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList className={TAB_LIST}>
                <TabsTrigger value="team" className={TAB}>Team tactics</TabsTrigger>
                <TabsTrigger value="export" className={TAB}>Export</TabsTrigger>
              </TabsList>

              <TabsContent value="team" className="mt-6 space-y-6">
                <Field label="Tactical Vision">
                  <div className="flex flex-wrap gap-2">
                    {TACTICAL_VISIONS.map((vision) => (
                      <button
                        key={vision.id}
                        type="button"
                        title={vision.description}
                        aria-pressed={activeVision === vision.id}
                        onClick={() => {
                          setSettings(vision.settings);
                          setActiveVision(vision.id);
                        }}
                        className={`min-h-11 rounded-xl border px-4 text-[15px] transition-colors duration-200 ${
                          activeVision === vision.id
                            ? "border-ov-text text-ov-text"
                            : "border-ov-line text-ov-muted hover:text-ov-text"
                        }`}
                      >
                        {vision.label}
                      </button>
                    ))}
                  </div>
                  {activeVision ? (
                    <p className={LABEL}>
                      {TACTICAL_VISIONS.find((vision) => vision.id === activeVision)?.description}
                    </p>
                  ) : null}
                </Field>

                <Tabs defaultValue="attack">
                  <TabsList className={TAB_LIST}>
                    {TACTIC_SETTING_GROUPS.map((group) => (
                      <TabsTrigger key={group.key} value={group.key} className={TAB}>
                        {group.label}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                  {TACTIC_SETTING_GROUPS.map((group) => (
                    <TabsContent key={group.key} value={group.key} className="grid grid-cols-1 gap-x-6 gap-y-5 pt-5 sm:grid-cols-2">
                      {group.settings.map((item) =>
                        item.kind === "select" ? (
                          <Field key={item.key} label={item.label} className="sm:col-span-2">
                            <Select
                              value={String(settings[item.key] ?? item.options[0]!)}
                              onValueChange={(value) =>
                                setSettings((prev) => ({ ...prev, [item.key]: value }))
                              }
                            >
                              <SelectTrigger className={CONTROL} aria-label={item.label}>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {item.options.map((option) => (
                                  <SelectItem key={option} value={option}>
                                    {option}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </Field>
                        ) : (
                          <Field key={item.key} label={item.label}>
                            <div className="flex min-h-11 items-center gap-3">
                              <Slider
                                aria-label={item.label}
                                min={item.min}
                                max={item.max}
                                step={item.step}
                                value={[numValue(item.key, item.defaultValue)]}
                                onValueChange={([value]) =>
                                  setSettings((prev) => ({
                                    ...prev,
                                    [item.key]: value ?? item.defaultValue,
                                  }))
                                }
                              />
                              <span className="w-8 text-right text-[15px] tabular-nums text-ov-text">
                                {numValue(item.key, item.defaultValue)}
                              </span>
                            </div>
                            <div className={`flex justify-between ${LABEL}`}>
                              <span>{item.minLabel}</span>
                              <span>{item.maxLabel}</span>
                            </div>
                          </Field>
                        ),
                      )}
                    </TabsContent>
                  ))}
                </Tabs>

                <Field label="Notes">
                  <Textarea
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="E.g. instructions for wingers, set-piece takers…"
                    rows={3}
                    className="rounded-xl border-ov-line bg-ov-card text-[15px] shadow-none"
                  />
                </Field>
              </TabsContent>

              <TabsContent value="export" className="mt-6 space-y-6">
                <Field label="Your tactic code">
                  <code className="block w-full break-all rounded-xl border border-ov-line bg-ov-card px-3 py-3 font-mono text-[13px] text-ov-text">
                    {code}
                  </code>
                </Field>

                <button type="button" className={`${SECONDARY} w-full`} onClick={copyCode}>
                  <Copy className="h-4 w-4 text-ov-muted" strokeWidth={1.75} aria-hidden /> Copy tactic code
                </button>

                <Field label="Import tactic code">
                  <div className="flex gap-2">
                    <Input
                      value={importCode}
                      onChange={(event) => setImportCode(event.target.value)}
                      placeholder="fc26-…"
                      aria-label="Import tactic code"
                      className={`${CONTROL} min-w-0 flex-1`}
                    />
                    <button type="button" className={SECONDARY} onClick={importTactic}>
                      <Download className="h-4 w-4 text-ov-muted" strokeWidth={1.75} aria-hidden /> Import
                    </button>
                  </div>
                </Field>

                <p className={LABEL}>
                  Formation {formation} · Filled slots {filled}/11 · Roles with mastery {masteryCount}/11
                </p>
              </TabsContent>
            </Tabs>
          </div>
        </details>
      </section>

      <Sheet
        open={!!activeSlotShape}
        onOpenChange={(open) => {
          if (!open) setActiveSlot(null);
        }}
      >
        <SheetContent
          side={isMobile ? "bottom" : "right"}
          className={
            isMobile
              ? "flex max-h-[85vh] flex-col gap-0 rounded-t-xl border-ov-line bg-ov-card p-0 text-ov-text"
              : "flex w-full flex-col gap-0 border-ov-line bg-ov-card p-0 text-ov-text sm:max-w-[420px]"
          }
        >
          {isMobile && <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-ov-line" />}
          {activeSlotShape && (
            <>
              <SheetHeader className="border-b border-ov-line px-6 py-4 text-left">
                <SheetTitle className="text-ov-text">
                  {activeSlotShape.position}
                  {(() => {
                    const r = rowById.get(lineup[activeSlotShape.id] ?? "");
                    const rating = r ? ratingAt(r, activeSlotShape.position) : null;
                    return r ? ` · ${r.player.name}${rating != null ? ` (${rating})` : ""}` : " · Empty";
                  })()}
                </SheetTitle>
                <SheetDescription className="text-[13px] text-ov-muted">Choose player, role and focus.</SheetDescription>
              </SheetHeader>
              <div className="flex-1 space-y-8 overflow-y-auto px-6 py-6">
                {/* The bench comes first here, so it is one tap away while editing a position. */}
                <SlotPicker
                  slotPosition={activeSlotShape.position}
                  rows={rows}
                  usedIds={usedIds}
                  selectedId={lineup[activeSlotShape.id] ?? null}
                  backupCount={backupsBySlot[activeSlotShape.id]?.total ?? 0}
                  careerId={id}
                  onPick={(playerId) => assign(activeSlotShape.id, playerId)}
                />
                <RoleEditor
                  slotPosition={activeSlotShape.position}
                  value={roles[activeSlotShape.id] ?? null}
                  onRoleChange={(roleId) =>
                    setSlotRole(activeSlotShape.id, activeSlotShape.position, roleId)
                  }
                  onFocusChange={(focus) => setSlotFocus(activeSlotShape.id, focus)}
                  onMasteryChange={(mastery) => setSlotMastery(activeSlotShape.id, mastery)}
                />
              </div>
              <div className="border-t border-ov-line p-4" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
                <button
                  type="button"
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-ov-line text-[15px] text-ov-text transition-colors duration-200 hover:bg-ov-bg"
                  onClick={() => setActiveSlot(null)}
                >
                  Done
                </button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function Field({
  label,
  className = "",
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`space-y-2 ${className}`}>
      <p className="text-[13px] text-ov-muted">{label}</p>
      {children}
    </div>
  );
}

function SlotPicker({
  slotPosition,
  rows,
  usedIds,
  selectedId,
  backupCount,
  careerId,
  onPick,
}: {
  backupCount: number;
  careerId: string;
  slotPosition: string;
  rows: SquadRow[];
  usedIds: Set<string>;
  selectedId: string | null;
  onPick: (playerId: string | null) => void;
}) {
  // Players covering this position first, by their rating here; everyone else stays selectable below.
  const covering = coveringPlayers(rows, slotPosition);
  const coveringIds = new Set(covering.map((entry) => entry.row.player.id));
  const sorted = [
    ...covering.map((entry) => ({ row: entry.row, rating: entry.cover.rating, covers: true })),
    ...rows
      .filter((row) => !coveringIds.has(row.player.id))
      .sort((a, b) => (b.current?.overall ?? -1) - (a.current?.overall ?? -1) || a.player.name.localeCompare(b.player.name))
      .map((row) => ({ row, rating: row.current?.overall ?? null, covers: false })),
  ];

  return (
    <div>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <p className="text-[13px] text-ov-muted">Choose a player for {slotPosition}</p>
        {selectedId && (
          <button type="button" className="min-h-11 text-[15px] text-ov-muted transition-colors duration-200 hover:text-ov-text" onClick={() => onPick(null)}>
            Clear slot
          </button>
        )}
      </div>
      {backupCount === 0 && (
        <div className="flex min-h-11 items-center justify-between gap-3 pb-2 text-[15px]">
          <p className="text-ov-warn">No backup in your squad.</p>
          <Link
            to="/karrierer/$id/marked"
            params={{ id: careerId }}
            search={{ position: slotPosition } as never}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-ov-text underline-offset-4 hover:underline"
          >
            Find {slotPosition} <ArrowRight className="size-4 text-ov-muted" aria-hidden />
          </Link>
        </div>
      )}
      <ul className="max-h-72 overflow-y-auto border-t border-ov-line">
        {sorted.map(({ row, rating, covers }) => {
          return (
            <li key={row.player.id} className="border-b border-ov-line">
              <button
                type="button"
                aria-pressed={row.player.id === selectedId}
                onClick={() => onPick(row.player.id)}
                className={`flex min-h-14 w-full items-center justify-between gap-3 px-2 py-2 text-left text-[15px] text-ov-text transition-colors duration-200 hover:bg-ov-bg ${
                  row.player.id === selectedId ? "bg-ov-bg" : ""
                }`}
              >
                <span className="min-w-0">
                  <span className="block truncate">
                    {row.player.name}
                    {usedIds.has(row.player.id) && row.player.id !== selectedId && (
                      <span className="ml-1 text-[13px] text-ov-muted">(in lineup)</span>
                    )}
                  </span>
                  <span className="block text-[13px] text-ov-muted">
                    <span className={covers ? "" : "text-ov-warn"}>{coverLabel(row, slotPosition)}</span>
                    {row.onLoan ? " · On loan" : ""}
                  </span>
                </span>
                <span className="shrink-0 tabular-nums">{rating ?? "–"}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function RoleEditor({
  slotPosition,
  value,
  onRoleChange,
  onFocusChange,
  onMasteryChange,
}: {
  slotPosition: string;
  value: SlotRole | null;
  onRoleChange: (roleId: string) => void;
  onFocusChange: (focus: RoleFocus) => void;
  onMasteryChange: (mastery: RoleMastery) => void;
}) {
  const options = rolesFor(slotPosition);
  const active = findRole(slotPosition, value?.role) ?? options[0] ?? null;
  if (!active) return null;
  const allFocuses: RoleFocus[] = ["Defend", "Balanced", "Attack"];
  const mastery = value?.mastery ?? "base";

  return (
    <div className="space-y-6">

      <Field label="Role">
        <Select value={active.id} onValueChange={onRoleChange}>
          <SelectTrigger className="h-11 rounded-xl border-ov-line bg-ov-bg text-[15px] shadow-none" aria-label="Select role">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.id} value={option.id}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-[13px] text-ov-muted">{active.description}</p>
      </Field>

      <Field label="Focus">
        <div className="grid grid-cols-3 gap-2">
          {allFocuses.map((focus) => {
            const enabled = active.focuses.includes(focus);
            const isActive = (value?.focus ?? active.focuses[0]) === focus;
            return (
              <button
                key={focus}
                type="button"
                disabled={!enabled}
                onClick={() => onFocusChange(focus)}
                aria-pressed={isActive}
                className={`min-h-11 rounded-xl border px-2 text-[15px] transition-colors duration-200 ${
                  isActive ? "border-ov-text text-ov-text" : "border-ov-line text-ov-muted hover:text-ov-text"
                } ${enabled ? "" : "cursor-not-allowed opacity-35"}`}
              >
                {focus}
              </button>
            );
          })}
        </div>
      </Field>

      <Field label="Role mastery">
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ["base", "Standard"],
              ["+", "Role (+)"],
              ["++", "Role (++)"],
            ] as [RoleMastery, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onMasteryChange(id)}
              aria-pressed={mastery === id}
              className={`min-h-11 rounded-xl border px-2 text-[15px] transition-colors duration-200 ${
                mastery === id ? "border-ov-text text-ov-text" : "border-ov-line text-ov-muted hover:text-ov-text"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </Field>
    </div>
  );
}
