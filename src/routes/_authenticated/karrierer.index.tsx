import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { AppHeader } from "@/components/app-header";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { careersQuery } from "@/lib/career-queries";
import { createCareer, deleteCareer } from "@/lib/career.functions";
import { Plus, Trash2, Users } from "lucide-react";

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
  const navigate = useNavigate();
  const create = useServerFn(createCareer);
  const remove = useServerFn(deleteCareer);

  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState<{ id: string; club: string } | null>(null);
  const [name, setName] = useState("");
  const [club, setClub] = useState("");
  const [league, setLeague] = useState("");
  const [seasonLabel, setSeasonLabel] = useState("2025/26");

  const createMutation = useMutation({
    mutationFn: () =>
      create({
        data: {
          name: name.trim() || club.trim(),
          club: club.trim(),
          league: league.trim() || undefined,
          seasonLabel: seasonLabel.trim(),
        },
      }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["careers"] });
      setOpen(false);
      setName("");
      setClub("");
      setLeague("");
      toast.success("Career created.");
      void navigate({
        to: "/karrierer/$id/import",
        params: { id: result.careerId },
      });
    },
    onError: (error) => toast.error(error.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (careerId: string) => remove({ data: { careerId } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["careers"] });
      toast.success("Career deleted.");
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <div className="min-h-screen bg-ov-bg font-body text-ov-text">
      <AppHeader />
      <main className="mx-auto max-w-5xl px-5 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-tight text-3xl font-bold tracking-tight">My careers</h1>
            <p className="mt-2 text-sm text-ov-muted">
              One career per save. Every season gets its own squad snapshot.
            </p>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button className="bg-ov-accent text-ov-bg hover:bg-ov-accent/90">
                <Plus className="mr-2 h-4 w-4" /> New career
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>New career</DialogTitle>
                <DialogDescription>
                  Enter club and starting season. You can add more seasons later.
                </DialogDescription>
              </DialogHeader>
              <form
                className="space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  createMutation.mutate();
                }}
              >
                <div className="space-y-2">
                  <Label htmlFor="club">Club</Label>
                  <Input
                    id="club"
                    required
                    value={club}
                    placeholder="e.g. Wolves"
                    onChange={(event) => setClub(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="name">Career name (optional)</Label>
                  <Input
                    id="name"
                    value={name}
                    placeholder="e.g. Rebuild with young players"
                    onChange={(event) => setName(event.target.value)}
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="league">League (optional)</Label>
                    <Input
                      id="league"
                      value={league}
                      onChange={(event) => setLeague(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="season">Starting season</Label>
                    <Input
                      id="season"
                      required
                      value={seasonLabel}
                      onChange={(event) => setSeasonLabel(event.target.value)}
                    />
                  </div>
                </div>
                <Button type="submit" className="w-full" disabled={createMutation.isPending}>
                  {createMutation.isPending ? "Creating…" : "Create career"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {careers.length === 0 ? (
          <div className="mt-10 rounded-xl border border-dashed border-ov-border bg-ov-card p-10 text-center">
            <p className="font-tight text-lg font-semibold">No careers yet</p>
            <p className="mx-auto mt-2 max-w-sm text-sm text-ov-muted">
              Create your first career, upload a screenshot of the squad screen, and get the whole team in
              automatically.
            </p>
          </div>
        ) : (
          <ul className="mt-8 grid gap-3 sm:grid-cols-2">
            {careers.map((career) => (
              <li
                key={career.id}
                className="group relative rounded-xl border border-ov-border bg-ov-card p-5 shadow-sm transition-colors hover:border-ov-accent/50"
              >
                <Link
                  to="/karrierer/$id"
                  params={{ id: career.id }}
                  className="block focus-visible:outline-none"
                >
                  <p className="font-tight text-lg font-semibold tracking-tight">
                    {career.club}
                  </p>
                  <p className="mt-1 text-sm text-ov-muted">
                    {career.name !== career.club ? career.name : (career.league ?? "Career")}
                  </p>
                  <p className="mt-4 inline-flex items-center gap-2 text-xs text-ov-muted">
                    <Users className="h-3.5 w-3.5" aria-hidden />
                    {career.player_count} players
                  </p>
                </Link>
                <button
                  type="button"
                  aria-label={`Delete ${career.club}`}
                  className="absolute right-4 top-4 rounded-md p-2 text-ov-muted opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                  onClick={() => setDeleting({ id: career.id, club: career.club })}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>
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
