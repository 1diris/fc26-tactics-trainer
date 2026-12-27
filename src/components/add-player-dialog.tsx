import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { marketSearchQuery } from "@/lib/career-queries";
import { signMarketPlayer, type MarketPlayer } from "@/lib/market.functions";

type Props = {
  careerId: string;
  seasonId: string | null;
  /** Database players already in this squad; left out of the results. */
  ownedFcIds: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * Adds one player from the FC 26 database to this career only, optionally
 * marked as out on loan. No fee is charged and the budget is untouched.
 */
export function AddPlayerDialog({ careerId, seasonId, ownedFcIds, open, onOpenChange }: Props) {
  const queryClient = useQueryClient();
  const sign = useServerFn(signMarketPlayer);
  const [text, setText] = useState("");
  const [term, setTerm] = useState("");
  const [chosen, setChosen] = useState<MarketPlayer | null>(null);
  const [onLoan, setOnLoan] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setTerm(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);

  useEffect(() => {
    if (open) return;
    setText("");
    setTerm("");
    setChosen(null);
    setOnLoan(false);
  }, [open]);

  const searching = term.length >= 2;
  const results = useQuery({
    ...marketSearchQuery({ query: term, excludeIds: ownedFcIds.slice(0, 120) }),
    enabled: open && searching,
  });
  // Results of an earlier search are never shown under a new search text.
  const waiting = text.trim() !== term || results.isPending || results.isPlaceholderData;
  const players = searching && !waiting ? (results.data?.players ?? []).slice(0, 12) : [];

  const mutation = useMutation({
    mutationFn: async () => {
      if (!chosen || !seasonId) throw new Error("Choose a player first.");
      return sign({ data: { careerId, seasonId, fcPlayerId: chosen.id, onLoan } });
    },
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["career", careerId] });
      void queryClient.invalidateQueries({ queryKey: ["careers"] });
      toast.success(
        result.alreadyInSquad
          ? `${result.name} was already in the squad and is updated.`
          : `${result.name} added${onLoan ? ", marked On loan" : ""}.`,
      );
      onOpenChange(false);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Add player</DialogTitle>
          <DialogDescription>
            Search the FC 26 database by player or club. The player is copied into this career only.
          </DialogDescription>
        </DialogHeader>

        {chosen ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-ov-line px-4 py-3">
              <p className="truncate text-[15px] font-medium">{chosen.short_name}</p>
              <p className="mt-1 truncate text-[13px] text-ov-muted">
                {chosen.club_name ?? "No club"} · {chosen.positions?.[0] ?? "–"} · {chosen.overall ?? "–"} OVR · Age{" "}
                {chosen.age ?? "–"}
              </p>
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
              <input
                type="checkbox"
                className="size-5 accent-[var(--ov-accent)]"
                checked={onLoan}
                onChange={(event) => setOnLoan(event.target.checked)}
              />
              On loan
            </label>
            <p className="text-[13px] leading-snug text-ov-muted">
              {onLoan
                ? "He is shown as On loan and left out of Suggest lineup, squad needs and Avg. OVR."
                : "Tick this if he is out on loan from your club in your save."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <label className="relative block">
              <span className="sr-only">Search player or club</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ov-muted" aria-hidden />
              <Input
                autoFocus
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="Rashford, or FC Barcelona"
                className="h-11 pl-9"
              />
            </label>
            {searching && results.isError && <p className="text-[13px] text-destructive">Search failed. Try again.</p>}
            {text.trim().length >= 2 && waiting && !results.isError && <p className="text-[13px] text-ov-muted">Searching…</p>}
            {searching && !waiting && results.isSuccess && players.length === 0 && (
              <p className="text-[13px] text-ov-muted">No players found. Players already in your squad are not listed.</p>
            )}
            {players.length > 0 && (
              <ul aria-label="Players found" className="max-h-[50vh] divide-y divide-ov-line overflow-y-auto border-y border-ov-line">
                {players.map((player) => (
                  <li key={player.id}>
                    <button
                      type="button"
                      onClick={() => setChosen(player)}
                      className="grid min-h-14 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2 text-left transition-colors duration-200 hover:bg-ov-card"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[15px]">{player.short_name}</span>
                        <span className="block truncate text-[13px] text-ov-muted">
                          {player.club_name ?? "No club"} · {player.positions?.[0] ?? "–"} · Age {player.age ?? "–"}
                        </span>
                      </span>
                      <span className="shrink-0 text-[15px] tabular-nums">
                        {player.overall ?? "–"} <span className="text-[13px] text-ov-muted">OVR</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <DialogFooter>
          {chosen ? (
            <>
              <Button type="button" variant="ghost" onClick={() => setChosen(null)}>
                Back
              </Button>
              <Button type="button" disabled={mutation.isPending || !seasonId} onClick={() => mutation.mutate()}>
                {mutation.isPending ? "Adding…" : "Add to squad"}
              </Button>
            </>
          ) : (
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
