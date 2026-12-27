import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { NewCareerDialog } from "@/components/new-career-dialog";
import { AppHeader } from "@/components/app-header";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { careersQuery } from "@/lib/career-queries";
import { deleteCareer } from "@/lib/career.functions";
import { ArrowRight, MoreHorizontal, Plus } from "lucide-react";
import { CareerBadge, ClubName } from "@/components/club-badge";
import { EditBadgeDialog } from "@/components/edit-badge-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
  const remove = useServerFn(deleteCareer);

  // A user without careers lands straight in "New career".
  const [open, setOpen] = useState(careers.length === 0);
  const [deleting, setDeleting] = useState<{ id: string; club: string } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = careers.find((career) => career.id === editingId) ?? null;

  const deleteMutation = useMutation({
    mutationFn: (careerId: string) => remove({ data: { careerId } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["careers"] });
      toast.success("Career deleted.");
    },
    onError: (error) => toast.error(error.message),
  });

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
                      <DropdownMenuItem
                        className="min-h-11 text-[15px] text-ov-danger focus:text-ov-danger"
                        onSelect={() => setDeleting({ id: career.id, club: career.club })}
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
      </main>

      <NewCareerDialog open={open} onOpenChange={setOpen} careers={careers} />
      <EditBadgeDialog
        career={editing}
        onOpenChange={(next) => {
          if (!next) setEditingId(null);
        }}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null);
        }}
        title="Delete career"
        description={`Delete the career "${deleting?.club ?? ""}" and all its data?`}
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleting) deleteMutation.mutate(deleting.id);
          setDeleting(null);
        }}
      />
    </div>
  );
}
