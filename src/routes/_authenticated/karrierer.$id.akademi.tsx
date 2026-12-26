import { useMemo, useRef, useState } from "react";
import { youthAdvice, type YouthAction } from "@/lib/youth-advice";
import { YouthAdvicePill } from "@/components/youth-advice-pill";
import { createFileRoute, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowRight, ArrowUpFromLine, ImagePlus, Plus, Trash2, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { POSITIONS, displayPotential } from "@/lib/football";
import { careerDataQuery } from "@/lib/career-queries";
import { sortedSeasons } from "@/lib/squad";
import {
  createYouthPlayer,
  deleteYouthPlayer,
  listYouthPlayers,
  promoteYouthPlayer,
} from "@/lib/youth.functions";

export const Route = createFileRoute("/_authenticated/karrierer/$id/akademi")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Youth academy — Career Chronicles" },
      {
        name: "description",
        content:
          "Manage your youth talents in FC 26 Career Mode: potential, growth plan and promotion to the first team.",
      },
      { property: "og:title", content: "Youth academy — Career Chronicles" },
      {
        property: "og:description",
        content: "Overview of your young talents, their potential and growth plans.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AcademyPage,
});

type YouthRow = {
  id: string;
  name: string;
  position: string | null;
  age: number | null;
  overall: number | null;
  potential_min: number | null;
  potential_max: number | null;
  plan: string;
  photo_data_url: string | null;
  created_at: string;
};

const SORT_KEYS = ["potential", "overall", "age", "name"] as const;
type SortKey = (typeof SORT_KEYS)[number];

const SORT_TEXT: Record<SortKey, string> = {
  potential: "POT",
  overall: "OVR",
  age: "Age",
  name: "Name",
};

function potOf(row: YouthRow): number | null {
  return displayPotential(row.overall, row.potential_max ?? row.potential_min);
}

function AcademyPage() {
  const { id } = useParams({ from: "/_authenticated/karrierer/$id" });
  const queryClient = useQueryClient();
  const listFn = useServerFn(listYouthPlayers);
  const createFn = useServerFn(createYouthPlayer);
  const deleteFn = useServerFn(deleteYouthPlayer);
  const promoteFn = useServerFn(promoteYouthPlayer);

  const careerQuery = useQuery(careerDataQuery(id));
  const seasons = sortedSeasons(careerQuery.data?.seasons ?? []);
  const activeSeasonId = careerQuery.data?.career.current_season_id ?? seasons[0]?.id ?? "";

  const youth = useQuery({
    queryKey: ["youth", id],
    queryFn: () => listFn({ data: { careerId: id } }) as Promise<YouthRow[]>,
  });

  const [sortKey, setSortKey] = useState<SortKey>("potential");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [onlyRelease, setOnlyRelease] = useState(false);

  const allRows = useMemo(() => {
    const list = [...(youth.data ?? [])];
    list.sort((a, b) => {
      if (sortKey === "age") return (a.age ?? 99) - (b.age ?? 99);
      if (sortKey === "name") return a.name.localeCompare(b.name, "en");
      if (sortKey === "overall") return (b.overall ?? 0) - (a.overall ?? 0);
      return (potOf(b) ?? 0) - (potOf(a) ?? 0);
    });
    return list;
  }, [youth.data, sortKey]);
  const rows = onlyRelease
    ? allRows.filter((r) => youthAdvice(r).action === "release")
    : allRows;

  const selected = allRows.find((row) => row.id === selectedId) ?? null;

  const pots = allRows.map(potOf).filter((v): v is number => v != null);
  const avgPot = pots.length ? (pots.reduce((s, v) => s + v, 0) / pots.length).toFixed(1) : "–";
  const maxPot = pots.length ? Math.max(...pots) : null;
  const count = (a: YouthAction) => allRows.filter((r) => youthAdvice(r).action === a).length;
  const releaseCount = count("release");

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["youth", id] });
    void queryClient.invalidateQueries({ queryKey: ["career", id] });
  };

  const promote = useMutation({
    mutationFn: (youthId: string) =>
      promoteFn({ data: { youthId, careerId: id, seasonId: activeSeasonId } }),
    onSuccess: (result) => {
      toast.success(`${result.name} has been promoted to the first team.`);
      setSelectedId(null);
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const release = useMutation({
    mutationFn: (youthId: string) => deleteFn({ data: { youthId } }),
    onSuccess: () => {
      toast.success("The talent has been released.");
      setSelectedId(null);
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const quiet =
    "inline-flex min-h-11 items-center gap-2 rounded-xl border border-ov-line px-4 text-[15px] text-ov-text transition-colors duration-200 hover:bg-ov-card";
  const slimRow =
    "overview-row flex min-h-14 w-full items-center justify-between gap-4 border-b border-ov-line py-3 text-left text-[15px]";
  const potText = (row: YouthRow) =>
    row.potential_min != null && row.potential_max != null && row.potential_min !== row.potential_max
      ? `${displayPotential(row.overall, row.potential_min)}–${displayPotential(row.overall, row.potential_max)}`
      : (potOf(row) ?? "–");
  const empty = !youth.isLoading && allRows.length === 0;

  return (
    <div className="space-y-10 text-ov-text">
      {empty ? (
        <section className="py-8">
          <h2 className="text-xl font-medium">No talents yet</h2>
          <p className="mt-3 max-w-md text-[15px] leading-relaxed text-ov-muted">
            Add your academy talents to see who to promote, keep, loan or release.
          </p>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-ov-accent px-5 text-[15px] font-medium text-ov-bg sm:w-auto"
          >
            <Plus className="size-4" strokeWidth={1.75} aria-hidden /> Add talent
          </button>
        </section>
      ) : (
        <>
          <section aria-labelledby="academy-heading" className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
            <div className="min-w-0">
              <h2 id="academy-heading" className="text-[13px] text-ov-muted">Academy</h2>
              <p className="mt-2 text-[15px] leading-relaxed">
                {allRows.length} {allRows.length === 1 ? "talent" : "talents"} · Avg. POT {avgPot} · Highest POT {maxPot ?? "–"}
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-ov-muted">
                Promote {count("promote")} · Keep {count("keep")} · Loan {count("loan")} · Release {releaseCount}
              </p>
            </div>
            <button type="button" onClick={() => setAddOpen(true)} className={`${quiet} shrink-0`}>
              <Plus className="h-4 w-4 text-ov-muted" strokeWidth={1.75} aria-hidden /> Add talent
            </button>
          </section>

          <section aria-label="Talents" className="space-y-2">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
              <p className="text-[13px] text-ov-muted">Talents you have added</p>
              <Select value={sortKey} onValueChange={(v) => setSortKey(v as SortKey)}>
                <SelectTrigger aria-label="Sort talents" className="h-11 w-36 rounded-xl border-ov-line bg-ov-card text-[15px]">
                  <span className="text-ov-muted">Sort</span>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SORT_KEYS.map((k) => (
                    <SelectItem key={k} value={k}>
                      {SORT_TEXT[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {(releaseCount > 0 || onlyRelease) && (
              <button type="button" onClick={() => setOnlyRelease((v) => !v)} aria-pressed={onlyRelease} className={slimRow}>
                <span className="min-w-0">{onlyRelease ? "Show all talents" : `Get rid of (${releaseCount})`}</span>
                <ArrowRight className="size-4 shrink-0 text-ov-muted" aria-hidden />
              </button>
            )}

            {youth.isLoading && <p className="py-10 text-[15px] text-ov-muted">Loading talents…</p>}
            {!youth.isLoading && rows.length === 0 && (
              <p className="py-10 text-[15px] text-ov-muted">No talents to get rid of right now.</p>
            )}
            <ul>
              {rows.map((row) => {
                const advice = youthAdvice(row);
                return (
                  <li key={row.id}>
                    <button type="button" onClick={() => setSelectedId(row.id)} className={`${slimRow} min-h-[88px]`}>
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{row.name}</span>
                        <span className="mt-1 block text-[13px] text-ov-muted">
                          {row.position ?? "Position not set"} · {row.age ?? "–"} yrs · POT {potText(row)}
                        </span>
                        <span className="mt-1 block text-[13px] leading-snug text-ov-muted">
                          <YouthAdvicePill action={advice.action} /> · {advice.reason}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-baseline gap-2">
                        <span className="text-xl tabular-nums">{row.overall ?? "–"}</span>
                        <span className="text-[13px] text-ov-muted">OVR</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}

      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelectedId(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{selected?.name}</DialogTitle>
            <DialogDescription>
              {selected?.position} · {selected?.age} yrs · OVR {selected?.overall ?? "–"}
            </DialogDescription>
            {selected && (
              <p className="pt-1 text-[13px] leading-snug text-ov-muted">
                <YouthAdvicePill action={youthAdvice(selected).action} /> · {youthAdvice(selected).reason}
              </p>
            )}
          </DialogHeader>
          <div className="grid gap-2">
            <Button
              className="min-h-11"
              disabled={!activeSeasonId || promote.isPending}
              onClick={() => selected && promote.mutate(selected.id)}
            >
              <ArrowUpFromLine className="mr-2 h-4 w-4" /> Promote to first team
            </Button>
            <Button
              variant="outline"
              className="min-h-11 text-ov-danger"
              disabled={release.isPending}
              onClick={() => selected && release.mutate(selected.id)}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Release
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AddTalentDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onSubmit={async (values) => {
          await createFn({ data: { careerId: id, ...values } });
          toast.success(`${values.name} has been added to the academy.`);
          invalidate();
        }}
      />
    </div>
  );
}



type NewTalent = {
  name: string;
  position: string;
  age: number;
  overall: number | null;
  potentialMin: number | null;
  potentialMax: number | null;
  plan: string;
  photoDataUrl: string | null;
};

function AddTalentDialog({
  open,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: NewTalent) => Promise<void>;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [position, setPosition] = useState<string>("CM");
  const [age, setAge] = useState("16");
  const [overall, setOverall] = useState("");
  const [potMin, setPotMin] = useState("");
  const [potMax, setPotMax] = useState("");
  const [plan, setPlan] = useState("Dynamic");
  const [photo, setPhoto] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setName("");
    setPosition("CM");
    setAge("16");
    setOverall("");
    setPotMin("");
    setPotMax("");
    setPlan("Dynamic");
    setPhoto(null);
  };

  const pickPhoto = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 2_000_000) {
      toast.error("The image must not exceed 2 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setPhoto(typeof reader.result === "string" ? reader.result : null);
    reader.readAsDataURL(file);
  };

  const submit = async () => {
    if (!name.trim()) {
      toast.error("Enter a name.");
      return;
    }
    const ageValue = Number(age);
    if (!Number.isFinite(ageValue) || ageValue < 13 || ageValue > 18) {
      toast.error("Age must be between 13 and 18.");
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        name: name.trim(),
        position,
        age: ageValue,
        overall: overall ? Number(overall) : null,
        potentialMin: potMin ? Number(potMin) : null,
        potentialMax: potMax ? Number(potMax) : null,
        plan: plan.trim() || "Dynamic",
        photoDataUrl: photo,
      });
      reset();
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the talent.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add talent</DialogTitle>
          <DialogDescription>Create a new academy talent in your career.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-border bg-muted">
              {photo ? (
                <img src={photo} alt="Selected portrait" className="h-full w-full object-cover" />
              ) : (
                <User className="h-6 w-6 text-muted-foreground" />
              )}
            </span>
            <div>
              <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}>
                <ImagePlus className="mr-2 h-4 w-4" /> Select portrait
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => pickPhoto(event.target.files?.[0])}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 grid gap-1.5">
              <Label htmlFor="youth-name">Name</Label>
              <Input
                id="youth-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Jonas Pineau"
              />
            </div>
            <div className="grid gap-1.5">
              <Label>Position</Label>
              <Select value={position} onValueChange={setPosition}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {POSITIONS.map((pos) => (
                    <SelectItem key={pos} value={pos}>
                      {pos}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="youth-age">Age</Label>
              <Input
                id="youth-age"
                type="number"
                min={13}
                max={18}
                value={age}
                onChange={(event) => setAge(event.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="youth-ovr">OVR</Label>
              <Input
                id="youth-ovr"
                type="number"
                min={30}
                max={99}
                value={overall}
                onChange={(event) => setOverall(event.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="grid gap-1.5">
                <Label htmlFor="youth-pot-min">POT min</Label>
                <Input
                  id="youth-pot-min"
                  type="number"
                  min={30}
                  max={99}
                  value={potMin}
                  onChange={(event) => setPotMin(event.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="youth-pot-max">POT max</Label>
                <Input
                  id="youth-pot-max"
                  type="number"
                  min={30}
                  max={99}
                  value={potMax}
                  onChange={(event) => setPotMax(event.target.value)}
                />
              </div>
            </div>
            <div className="col-span-2 grid gap-1.5">
              <Label htmlFor="youth-plan">Growth plan</Label>
              <Input
                id="youth-plan"
                value={plan}
                onChange={(event) => setPlan(event.target.value)}
                placeholder="Dynamic"
              />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving ? "Saving…" : "Save talent"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
