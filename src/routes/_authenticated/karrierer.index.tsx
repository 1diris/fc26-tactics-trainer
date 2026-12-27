import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { NewCareerDialog } from "@/components/new-career-dialog";
import { AppHeader } from "@/components/app-header";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DeleteCareerDialog } from "@/components/delete-career-dialog";
import { careersQuery, deletedCareersQuery } from "@/lib/career-queries";
import { deleteCareer, deleteCareerNow, restoreCareer } from "@/lib/career.functions";
import { restoreDeadlineText } from "@/lib/career-trash";
import { ArrowRight, MoreHorizontal, Plus } from "lucide-react";
import { CareerBadge, ClubName } from "@/components/club-badge";
import { EditBadgeDialog } from "@/components/edit-badge-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { clubIdentity } from "@/lib/club-identity";

export const Route = createFileRoute("/_authenticated/karrierer/")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "My careers — Career Chronicles" },
      {
        name: "description",
        content: "Overview of your FC 26 careers, clubs and squad sizes.",
      },
      { property: "og:title", content: "My careers — Career Chronicles" },
      { property: "og:description", content: "All your FC 26 careers in one place." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CareersPage,
});

function CareersPage() {
  const { data: careers } = useSuspenseQuery(careersQuery());
  const queryClient = useQueryClient();
  const { data: deletedCareers } = useSuspenseQuery(deletedCareersQuery());
  const remove = useServerFn(deleteCareer);
  const restore = useServerFn(restoreCareer);
  const removeNow = useServerFn(deleteCareerNow);

  // A user without careers lands straight in "New career", unless one can still be restored.
  const [open, setOpen] = useState(careers.length === 0 && deletedCareers.length === 0);
  const [deleting, setDeleting] = useState<{ id: string; name: string; club: string } | null>(null);
  const [purging, setPurging] = useState<{ id: string; name: string } | null>(null);
  const [now] = useState(() => Date.now());
  // Kept while the dialog closes, so its title never loses the name.
  const purgeName = useRef("");
  if (purging) purgeName.current = purging.name;
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = careers.find((career) => career.id === editingId) ?? null;

  const deleteMutation = useMutation({
    mutationFn: (careerId: string) => remove({ data: { careerId } }),
    onSuccess: () => {
      // Challenges and career pages read the career too.
      void queryClient.invalidateQueries();
      toast.success("Career moved to Recently deleted.");
    },
    onError: (error) => toast.error(error.message),
  });
  const restoreMutation = useMutation({
    mutationFn: (careerId: string) => restore({ data: { careerId } }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      toast.success("Career restored.");
    },
    onError: (error) => toast.error(error.message),
  });
  const purgeMutation = useMutation({
    mutationFn: (careerId: string) => removeNow({ data: { careerId } }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      toast.success("Career permanently deleted.");
    },
    onError: (error) => toast.error(error.message),
  });
  const busy = restoreMutation.isPending || purgeMutation.isPending;

  const primary =
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-ov-accent px-5 text-[15px] font-medium text-ov-bg transition-opacity duration-200 hover:opacity-90";

  return (
    <div className="ov-page text-ov-text">
      <AppHeader />
      <main className="mx-auto max-w-[848px] px-6 pb-16 pt-10">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
          <div className="min-w-0">
            <h1>My careers</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-ov-muted">
              One career per save. Every season gets its own squad snapshot.
            </p>
          </div>
          {careers.length > 0 && (
            <button type="button" className={`${primary} shrink-0`} onClick={() => setOpen(true)}>
              <Plus className="size-4" strokeWidth={1.75} aria-hidden /> New career
            </button>
          )}
        </div>

        {careers.length === 0 ? (
          <section className="mt-10">
            <h2 className="text-xl font-medium">No careers yet</h2>
            <p className="mt-3 max-w-md text-[15px] leading-relaxed text-ov-muted">
              Choose your club and start with its full squad. Photos are optional and can be added later.
            </p>
            <button type="button" className={`${primary} mt-6 w-full sm:w-auto`} onClick={() => setOpen(true)}>
              <Plus className="size-4" strokeWidth={1.75} aria-hidden /> New career
            </button>
          </section>
        ) : (
          <ul className="mt-10 border-t border-ov-line">
            {careers.map((career) => {
              const identity = clubIdentity(career.club, career.badge);
              return (
                <li key={career.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center border-b border-ov-line">
                  <Link
                    to="/karrierer/$id"
                    params={{ id: career.id }}
                    className="overview-row grid min-h-[72px] min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-3 pr-2 text-[15px]"
                  >
                    <CareerBadge club={career.club} badge={career.badge} size={32} />
                    <span className="min-w-0">
                      <ClubName full={identity.fullName} short={identity.shortName} className="text-[17px] font-medium" />
                      <span className="mt-1 block truncate text-[13px] text-ov-muted">
                        {career.name !== career.club ? career.name : (career.league ?? "Career")} · {career.player_count} players
                      </span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-ov-muted" aria-hidden />
                  </Link>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      aria-label={`More for ${identity.fullName}`}
                      className="inline-flex size-11 items-center justify-center rounded-xl text-ov-muted transition-colors duration-200 hover:text-ov-text"
                    >
                      <MoreHorizontal className="h-5 w-5" strokeWidth={1.75} aria-hidden />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-[160px]">
                      <DropdownMenuItem className="min-h-11 text-[15px]" onSelect={() => setEditingId(career.id)}>
                        Edit
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="min-h-11 text-[15px] text-ov-danger focus:text-ov-danger"
                        onSelect={() => setDeleting({ id: career.id, name: career.name, club: career.club })}
                      >
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              );
            })}
          </ul>
        )}

        {deletedCareers.length > 0 && (
          <section className="mt-14" aria-labelledby="recently-deleted">
            <h2 id="recently-deleted" className="text-[17px] font-medium">
              Recently deleted
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-ov-muted">
              Restore a career within 7 days. After that it is permanently deleted with its photos.
            </p>
            <ul className="mt-4 border-t border-ov-line" aria-label="Recently deleted careers">
              {deletedCareers.map((career) => {
                const identity = clubIdentity(career.club, career.badge);
                return (
                  <li key={career.id} className="grid gap-3 border-b border-ov-line py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                    <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-3 opacity-70">
                      <CareerBadge club={career.club} badge={career.badge} size={32} />
                      <span className="min-w-0">
                        <span className="block truncate text-[17px] font-medium">
                          {career.name !== career.club ? career.name : identity.fullName}
                        </span>
                        <span className="mt-1 block truncate text-[13px] text-ov-muted">
                          {career.playerCount} players · {restoreDeadlineText(career.deletedAt, now)}
                        </span>
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:flex">
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Restore ${career.name}`}
                        className="inline-flex min-h-11 items-center justify-center rounded-xl border border-ov-line px-4 text-[15px] font-medium text-ov-text transition-opacity duration-200 hover:opacity-80 disabled:opacity-50"
                        onClick={() => restoreMutation.mutate(career.id)}
                      >
                        Restore
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Delete ${career.name} now`}
                        className="inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-[15px] font-medium text-ov-danger transition-opacity duration-200 hover:opacity-80 disabled:opacity-50"
                        onClick={() => setPurging({ id: career.id, name: career.name })}
                      >
                        Delete now
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </main>

      <NewCareerDialog open={open} onOpenChange={setOpen} careers={careers} />
      <EditBadgeDialog
        career={editing}
        onOpenChange={(next) => {
          if (!next) setEditingId(null);
        }}
      />
      <DeleteCareerDialog
        career={deleting}
        onOpenChange={(next) => {
          if (!next) setDeleting(null);
        }}
        onConfirm={(careerId) => {
          deleteMutation.mutate(careerId);
          setDeleting(null);
        }}
      />
      <ConfirmDialog
        open={purging !== null}
        onOpenChange={(next) => {
          if (!next) setPurging(null);
        }}
        title={`Delete “${purgeName.current}” now?`}
        description="The career, its squad, seasons, lineups, badge and photos are permanently deleted at once. This cannot be undone."
        confirmLabel="Delete now"
        onConfirm={() => {
          if (purging) purgeMutation.mutate(purging.id);
          setPurging(null);
        }}
      />
    </div>
  );
}
