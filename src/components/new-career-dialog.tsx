import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ClubBadge } from "@/components/club-badge";
import { clubsQuery } from "@/lib/career-queries";
import { createCareer } from "@/lib/career.functions";
import { clubIdentity } from "@/lib/club-identity";
import {
  INCOMPLETE_SQUAD,
  STARTING_SQUAD_NOTE,
  leagueLabel,
  searchClubs,
  squadMayBeIncomplete,
  suggestSaveName,
  type StartingClub,
} from "@/lib/starting-squad";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The user's careers, to tell a second career with the same club apart. */
  careers: { name: string; club: string }[];
};

type Start = "squad" | "empty";

const fieldLabel = "text-[13px] font-normal text-ov-muted";
const fieldInput = "h-11 rounded-xl border-ov-line bg-ov-bg text-base sm:text-[15px]";

export function NewCareerDialog({ open, onOpenChange, careers }: Props) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const create = useServerFn(createCareer);
  const clubs = useQuery({ ...clubsQuery(), enabled: open });

  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<StartingClub | null>(null);
  const [start, setStart] = useState<Start>("squad");
  const [name, setName] = useState("");
  const [seasonLabel, setSeasonLabel] = useState("2025/26");

  const matches = useMemo(() => searchClubs(clubs.data ?? [], query), [clubs.data, query]);
  const typed = query.trim();
  const exact = matches.some((club) => club.club.toLowerCase() === typed.toLowerCase());
  const hasSquad = (chosen?.players ?? 0) > 0;
  const incomplete = chosen !== null && squadMayBeIncomplete(chosen);
  const sameClub =
    chosen === null
      ? 0
      : careers.filter((career) => clubIdentity(career.club).fullName === clubIdentity(chosen.club).fullName).length;

  const reset = () => {
    setQuery("");
    setChosen(null);
    setStart("squad");
    setName("");
  };

  const choose = (club: StartingClub) => {
    setChosen(club);
    setStart(club.players > 0 ? "squad" : "empty");
    setName(suggestSaveName(club.club, careers));
  };

  const mutation = useMutation({
    mutationFn: () => {
      if (!chosen) throw new Error("Choose a club first.");
      const withSquad = hasSquad && start === "squad";
      return create({
        data: {
          name: name.trim() || suggestSaveName(chosen.club, careers),
          club: chosen.club,
          ...(chosen.league ? { league: chosen.league } : {}),
          ...(chosen.country ? { country: chosen.country } : {}),
          seasonLabel: seasonLabel.trim(),
          startingSquad: withSquad,
        },
      });
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["careers"] });
      onOpenChange(false);
      reset();
      const toImport = () => void navigate({ to: "/karrierer/$id/import", params: { id: result.careerId } });
      if (result.playerCount > 0 && incomplete) {
        toast.success(`Career created with ${result.playerCount} players. ${INCOMPLETE_SQUAD}.`, {
          action: { label: "Add photos", onClick: toImport },
        });
      } else if (result.playerCount > 0) {
        toast.success(`Career created with ${result.playerCount} players.`);
      } else {
        toast.success("Career created.");
      }
      // Overview either shows the squad or offers photos and the starting squad.
      void navigate({ to: "/karrierer/$id", params: { id: result.careerId } });
    },
    onError: (error) => toast.error(error.message),
  });

  const option = (value: Start, title: string, text: string) => (
    <label
      className={`grid min-h-[60px] cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-xl border px-4 py-3 transition-colors duration-200 ${
        start === value ? "border-ov-text" : "border-ov-line"
      }`}
    >
      <input
        type="radio"
        name="career-start"
        className="size-4 accent-ov-accent"
        checked={start === value}
        onChange={() => setStart(value)}
      />
      <span className="min-w-0">
        <span className="block text-[15px] font-medium">{title}</span>
        <span className="mt-0.5 block text-[13px] leading-snug text-ov-muted">{text}</span>
      </span>
    </label>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New career</DialogTitle>
          <DialogDescription>
            {chosen ? "Photos are optional. You can import them later from the career." : "Choose your club."}
          </DialogDescription>
        </DialogHeader>

        {chosen === null ? (
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="club-search" className={fieldLabel}>Club</Label>
              <Input
                id="club-search"
                autoComplete="off"
                value={query}
                placeholder="Search, e.g. Betis"
                className={fieldInput}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            {clubs.isError && (
              <p className="text-[13px] text-ov-danger">The club list could not be loaded. Close and try again.</p>
            )}
            {typed && clubs.isLoading && <p className="text-[13px] text-ov-muted">Loading clubs…</p>}
            {typed && !clubs.isLoading && (
              <ul aria-label="Clubs" className="border-t border-ov-line">
                {matches.map((club) => {
                  const identity = clubIdentity(club.club);
                  return (
                    <li key={`${club.club}|${club.league ?? ""}`} className="border-b border-ov-line">
                      <button
                        type="button"
                        className="overview-row grid min-h-14 w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-3 py-2 text-left"
                        onClick={() => choose(club)}
                      >
                        <ClubBadge identity={identity} size={28} />
                        <span className="min-w-0">
                          <span className="block truncate text-[15px] font-medium">{club.club}</span>
                          <span className="block truncate text-[13px] text-ov-muted">
                            {club.league ? `${leagueLabel(club.league, club.country)} · ` : ""}
                            {club.players} players
                            {squadMayBeIncomplete(club) ? ` · ${INCOMPLETE_SQUAD}` : ""}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
                {!exact && (
                  <li className="border-b border-ov-line">
                    <button
                      type="button"
                      className="overview-row min-h-14 w-full py-2 text-left text-[15px]"
                      onClick={() => choose({ club: typed, league: null, country: null, players: 0, goalkeepers: 0 })}
                    >
                      <span className="block truncate">Use “{typed}”</span>
                      <span className="block text-[13px] text-ov-muted">Not in the list. Starts with an empty squad.</span>
                    </button>
                  </li>
                )}
              </ul>
            )}
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              mutation.mutate();
            }}
          >
            <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-y border-ov-line py-3">
              <ClubBadge identity={clubIdentity(chosen.club)} size={32} />
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-medium">{chosen.club}</span>
                {chosen.league && (
                  <span className="block truncate text-[13px] text-ov-muted">{leagueLabel(chosen.league, chosen.country)}</span>
                )}
              </span>
              <button
                type="button"
                className="min-h-11 px-1 text-[15px] text-ov-muted underline-offset-4 hover:underline"
                onClick={() => setChosen(null)}
              >
                Change
              </button>
            </div>

            {sameClub > 0 && (
              <p className="text-[13px] leading-snug text-ov-muted">
                You already have {sameClub === 1 ? "a career" : `${sameClub} careers`} with this club. This creates a new
                one next to {sameClub === 1 ? "it" : "them"}; nothing existing is changed.
              </p>
            )}

            {hasSquad ? (
              <fieldset className="space-y-2">
                <legend className={`${fieldLabel} mb-2`}>Where are you in the save?</legend>
                {option("squad", "Just starting", `Loads the full squad of ${chosen.players} players.`)}
                {option("empty", "Already playing", "Starts with an empty squad. Add your players later.")}
                <p className="pt-1 text-[13px] leading-snug text-ov-muted">{STARTING_SQUAD_NOTE}</p>
                {incomplete && (
                  <p className="text-[13px] leading-snug text-ov-warn">
                    {INCOMPLETE_SQUAD}. After creating the career you can add photos of your squad to complete it.
                  </p>
                )}
              </fieldset>
            ) : (
              <p className="text-[13px] leading-snug text-ov-muted">
                There is no starting squad for this club, so the career starts empty. You can add players later.
              </p>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="save-name" className={fieldLabel}>Save name</Label>
                <Input
                  id="save-name"
                  required
                  maxLength={80}
                  value={name}
                  className={fieldInput}
                  onChange={(event) => setName(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="season" className={fieldLabel}>Starting season</Label>
                <Input
                  id="season"
                  required
                  maxLength={40}
                  value={seasonLabel}
                  className={fieldInput}
                  onChange={(event) => setSeasonLabel(event.target.value)}
                />
              </div>
            </div>

            <Button
              type="submit"
              className="min-h-12 w-full rounded-xl bg-ov-accent text-[15px] font-medium text-ov-bg shadow-none hover:bg-ov-accent/90"
              disabled={mutation.isPending}
            >
              {mutation.isPending ? "Creating…" : "Create career"}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
