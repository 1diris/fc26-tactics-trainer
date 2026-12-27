import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Upload } from "lucide-react";
import { startingSquadOfferQuery } from "@/lib/career-queries";
import { loadStartingSquad } from "@/lib/career.functions";
import { INCOMPLETE_SQUAD, STARTING_SQUAD_NOTE } from "@/lib/starting-squad";

/**
 * Shown on Overview, Squad and Tactics until a career has players: photos
 * first, or the club's starting squad for now. Photos imported later update
 * the same players.
 */
export function EmptySquad({ careerId }: { careerId: string }) {
  const queryClient = useQueryClient();
  const offer = useQuery(startingSquadOfferQuery(careerId));
  const load = useServerFn(loadStartingSquad);
  const mutation = useMutation({
    mutationFn: () => load({ data: { careerId } }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["career", careerId] });
      void queryClient.invalidateQueries({ queryKey: ["careers"] });
      toast.success(`Starting squad loaded: ${result.playerCount} players.`);
    },
    onError: (error) => {
      void queryClient.invalidateQueries({ queryKey: ["career", careerId] });
      toast.error(error.message);
    },
  });
  const button =
    "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-[15px] font-medium transition-colors duration-200 disabled:opacity-50 sm:w-auto";

  return (
    <section aria-label="Add your squad" className="py-8 text-ov-text">
      <p className="max-w-md text-[17px] leading-relaxed">
        Add your squad to see your best lineup and weakest positions.
      </p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Link to="/karrierer/$id/import" params={{ id: careerId }} className={`${button} bg-ov-accent text-ov-bg`}>
          <Upload className="size-4" strokeWidth={1.75} aria-hidden /> Add photos of my squad
        </Link>
        {offer.data && (
          <button
            type="button"
            className={`${button} border border-ov-line hover:bg-ov-card`}
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? "Loading squad…" : "Use the starting squad for now"}
          </button>
        )}
      </div>
      {offer.data && (
        <p className="mt-4 max-w-md text-[13px] leading-snug text-ov-muted">
          {offer.data.incomplete ? `${INCOMPLETE_SQUAD}: ${offer.data.players} players. ` : ""}
          {STARTING_SQUAD_NOTE} Photos you add later update the same players.
        </p>
      )}
    </section>
  );
}
