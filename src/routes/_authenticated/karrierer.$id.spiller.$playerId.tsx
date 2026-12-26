import { isOnLoan } from "@/lib/import-photos";
import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { careerDataQuery, playerHistoryQuery } from "@/lib/career-queries";
import { deletePlayer, updatePlayer } from "@/lib/career.functions";
import { sortedSeasons } from "@/lib/squad";
import { formatMoney, formatWage, positionGroup, displayPotential } from "@/lib/football";
import { estimateCareerValue, originalPotential, type FcOriginal } from "@/lib/valuation";
import { FcMatchDialog } from "@/components/fc-match-dialog";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SellPlayerDialog } from "@/components/sell-player-dialog";
import { PositionSelect } from "@/components/position-select";

import { ArrowLeft, Trash2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/karrierer/$id/spiller/$playerId")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Player profile — Career Chronicles" },
      {
        name: "description",
        content:
          "Follow a single player\'s development across seasons: overall, potential, value, wage and contract.",
      },
      { property: "og:title", content: "Player profile — Career Chronicles" },
      {
        property: "og:description",
        content: "Season-by-season development for your FC 26 player.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PlayerPage,
});

// Display names for the position groups.
const GROUP_LABEL: Record<string, string> = {
  Målmand: "Goalkeeper",
  Forsvar: "Defence",
  Midtbane: "Midfield",
  Angreb: "Attack",
  Ukendt: "Unknown",
};

function PlayerPage() {
  const { id, playerId } = useParams({
    from: "/_authenticated/karrierer/$id/spiller/$playerId",
  });
  const { data } = useSuspenseQuery(careerDataQuery(id));
  // Full history is only needed here, so it is fetched per player.
  const { data: allSnapshots } = useSuspenseQuery(playerHistoryQuery(id, playerId));
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const update = useServerFn(updatePlayer);
  const remove = useServerFn(deletePlayer);
  const [editing, setEditing] = useState(false);
  const [matching, setMatching] = useState(false);
  const [selling, setSelling] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);


  const player = data.players.find((entry) => entry.id === playerId);
  const seasons = sortedSeasons(data.seasons);
  const activeSeason =
    seasons.find((season) => season.id === data.career.current_season_id) ?? seasons[0];

  if (!player) {
    return (
      <section className="py-8 text-ov-text">
        <h2 className="text-xl font-medium">Player not found</h2>
        <Link
          to="/karrierer/$id/trup"
          params={{ id }}
          className="mt-6 inline-flex min-h-11 items-center rounded-xl border border-ov-line px-4 text-[15px]"
        >
          Back to squad
        </Link>
      </section>
    );
  }

  const history = seasons
    .map((season) => ({
      season,
      snapshot: allSnapshots.find((entry) => entry.season_id === season.id) ?? null,
    }))
    .filter((entry) => entry.snapshot !== null);

  const current = allSnapshots.find((entry) => entry.season_id === activeSeason?.id) ?? null;

  const fc: FcOriginal | null = player.fc_player_id
    ? ((data.fcPlayers.find((entry) => entry.id === player.fc_player_id) as FcOriginal | undefined) ??
      null)
    : null;
  const potential = displayPotential(current?.overall, originalPotential(fc, current?.potential));
  const estimatedValue = estimateCareerValue({
    currentOverall: current?.overall,
    currentAge: current?.age,
    snapshotValue: current?.market_value,
    position: current?.position ?? player.primary_position,
    fc,
  });

  const overalls = history
    .map((entry) => entry.snapshot?.overall)
    .filter((value): value is number => typeof value === "number");
  const minOvr = overalls.length > 0 ? Math.min(...overalls) : 0;
  const maxOvr = overalls.length > 0 ? Math.max(...overalls) : 0;

  const [form, setForm] = useState({
    name: player.name,
    position: current?.position ?? player.primary_position ?? "",
    overall: current?.overall ?? null,
    potential: current?.potential ?? null,
    age: current?.age ?? null,
    market_value: current?.market_value ?? null,
    wage: current?.wage ?? null,
    contract_until: current?.contract_until ?? "",
  });

  const updateMutation = useMutation({
    mutationFn: () => {
      if (!activeSeason) throw new Error("No active season.");
      return update({
        data: {
          careerId: id,
          playerId,
          seasonId: activeSeason.id,
          values: {
            name: form.name,
            position: form.position || null,
            overall: form.overall,
            potential: form.potential,
            age: form.age,
            market_value: form.market_value,
            wage: form.wage,
            contract_until: form.contract_until || null,
          },
        },
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["career", id] });
      void queryClient.invalidateQueries({ queryKey: ["player-history", id, playerId] });
      setEditing(false);
      toast.success("Player updated.");
    },
    onError: (error) => toast.error(error.message),
  });

  const deleteMutation = useMutation({
    mutationFn: () => remove({ data: { playerId } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["career", id] });
      toast.success("Player deleted.");
      void navigate({ to: "/karrierer/$id/trup", params: { id } });
    },
    onError: (error) => toast.error(error.message),
  });

  const fieldLabel = "text-[13px] font-normal text-ov-muted";
  const fieldInput = "h-11 rounded-xl border-ov-line bg-ov-card text-base sm:text-[15px]";
  const numberInput = (
    field: "overall" | "potential" | "age" | "market_value" | "wage",
    label: string,
  ) => (
    <div className="space-y-2">
      <Label htmlFor={field} className={fieldLabel}>{label}</Label>
      <Input
        id={field}
        type="number"
        inputMode="numeric"
        className={fieldInput}
        value={form[field] ?? ""}
        onChange={(event) =>
          setForm((prev) => ({
            ...prev,
            [field]: event.target.value === "" ? null : Number(event.target.value),
          }))
        }
      />
    </div>
  );

  const quiet =
    "inline-flex min-h-11 items-center gap-2 rounded-xl border border-ov-line px-4 text-[15px] text-ov-text transition-colors duration-200 hover:bg-ov-card";
  const label = "text-[13px] text-ov-muted";
  const position = current?.position ?? player.primary_position ?? null;
  const stats = [
    { label: "Potential (FC 26)", value: potential ?? "–" },
    { label: "Age", value: current?.age ?? "–" },
    { label: current?.market_value == null && estimatedValue != null ? "Value (est.)" : "Value", value: formatMoney(estimatedValue) },
    { label: "Wage", value: formatWage(current?.wage) },
    { label: "Contract", value: current?.contract_until ?? "–" },
  ];

  return (
    <div className="space-y-10 text-ov-text">
      <Link
        to="/karrierer/$id/trup"
        params={{ id }}
        className="inline-flex min-h-11 items-center gap-2 text-[15px] text-ov-muted transition-colors duration-200 hover:text-ov-text"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden /> Squad
      </Link>

      <section>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
          <div className="min-w-0">
            <h2 className="truncate text-xl font-medium tracking-[-0.02em]">{player.name}</h2>
            <p className="mt-1 text-[13px] text-ov-muted">
              {position ?? "Unknown position"}
              {position ? ` · ${GROUP_LABEL[positionGroup(position)] ?? positionGroup(position)}` : ""}
              {isOnLoan(current?.stats) ? " · On loan" : ""}
              {player.nationality ? ` · ${player.nationality}` : ""}
            </p>
          </div>
          <p className="flex shrink-0 items-baseline gap-2">
            <span className="text-[48px] font-light leading-none tracking-[-0.04em] tabular-nums">{current?.overall ?? "–"}</span>
            <span className="text-[13px] text-ov-muted">OVR</span>
          </p>
        </div>

        <dl className="mt-8 grid grid-cols-2 gap-x-6 sm:grid-cols-3">
          {stats.map((stat) => (
            <div key={stat.label} className="border-b border-ov-line py-4">
              <dt className={label}>{stat.label}</dt>
              <dd className="mt-1 text-[15px] tabular-nums">{stat.value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <button type="button" className={quiet} aria-expanded={editing} onClick={() => setEditing(!editing)}>
            {editing ? "Close" : "Edit data"}
          </button>
          <button type="button" className={quiet} onClick={() => setSelling(true)}>
            Sell
          </button>
          <button
            type="button"
            className="inline-flex size-11 items-center justify-center rounded-xl text-ov-muted transition-colors duration-200 hover:text-ov-danger"
            aria-label={`Delete ${player.name}`}
            onClick={() => setConfirmingDelete(true)}
          >
            <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden />
          </button>
        </div>
      </section>

      {editing && (
        <section aria-labelledby="edit-heading">
          <h3 id="edit-heading" className={label}>
            Edit data for {activeSeason?.label ?? "season"}
          </h3>
          <form
            className="mt-4 grid gap-4 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              updateMutation.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="name" className={fieldLabel}>Name</Label>
              <Input
                id="name"
                className={fieldInput}
                value={form.name}
                onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="position" className={fieldLabel}>Position</Label>
              <PositionSelect
                id="position"
                value={form.position}
                suggestFrom={current?.position ?? player.primary_position ?? null}
                allowEmpty
                onChange={(next) => setForm((prev) => ({ ...prev, position: next ?? "" }))}
              />
            </div>
            {numberInput("overall", "Overall")}
            {numberInput("potential", "Potential")}
            {numberInput("age", "Age")}
            {numberInput("market_value", "Market value (€)")}
            {numberInput("wage", "Wage per week (€)")}
            <div className="space-y-2">
              <Label htmlFor="contract" className={fieldLabel}>Contract until</Label>
              <Input
                id="contract"
                className={fieldInput}
                value={form.contract_until}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, contract_until: event.target.value }))
                }
              />
            </div>
            <div className="sm:col-span-2">
              <Button
                type="submit"
                disabled={updateMutation.isPending}
                className="min-h-12 w-full rounded-xl bg-ov-accent px-5 text-[15px] font-medium text-ov-bg shadow-none hover:bg-ov-accent/90 sm:w-auto"
              >
                {updateMutation.isPending ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </form>
        </section>
      )}

      <section aria-labelledby="fc-heading">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
          <div className="min-w-0">
            <h3 id="fc-heading" className={label}>FC 26 data</h3>
            <p className="mt-2 text-[15px] leading-relaxed">
              {fc
                ? `Matched with ${fc.long_name ?? fc.short_name}${player.fc_match_source === "manual" ? " (manually selected)" : " (automatic match)"}`
                : "Not linked to the FC 26 database yet. Match him to see the original potential and an estimated value."}
            </p>
          </div>
          <button type="button" className={`${quiet} shrink-0`} onClick={() => setMatching(true)}>
            {fc ? "Change match" : "Match player"}
          </button>
        </div>
        {fc && (
          <table className="mt-4 w-full text-[15px]">
            <thead>
              <tr className="border-b border-ov-line text-[13px] text-ov-muted">
                <th scope="col" className="py-3 text-left font-normal"><span className="sr-only">Metric</span></th>
                <th scope="col" className="py-3 pl-4 text-right font-normal">FC 26 start</th>
                <th scope="col" className="py-3 pl-4 text-right font-normal">Your career</th>
              </tr>
            </thead>
            <tbody>
              {[
                { label: "OVR", original: fc.overall ?? "–", now: current?.overall ?? "–" },
                { label: "POT", original: displayPotential(fc.overall, fc.potential) ?? "–", now: potential ?? "–" },
                { label: "Age", original: fc.age ?? "–", now: current?.age ?? "–" },
                { label: current?.market_value == null && estimatedValue != null ? "Value (est.)" : "Value", original: formatMoney(fc.value_eur), now: formatMoney(estimatedValue) },
                { label: "Club", original: fc.club_name ?? "–", now: data.career.club },
              ].map((entry) => (
                <tr key={entry.label} className="border-b border-ov-line">
                  <th scope="row" className="py-3 text-left font-normal text-ov-muted">{entry.label}</th>
                  <td className="py-3 pl-4 text-right tabular-nums text-ov-muted">{entry.original}</td>
                  <td className="py-3 pl-4 text-right tabular-nums">{entry.now}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <FcMatchDialog
        careerId={id}
        playerId={playerId}
        playerName={player.name}
        currentMatch={fc}
        open={matching}
        onOpenChange={setMatching}
      />

      <section aria-labelledby="development-heading">
        <h3 id="development-heading" className={label}>Development</h3>
        {history.length < 1 ? (
          <p className="mt-2 text-[15px] text-ov-muted">No history yet.</p>
        ) : (
          <>
            {history.length > 1 && (
              <div className="mt-6 flex items-end gap-3" aria-hidden>
                {history.map((entry) => {
                  const overall = entry.snapshot?.overall ?? null;
                  const range = Math.max(maxOvr - minOvr, 1);
                  const height = overall ? 20 + ((overall - minOvr) / range) * 80 : 4;
                  return (
                    <div key={entry.season.id} className="flex flex-1 flex-col items-center gap-2">
                      <span className="text-[13px] tabular-nums text-ov-muted">{overall ?? "–"}</span>
                      <div className="w-full rounded-t-xl bg-ov-line" style={{ height: `${height}px` }} />
                    </div>
                  );
                })}
              </div>
            )}
            <ul className="mt-2">
              {history.map((entry) => (
                <li key={entry.season.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-ov-line py-4">
                  <span className="min-w-0">
                    <span className="block text-[15px]">{entry.season.label}</span>
                    <span className="mt-1 block text-[13px] leading-relaxed text-ov-muted">
                      POT {displayPotential(entry.snapshot?.overall, entry.snapshot?.potential) ?? "–"} · {entry.snapshot?.age ?? "–"} yrs ·{" "}
                      {formatMoney(entry.snapshot?.market_value)} · {formatWage(entry.snapshot?.wage)} · contract{" "}
                      {entry.snapshot?.contract_until ?? "–"}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-baseline gap-2">
                    <span className="text-xl tabular-nums">{entry.snapshot?.overall ?? "–"}</span>
                    <span className="text-[13px] text-ov-muted">OVR</span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <ConfirmDialog
        open={confirmingDelete}
        onOpenChange={setConfirmingDelete}
        title="Delete player"
        description={`Delete ${player.name} and all history?`}
        confirmLabel="Delete"
        onConfirm={() => {
          setConfirmingDelete(false);
          deleteMutation.mutate();
        }}
      />
      <SellPlayerDialog
        careerId={id}
        playerId={selling ? player.id : null}
        playerName={player.name}
        suggestedFee={estimatedValue}
        valueIsEstimated={current?.market_value == null && estimatedValue != null}
        budget={data.career.transfer_budget == null ? null : Number(data.career.transfer_budget)}
        onOpenChange={(next) => {
          if (!next) setSelling(false);
        }}
        onSold={() => navigate({ to: "/karrierer/$id/trup", params: { id } })}
      />
    </div>

  );
}
