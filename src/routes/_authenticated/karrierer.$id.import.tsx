import { createFileRoute, useNavigate, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { careerDataQuery, importBatchQuery, importsQuery, seasonSummariesQuery } from "@/lib/career-queries";
import { closeImports, queueImportPhotos, readImportNow, retryImports } from "@/lib/import.functions";
import { importStatusLabel, photoState } from "@/lib/import-batch";
import { saveYouthPlayers } from "@/lib/youth.functions";
import { savePlayers, type PlayerInput } from "@/lib/career.functions";
import { autoMatchSquad } from "@/lib/fc-match.functions";
import { sortedSeasons } from "@/lib/squad";
import {
  mergeImportRows,
  resolveDrafts,
  resolveImportPlayer,
  squadForImport,
  type DraftResolution,
} from "@/lib/player-matching";
import { missingFromImport } from "@/lib/missing-players";
import { isOnLoan, missingOvrMessage, suggestTarget, unreadPhotosMessage } from "@/lib/import-photos";
import { diffCounts, diffDrafts, type DiffField } from "@/lib/import-diff";
import { formatMoney, formatWage } from "@/lib/football";
import { PositionSelect } from "@/components/position-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Check, Loader2, Trash2, UploadCloud } from "lucide-react";

export const Route = createFileRoute("/_authenticated/karrierer/$id/import")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Import screenshot — Career Chronicles" },
      {
        name: "description",
        content:
          "Upload a screenshot of the FC 26 squad screen and get player data read automatically, which you can correct before saving.",
      },
      { property: "og:title", content: "Import screenshot — Career Chronicles" },
      {
        property: "og:description",
        content: "Screenshot in, player data out — with the option to correct before you save.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ImportPage,
});

type Draft = PlayerInput & {
  uncertain_fields?: string[];
  potential_min?: number | null;
  potential_max?: number | null;
  plan?: string | null;
  is_youth?: boolean;
  target?: "squad" | "youth";
};

/** A chosen photo that is not on the server yet. */
type LocalUpload = {
  key: string;
  name: string;
  mimeType: string;
  error: string;
  /** The page was closed before the upload finished, so the file itself is gone. */
  lost?: boolean;
};

const EXTENSIONS: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

function readableError(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (!message || /load failed|failed to fetch|network|aborted|cancell?ed/i.test(message)) {
    return "The connection was interrupted.";
  }
  return message;
}

function ImportPage() {
  const { id } = useParams({ from: "/_authenticated/karrierer/$id/import" });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(careerDataQuery(id));
  const imports = useQuery(importsQuery(id));
  const summaries = useQuery(seasonSummariesQuery(id));

  const queuePhotos = useServerFn(queueImportPhotos);
  const readNow = useServerFn(readImportNow);
  const retryPhotos = useServerFn(retryImports);
  const closePhotos = useServerFn(closeImports);
  const save = useServerFn(savePlayers);
  const saveYouth = useServerFn(saveYouthPlayers);
  const runAutoMatch = useServerFn(autoMatchSquad);

  const fileRef = useRef<HTMLInputElement>(null);
  const batch = useQuery(importBatchQuery(id));
  const batchKey = importBatchQuery(id).queryKey;
  const serverPhotos = batch.data?.photos ?? [];
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [onlyChanges, setOnlyChanges] = useState(false);
  const [removeIds, setRemoveIds] = useState<Set<string>>(new Set());
  const [keepIds, setKeepIds] = useState<Set<string>>(new Set());
  // Photos that are chosen but not on the server yet.
  const [uploads, setUploadsState] = useState<LocalUpload[]>([]);
  const uploadsRef = useRef<LocalUpload[]>([]);
  const setUploads = (next: (list: LocalUpload[]) => LocalUpload[]) => {
    uploadsRef.current = next(uploadsRef.current);
    setUploadsState(uploadsRef.current);
  };
  // The files themselves; they only live as long as the page does.
  const pendingFiles = useRef(new Map<string, File>());
  const uploadRunning = useRef(false);
  const autoResumes = useRef(0);
  const newBatchId = useRef<string | null>(null);
  // Which read photos are already in the approval list, and for which round.
  const mergedIds = useRef(new Set<string>());
  const draftBatch = useRef<string | null>(null);
  const [restored, setRestored] = useState(false);
  const clientReading = useRef(false);


  const seasons = sortedSeasons(data.seasons);
  const activeSeason =
    seasons.find((season) => season.id === data.career.current_season_id) ?? seasons[0];

  const matchedCount = data.players.filter((player) => player.fc_player_id).length;
  const totalPlayers = data.players.length;
  const matchMutation = useMutation({
    mutationFn: () => runAutoMatch({ data: { careerId: id } }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["career", id] });
      toast.success(
        result.remaining > 0
          ? `${result.matched} players matched · ${result.remaining} still unmatched` +
            (result.review > 0 ? ` (${result.review} need review).` : ".")
          : `${result.matched} players matched.`,
      );
    },
    onError: (error) => toast.error(error.message),
  });

  const withTarget: Draft[] = (drafts ?? []).map((draft) => ({
    ...draft,
    target: suggestTarget(draft),
  }));
  const squadDrafts = withTarget.filter((draft) => draft.target !== "youth");
  const youthDrafts = withTarget.filter((draft) => draft.target === "youth");
  // Which squad player each row belongs to. A row that could be several
  // players is never guessed: it waits for the user's choice below.
  const importSquad = squadForImport(data.players, data.snapshots, data.seasons, activeSeason?.id ?? null);
  const squadResolutions = resolveDrafts(importSquad, squadDrafts);
  let squadCursor = 0;
  const resolutions: DraftResolution[] = withTarget.map((draft) => {
    if (draft.target !== "youth") return squadResolutions[squadCursor++] ?? { status: "new", chosen: false };
    return resolveDrafts(importSquad, [draft])[0] ?? { status: "new", chosen: false };
  });
  const needChoice = withTarget.filter(
    (draft, index) => draft.target !== "youth" && resolutions[index]?.status === "choose",
  ).length;
  const choiceOptions = (index: number): string[] => {
    const draft = withTarget[index];
    const resolution = resolutions[index];
    if (!draft) return [];
    const open = resolveImportPlayer(importSquad, draft);
    const ids = [
      ...(open.status === "choose" ? open.indexes.flatMap((at) => importSquad[at]?.id ?? []) : []),
      ...(resolution?.status === "choose" ? resolution.playerIds : []),
      ...(draft.match_player_id ? [draft.match_player_id] : []),
    ];
    return [...new Set(ids)];
  };
  const diffs = diffDrafts(withTarget, data.players, data.snapshots, activeSeason?.id ?? null, resolutions);
  const counts = diffCounts(diffs.filter((_, i) => withTarget[i]?.target !== "youth"));
  const hasExistingSquad = data.players.length > 0;
  // With a photo still unread, "not found" would be a guess: wait until every photo is in.
  const localFailed = uploading ? [] : uploads.filter((entry) => entry.error || entry.lost);
  const serverFailed = serverPhotos.filter((photo) => photo.state === "failed");
  const readingCount = serverPhotos.filter((photo) => photo.state === "reading").length;
  const readCount = serverPhotos.filter((photo) => photo.state === "read").length;
  const photoTotal = serverPhotos.length + uploads.length;
  const failedCount = serverFailed.length + localFailed.length;
  const busy = uploading || readingCount > 0;
  const allPhotosIn = failedCount === 0 && !busy && uploads.length === 0;
  const missingPlayers =
    drafts && drafts.length > 0 && allPhotosIn ? missingFromImport(data.players, resolutions) : [];
  const answerMissing = (pid: string, answer: "sold" | "here") => {
    const move = (prev: Set<string>, add: boolean) => {
      const next = new Set(prev);
      if (add) next.add(pid);
      else next.delete(pid);
      return next;
    };
    setRemoveIds((prev) => move(prev, answer === "sold"));
    setKeepIds((prev) => move(prev, answer === "here"));
  };
  // A player with no OVR in the photos and none saved earlier needs the Status photo.
  const savedOvr = new Set(
    data.snapshots
      .filter((snapshot) => snapshot.season_id === activeSeason?.id && snapshot.overall != null)
      .map((snapshot) => snapshot.player_id),
  );
  const noOvrCount = withTarget.filter((draft, index) => {
    if (draft.target === "youth" || draft.overall != null) return false;
    const playerId = diffs[index]?.playerId;
    return !playerId || !savedOvr.has(playerId);
  }).length;
  const noOvrWarning = missingOvrMessage(noOvrCount);
  const unreadWarning = unreadPhotosMessage(failedCount, photoTotal);

  const formatDiffValue = (field: DiffField, value: string | number | null) => {
    if (value === null || value === "") return "–";
    if (field === "market_value") return formatMoney(Number(value));
    if (field === "wage") return formatWage(Number(value));
    return String(value);
  };

  const changeBadge = (field: DiffField, index: number) => {
    const change = diffs[index]?.changes.find((entry) => entry.field === field);
    if (!change) return null;
    const numeric =
      typeof change.before === "number" && typeof change.after === "number"
        ? change.after - change.before
        : null;
    const tone =
      numeric === null
        ? "text-ov-muted"
        : numeric > 0
          ? "text-ov-accent"
          : "text-ov-warn";
    return (
      <div className={`mt-1 text-[11px] tabular-nums ${tone}`}>
        {formatDiffValue(field, change.before)} → {formatDiffValue(field, change.after)}
        {numeric !== null && numeric !== 0 ? ` (${numeric > 0 ? "+" : ""}${numeric})` : ""}
      </div>
    );
  };

  const MAX_FILES = 10;
  const storageKey = `import-drafts-${id}`;
  const uploadsKey = `import-uploads-${id}`;

  // Restore an unsaved approval list (with the user's corrections) after a
  // reload, and notice photos whose upload was cut off when the page closed.
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const stored = window.sessionStorage.getItem(storageKey);
      const parsed = stored
        ? (JSON.parse(stored) as { drafts?: Draft[]; batchId?: string; mergedIds?: string[] })
        : null;
      if (parsed?.batchId && Array.isArray(parsed.drafts) && Array.isArray(parsed.mergedIds)) {
        draftBatch.current = parsed.batchId;
        mergedIds.current = new Set(parsed.mergedIds);
        setDrafts(parsed.drafts.length > 0 ? parsed.drafts : null);
      }
      const lost = window.localStorage.getItem(uploadsKey);
      const names = lost ? (JSON.parse(lost) as { key: string; name: string }[]) : [];
      if (Array.isArray(names) && names.length > 0) {
        setUploads(() =>
          names.map((entry) => ({
            key: entry.key,
            name: entry.name,
            mimeType: "",
            error: "Not uploaded before the page closed. Choose this photo again.",
            lost: true,
          })),
        );
      }
    } catch {
      window.sessionStorage.removeItem(storageKey);
      window.localStorage.removeItem(uploadsKey);
    }
    setRestored(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey, uploadsKey]);

  useEffect(() => {
    if (typeof window === "undefined" || !restored) return;
    if (drafts && drafts.length > 0 && draftBatch.current) {
      window.sessionStorage.setItem(
        storageKey,
        JSON.stringify({ drafts, batchId: draftBatch.current, mergedIds: [...mergedIds.current] }),
      );
    } else {
      window.sessionStorage.removeItem(storageKey);
    }
  }, [drafts, restored, storageKey]);

  useEffect(() => {
    if (typeof window === "undefined" || !restored) return;
    if (uploads.length > 0) {
      window.localStorage.setItem(uploadsKey, JSON.stringify(uploads.map(({ key, name }) => ({ key, name }))));
    } else {
      window.localStorage.removeItem(uploadsKey);
    }
  }, [uploads, restored, uploadsKey]);

  // Photos are read on the server. Whatever has been read since the last
  // look is added to the approval list, also after the phone was locked.
  const batchData = batch.data;
  useEffect(() => {
    if (!batchData || !restored) return;
    if (batchData.batchId !== draftBatch.current) {
      draftBatch.current = batchData.batchId;
      mergedIds.current = new Set();
      setDrafts(null);
      setRemoveIds(new Set());
      setKeepIds(new Set());
    }
    const fresh = batchData.photos.filter((photo) => photo.state === "read" && !mergedIds.current.has(photo.id));
    if (fresh.length === 0) return;
    for (const photo of fresh) mergedIds.current.add(photo.id);
    // Rows are tagged with their screenshot: two rows from one screenshot
    // are two players, and a repeat is only merged when the numbers agree.
    setDrafts((current) =>
      fresh.reduce<Draft[]>(
        (list, photo) =>
          mergeImportRows<Draft>(
            list,
            (photo.players as Draft[]).map((player) => ({ ...player, shots: [photo.path] })),
          ),
        current ?? [],
      ),
    );
    void queryClient.invalidateQueries({ queryKey: ["imports", id] });
  }, [batchData, restored, queryClient, id]);

  // Safety net while the page is open: a photo the background reader has not
  // picked up is read from here. The server lets only one reader claim it.
  const clientRead = batchData?.clientRead ?? null;
  useEffect(() => {
    if (!clientRead || clientReading.current) return;
    clientReading.current = true;
    void readNow({ data: { importId: clientRead } })
      .catch(() => undefined)
      .finally(() => {
        clientReading.current = false;
        void queryClient.invalidateQueries({ queryKey: batchKey });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientRead, batchData]);

  /**
   * Uploads every chosen photo and queues it for reading on the server. A
   * photo whose upload fails stays in the list with "Try again".
   */
  const runUploads = async () => {
    if (uploadRunning.current || !activeSeason) return;
    uploadRunning.current = true;
    setUploading(true);
    // Keep the screen awake while the photos leave the phone; reading
    // afterwards does not need the phone.
    let wakeLock: { release: () => Promise<void> } | null = null;
    try {
      if ("wakeLock" in navigator) wakeLock = await navigator.wakeLock.request("screen");
    } catch {
      wakeLock = null;
    }
    const tried = new Set<string>();
    try {
      const { data: session } = await supabase.auth.getUser();
      const userId = session.user?.id;
      if (!userId) throw new Error("You are not logged in.");
      const current = await queryClient.fetchQuery({ ...importBatchQuery(id), staleTime: 0 });
      const batchId = current.batchId ?? newBatchId.current ?? crypto.randomUUID();
      newBatchId.current = batchId;
      const sent: { key: string; path: string; name: string; mimeType: string }[] = [];

      for (;;) {
        const job = uploadsRef.current.find(
          (entry) => !entry.lost && !tried.has(entry.key) && pendingFiles.current.has(entry.key),
        );
        if (!job) break;
        tried.add(job.key);
        const file = pendingFiles.current.get(job.key);
        if (!file) continue;
        try {
          const path = `${userId}/${id}/${batchId}/${job.key}.${EXTENSIONS[job.mimeType] ?? "jpg"}`;
          const { error: uploadError } = await supabase.storage
            .from("career-screenshots")
            .upload(path, file, { contentType: job.mimeType, upsert: false });
          // "Already exists" means an earlier, interrupted try did get the file there.
          if (uploadError && !/exists|duplicate/i.test(uploadError.message)) throw new Error(uploadError.message);
          sent.push({ key: job.key, path, name: job.name, mimeType: job.mimeType });
        } catch (error) {
          const message = readableError(error);
          setUploads((list) => list.map((entry) => (entry.key === job.key ? { ...entry, error: message } : entry)));
        }
      }
      // Upload the whole selection first. Only then hand its photos to the
      // background reader, so no AI call depends on the upload requests.
      if (sent.length > 0) {
        for (let offset = 0; offset < sent.length; offset += MAX_FILES) {
          const group = sent.slice(offset, offset + MAX_FILES);
          await queuePhotos({ data: { careerId: id, seasonId: activeSeason.id, batchId, photos: group.map(({ key: _key, ...photo }) => photo) } });
          const sentKeys = new Set(group.map((photo) => photo.key));
          for (const key of sentKeys) pendingFiles.current.delete(key);
          setUploads((list) => list.filter((entry) => !sentKeys.has(entry.key)));
        }
      }
    } catch (error) {
      const message = readableError(error);
      setUploads((list) => list.map((entry) => (entry.lost || entry.error ? entry : { ...entry, error: message })));
    } finally {
      void wakeLock?.release().catch(() => undefined);
      uploadRunning.current = false;
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
      void queryClient.invalidateQueries({ queryKey: batchKey });
      const left = uploadsRef.current.filter((entry) => entry.error && !entry.lost).length;
      if (left > 0) toast.error(`${left} ${left === 1 ? "photo was" : "photos were"} not uploaded. Try again.`);
    }
  };

  const resumeUploads = () => {
    setUploads((list) => list.map((entry) => (entry.lost ? entry : { ...entry, error: "" })));
    void runUploads();
  };

  // An upload cut off by a locked phone or a lost connection resumes by
  // itself when the page is back and online.
  useEffect(() => {
    const resume = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      const waiting = uploadsRef.current.some((entry) => entry.error && !entry.lost);
      if (!waiting || uploadRunning.current || autoResumes.current >= 3) return;
      autoResumes.current += 1;
      resumeUploads();
    };
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSeason?.id]);

  const handleFiles = (fileList: FileList | null) => {
    const files = Array.from(fileList ?? []).filter((file) => EXTENSIONS[file.type]);
    if ((fileList?.length ?? 0) > 0 && files.length === 0) {
      toast.error("Use PNG, JPG or WebP images.");
      return;
    }
    if (files.length === 0 || !activeSeason) return;

    const selected = files.slice(0, MAX_FILES);
    if (files.length > MAX_FILES) {
      toast.error(`You can add ${MAX_FILES} photos at a time — the first ${MAX_FILES} will be used.`);
    }
    const stamp = Date.now();
    const jobs: LocalUpload[] = selected.map((file, index) => {
      const key = `${stamp}-${index}`;
      pendingFiles.current.set(key, file);
      return { key, name: file.name, mimeType: file.type, error: "" };
    });
    autoResumes.current = 0;
    // Choosing photos again replaces the ones that were lost with the page.
    setUploads((list) => [...list.filter((entry) => !entry.lost), ...jobs]);
    void runUploads();
  };

  const retryMutation = useMutation({
    mutationFn: (ids: string[]) => retryPhotos({ data: { ids } }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: batchKey });
      void queryClient.invalidateQueries({ queryKey: ["imports", id] });
    },
    onError: (error) => toast.error(error.message),
  });

  const retryUnread = () => {
    if (serverFailed.length > 0) retryMutation.mutate(serverFailed.map((photo) => photo.id));
    if (uploads.some((entry) => entry.error && !entry.lost)) resumeUploads();
    // The files of lost photos are gone: ask for them again.
    if (uploads.some((entry) => entry.lost)) fileRef.current?.click();
  };

  const skipMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      if (ids.length > 0 && batchData?.batchId) {
        await closePhotos({ data: { careerId: id, batchId: batchData.batchId, outcome: "discarded", ids } });
      }
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: batchKey }),
    onError: (error) => toast.error(error.message),
  });

  const skipUnread = () => {
    for (const entry of uploads) if (entry.error || entry.lost) pendingFiles.current.delete(entry.key);
    setUploads((list) => list.filter((entry) => !entry.error && !entry.lost));
    skipMutation.mutate(serverFailed.map((photo) => photo.id));
  };

  /** Ends this round of photos: after Save ("approved") or Cancel ("discarded"). */
  const closeReview = async (outcome: "approved" | "discarded") => {
    const batchId = draftBatch.current ?? batchData?.batchId ?? null;
    pendingFiles.current.clear();
    setUploads(() => []);
    newBatchId.current = null;
    setDrafts(null);
    setRemoveIds(new Set());
    setKeepIds(new Set());
    if (batchId) {
      try {
        await closePhotos({ data: { careerId: id, batchId, outcome } });
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not close this import.");
      }
    }
    void queryClient.invalidateQueries({ queryKey: batchKey });
    void queryClient.invalidateQueries({ queryKey: ["imports", id] });
  };


  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!activeSeason || !drafts) throw new Error("No data to save.");
      if (failedCount > 0) throw new Error(`${unreadWarning ?? "A photo could not be read"}. Try again before saving.`);
      if (busy || uploads.length > 0) throw new Error("Wait until every photo is read.");
      if (needChoice > 0) throw new Error("Choose a player for the marked rows before saving.");
      let squadResult = { created: 0, updated: 0, removed: 0 };
      const removePlayerIds = missingPlayers.filter((p) => removeIds.has(p.id)).map((p) => p.id);
      if (squadDrafts.length > 0) {
        squadResult = await save({
          data: {
            careerId: id,
            seasonId: activeSeason.id,
            importId: null,
            removePlayerIds,
            players: squadDrafts.map(
              ({
                uncertain_fields: _u,
                potential_min: _pmin,
                potential_max: _pmax,
                plan: _plan,
                is_youth: _y,
                target: _t,
                ...player
              }) => player,
            ),
          },
        });
        // Link new players to the FC 26 database right away.
        try {
          await runAutoMatch({ data: { careerId: id } });
        } catch {
          // Matching can always be run manually from the Squad page.
        }
      }

      let youthResult = { created: 0, updated: 0 };
      if (youthDrafts.length > 0) {
        youthResult = await saveYouth({
          data: {
            careerId: id,
            players: youthDrafts.map((draft) => ({
              name: draft.name,
              position: draft.position ?? null,
              age: typeof draft.age === "number" && draft.age >= 13 && draft.age <= 18 ? draft.age : null,
              overall: draft.overall ?? null,
              potentialMin: draft.potential_min ?? draft.potential ?? null,
              potentialMax: draft.potential_max ?? draft.potential ?? null,
              plan: draft.plan ?? null,
            })),
          },
        });
      }

      return { squad: squadResult, youth: youthResult };
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["career", id] });
      void queryClient.invalidateQueries({ queryKey: ["careers"] });
      void queryClient.invalidateQueries({ queryKey: ["youth", id] });
      const squadTotal = result.squad.created + result.squad.updated;
      const youthTotal = result.youth.created + result.youth.updated;
      void closeReview("approved");
      if (result.squad.removed > 0) toast.success(`${result.squad.removed} players removed from the squad.`);
      toast.success(
        `Squad: ${result.squad.created} new, ${result.squad.updated} updated · Academy: ${result.youth.created} new, ${result.youth.updated} updated.`,
      );
      void navigate({
        to: squadTotal === 0 && youthTotal > 0 ? "/karrierer/$id/akademi" : "/karrierer/$id/trup",
        params: { id },
      });
    },
    onError: (error) => toast.error(error.message),
  });

  const setAllTargets = (target: "squad" | "youth") => {
    setDrafts((current) => (current ? current.map((draft) => ({ ...draft, target })) : current));
  };

  const patchDraft = (index: number, patch: Partial<Draft>) => {
    setDrafts((current) =>
      current ? current.map((draft, i) => (i === index ? { ...draft, ...patch } : draft)) : current,
    );
  };

  const numberField = (
    index: number,
    field: "overall" | "potential" | "age" | "market_value" | "wage" | "shirt_number",
    draft: Draft,
  ) => (
    <Input
      type="number"
      inputMode="numeric"
      className="h-8 w-full min-w-14 rounded-lg border-ov-control bg-transparent px-2 text-right text-sm tabular-nums"
      value={draft[field] ?? ""}
      onChange={(event) =>
        patchDraft(index, {
          [field]: event.target.value === "" ? null : Number(event.target.value),
        } as Partial<Draft>)
      }
    />
  );

  const OUTLINE =
    "inline-flex h-9 items-center justify-center rounded-[10px] border border-ov-control px-3 text-sm font-medium text-ov-text hover:bg-ov-line disabled:opacity-50";
  const PRIMARY =
    "inline-flex h-9 items-center justify-center rounded-[10px] bg-ov-accent px-3 text-sm font-semibold text-black hover:opacity-90 disabled:opacity-50";
  const CARD = "rounded-2xl border border-ov-border bg-ov-card";

  const tips = [
    "Add the Status tab for OVR and the Finance tab for value, wage and contract",
    "A screenshot or a photo of the TV both work",
    "Upload several images to cover the whole squad",
  ];
  const saveBlocked = saveMutation.isPending || needChoice > 0 || !allPhotosIn;

  return (
    <div className={`space-y-6 text-ov-text ${drafts && drafts.length > 0 ? "pb-24" : ""}`}>
      <div>
        <h1 className="font-tight text-[32px] font-bold leading-tight tracking-[-0.03em]">Import</h1>
        <p className="mt-1 text-sm text-ov-muted">Upload squad screenshots to create a new snapshot</p>
      </div>

      {busy && (
        <div role="status" className="flex items-start gap-3 rounded-2xl border border-ov-border bg-ov-card px-5 py-4">
          <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-ov-accent" />
          <div className="min-w-0">
            <p className="text-sm font-medium">
              {uploading
                ? `Uploading photos · ${serverPhotos.length} of ${photoTotal} sent`
                : `Reading photos · ${readCount} of ${photoTotal} done`}
            </p>
            <p className="mt-1 text-xs text-ov-muted">
              {uploading
                ? "Keep the app open until all photos are sent. Reading then continues on its own."
                : "You can lock your phone or leave the app. Reading continues, and the result will be waiting here."}
            </p>
          </div>
        </div>
      )}

      {unreadWarning && !uploading && (
        <div
          role="alert"
          className="grid gap-3 rounded-2xl border border-amber-400/40 bg-ov-card px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
        >
          <div className="min-w-0">
            <p className="text-sm font-medium text-amber-400">{unreadWarning}</p>
            <ul className="mt-1 space-y-0.5 text-xs text-ov-muted">
              {[...serverFailed.map((photo) => ({ key: photo.id, name: photo.name, error: photo.error ?? "" })), ...localFailed].map(
                (entry) => (
                  <li key={entry.key} className="truncate">
                    {entry.name}
                    {entry.error ? ` — ${entry.error}` : ""}
                  </li>
                ),
              )}
            </ul>
            <p className="mt-1 text-xs text-ov-muted">Nothing can be saved until every photo is read or skipped.</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className={`${PRIMARY} min-h-11`}
              disabled={retryMutation.isPending}
              onClick={retryUnread}
            >
              Try again
            </button>
            <button
              type="button"
              className={`${OUTLINE} min-h-11`}
              aria-label="Skip the unread photos"
              disabled={skipMutation.isPending}
              onClick={skipUnread}
            >
              Skip
            </button>
          </div>
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          {/* Upload */}
          <section className={`${CARD} p-5`}>
            <h2 className="font-tight text-lg font-semibold tracking-[-0.03em]">
              Upload screenshots{activeSeason ? ` · ${activeSeason.label}` : ""}
            </h2>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(event) => handleFiles(event.target.files)}
            />
            <div
              role="button"
              tabIndex={0}
              aria-disabled={uploading}
              onClick={() => !uploading && fileRef.current?.click()}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !uploading) fileRef.current?.click();
              }}
              onDragOver={(event) => {
                event.preventDefault();
                if (!uploading) setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragActive(false);
                if (!uploading) handleFiles(event.dataTransfer.files);
              }}
              className={`mt-4 flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-6 py-10 text-center transition ${
                uploading
                  ? "cursor-default border-[#3a3a3a] opacity-70"
                  : dragActive
                    ? "border-ov-accent bg-ov-accent/5"
                    : "border-[#3a3a3a] hover:border-ov-control"
              }`}
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-ov-accent/10">
                <UploadCloud className="h-5 w-5 text-ov-accent" />
              </span>
              <div>
                <p className="font-tight text-sm font-semibold">
                  <span className="touch-only">Add squad photos</span>
                  <span className="pointer-only">Drop squad screenshots here</span>
                </p>
                <p className="mt-1 text-xs text-ov-muted">
                  <span className="touch-only">Choose several photos at once for a full squad</span>
                  <span className="pointer-only">PNG or JPG · several images for a full squad</span>
                </p>
              </div>
              <button
                type="button"
                className={PRIMARY}
                disabled={uploading || !activeSeason}
                onClick={(event) => {
                  event.stopPropagation();
                  fileRef.current?.click();
                }}
              >
                {uploading ? (
                  <>
                    <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
                    Uploading…
                  </>
                ) : (
                  <>
                    <span className="touch-only">Choose from photos</span>
                    <span className="pointer-only">Choose files</span>
                  </>
                )}
              </button>
            </div>
            <p className="mt-4 text-xs text-ov-muted">
              Use the squad screen in FC 26: the Status tab shows OVR and squad role, the Finance
              tab shows value, wage and contract. Up to {MAX_FILES} screenshots or TV photos at a
              time — the two tabs are merged per player into one approval list. Once the photos
              are uploaded you can lock your phone: they are read in the background.
            </p>
            {hasExistingSquad && (
              <p className="mt-2 text-xs text-ov-muted">
                You already have {data.players.length} players. Follow-up screenshots update existing
                players with new OVR, value, wage and contract — only completely new names are
                created, and players not in the images are left untouched.
              </p>
            )}
          </section>

          {/* Snapshots */}
          <section className={`${CARD} p-5`}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-tight text-lg font-semibold tracking-[-0.03em]">Snapshots</h2>
              <span className="text-xs text-ov-muted">One per season</span>
            </div>
            <ul className="mt-2 divide-y divide-ov-line">
              {seasons.map((season) => {
                const isCurrent = season.id === activeSeason?.id;
                const summary = summaries.data?.[season.id];
                return (
                  <li key={season.id} className="flex items-center gap-3 py-3">
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${isCurrent ? "bg-ov-accent" : "bg-[#3a3a3a]"}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-tight text-sm font-semibold">Season {season.label}</span>
                        {isCurrent && <span className="text-[11px] text-ov-muted">Current</span>}
                      </div>
                      <p className="mt-0.5 text-xs text-ov-muted">
                        {summary
                          ? `${summary.players} players · imported ${new Date(summary.importedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`
                          : "No snapshot yet"}
                      </p>
                    </div>
                    <button
                      type="button"
                      className={`${OUTLINE} h-8`}
                      onClick={() =>
                        void navigate({ to: "/karrierer/$id/trup", params: { id } })
                      }
                    >
                      View
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <div className="space-y-6">
          {/* FC 26 database */}
          <section className={`${CARD} p-5`}>
            <h2 className="font-tight text-lg font-semibold tracking-[-0.03em]">FC 26 database</h2>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-tight text-[28px] font-bold tracking-[-0.03em]">{matchedCount}</span>
              <span className="text-sm text-ov-muted">/ {totalPlayers}</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#1f1f1f]">
              <div
                className="h-full rounded-full bg-ov-accent transition-all"
                style={{ width: `${totalPlayers > 0 ? (matchedCount / totalPlayers) * 100 : 0}%` }}
              />
            </div>
            <p className="mt-3 text-xs text-ov-muted">
              Matched players get their starting OVR, potential and portrait from the FC 26
              database.
            </p>
            <button
              type="button"
              className={`${OUTLINE} mt-4`}
              disabled={matchMutation.isPending || totalPlayers === 0}
              onClick={() => matchMutation.mutate()}
            >
              {matchMutation.isPending ? "Matching…" : "Match squad"}
            </button>
          </section>

          {/* Tips */}
          <section className={`${CARD} p-5`}>
            <h2 className="font-tight text-lg font-semibold tracking-[-0.03em]">For the best result</h2>
            <ul className="mt-3 space-y-3">
              {tips.map((tip) => (
                <li key={tip} className="flex gap-2.5 text-sm">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-ov-accent" />
                  <span className="text-ov-muted">{tip}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      {drafts && drafts.length > 0 && (
        <section className={CARD}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ov-line p-5">
            <div>
              <h2 className="font-tight text-lg font-semibold tracking-[-0.03em]">
                Review {drafts.length} players
              </h2>
              <p className="mt-1 text-sm text-ov-muted">
                Correct fields the AI was unsure about (marked in yellow) before you save.
              </p>
              <p className="mt-1 text-sm">
                <span className="font-medium text-ov-accent">{counts.created} new</span>
                <span className="text-ov-muted"> · </span>
                <span className="font-medium">{counts.updated} updated</span>
                <span className="text-ov-muted"> · {counts.unchanged} unchanged</span>
              </p>
              <p className="mt-1 text-sm">
                <span className="font-medium">{squadDrafts.length} to the squad</span>
                <span className="text-ov-muted"> · </span>
                <span className="font-medium text-violet-400">{youthDrafts.length} to the academy</span>
              </p>
              {noOvrWarning && (
                <p className="mt-2 text-sm font-medium text-amber-400" role="status">
                  {noOvrWarning}
                </p>
              )}
              {needChoice > 0 && (
                <p className="mt-2 text-sm font-medium text-amber-400" role="status">
                  {needChoice === 1 ? "1 player needs" : `${needChoice} players need`} your choice — pick the
                  squad player in the list before saving.
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={OUTLINE} onClick={() => setAllTargets("squad")}>
                All to squad
              </button>
              <button type="button" className={OUTLINE} onClick={() => setAllTargets("youth")}>
                All to academy
              </button>
              {hasExistingSquad && (
                <button
                  type="button"
                  className={`${OUTLINE} ${onlyChanges ? "border-ov-accent text-ov-accent" : ""}`}
                  onClick={() => setOnlyChanges((value) => !value)}
                >
                  {onlyChanges ? "Show all" : "Show only changes"}
                </button>
              )}
              <button
                type="button"
                className="inline-flex h-9 items-center rounded-[10px] px-3 text-sm font-medium text-ov-muted hover:text-ov-text"
                onClick={() => void closeReview("discarded")}
              >
                Cancel
              </button>
              <button
                type="button"
                className={PRIMARY}
                disabled={saveBlocked}
                onClick={() => saveMutation.mutate()}
              >
                {saveMutation.isPending ? "Saving…" : "Save"}
              </button>
            </div>
          </div>

          {missingPlayers.length > 0 && (
            <div className="border-b border-ov-line px-5 py-4" role="group" aria-label="Players not found in the photos">
              <p className="text-sm font-medium">
                {missingPlayers.length} squad {missingPlayers.length === 1 ? "player was" : "players were"} not found in the photos
              </p>
              <p className="mt-1 text-xs text-ov-muted">
                Sold or still here? Nobody is removed unless you choose Sold.
              </p>
              <ul className="mt-2 divide-y divide-ov-line">
                {missingPlayers.map((player) => {
                  const sold = removeIds.has(player.id);
                  const here = keepIds.has(player.id);
                  const choice = (active: boolean, danger: boolean) =>
                    `inline-flex min-h-11 items-center rounded-[10px] border px-3 text-sm font-medium ${
                      active
                        ? danger
                          ? "border-ov-warn text-ov-warn"
                          : "border-ov-text text-ov-text"
                        : "border-ov-line text-ov-muted hover:text-ov-text"
                    }`;
                  return (
                    <li key={player.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2">
                      <span className="min-w-0 truncate text-sm">{player.name}</span>
                      <span className="flex shrink-0 gap-2">
                        <button
                          type="button"
                          aria-pressed={sold}
                          aria-label={`${player.name}: sold`}
                          className={choice(sold, true)}
                          onClick={() => answerMissing(player.id, "sold")}
                        >
                          Sold
                        </button>
                        <button
                          type="button"
                          aria-pressed={here}
                          aria-label={`${player.name}: still here`}
                          className={choice(here, false)}
                          onClick={() => answerMissing(player.id, "here")}
                        >
                          Still here
                        </button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-ov-line text-[11px] uppercase tracking-wider text-ov-muted">
                  <th className="px-3 py-2 text-left font-medium">Saved to</th>
                  <th className="px-3 py-2 text-left font-medium">Status</th>
                  <th className="px-3 py-2 text-left font-medium">Name</th>
                  <th className="px-3 py-2 text-left font-medium">Pos</th>
                  <th className="px-3 py-2 text-right font-medium">OVR</th>
                  <th className="px-3 py-2 text-right font-medium">POT</th>
                  <th className="px-3 py-2 text-right font-medium">Age</th>
                  <th className="px-3 py-2 text-right font-medium">Value</th>
                  <th className="px-3 py-2 text-right font-medium">Wage</th>
                  <th className="px-3 py-2 text-left font-medium">Contract</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {withTarget.map((draft, index) => {
                  const isYouth = draft.target === "youth";
                  const diff = diffs[index];
                  const isNew = !diff || diff.status === "new";
                  const resolution = resolutions[index];
                  const mustChoose = !isYouth && resolution?.status === "choose";
                  const options = isYouth ? [] : choiceOptions(index);
                  const showChoice = mustChoose || (options.length > 0 && Boolean(draft.match_player_id || draft.as_new));
                  const changedCount = diff?.changes.length ?? 0;
                  if (onlyChanges && !isYouth && !isNew && !mustChoose && changedCount === 0) return null;
                  const uncertain = new Set(draft.uncertain_fields ?? []);
                  const cell = (field: string) =>
                    uncertain.has(field) ? "bg-amber-500/10" : undefined;
                  return (
                    <tr key={`${draft.name}-${index}`} className="border-b border-ov-line last:border-b-0">
                      <td className="px-3 py-1.5 align-top">
                        <div className="inline-flex overflow-hidden rounded-lg border border-ov-control">
                          <button
                            type="button"
                            className={`px-2 py-1 text-[11px] font-medium ${isYouth ? "text-ov-muted" : "bg-ov-accent/15 text-ov-accent"}`}
                            onClick={() => patchDraft(index, { target: "squad" })}
                          >
                            Squad
                          </button>
                          <button
                            type="button"
                            className={`px-2 py-1 text-[11px] font-medium ${isYouth ? "bg-violet-500/15 text-violet-400" : "text-ov-muted"}`}
                            onClick={() => patchDraft(index, { target: "youth" })}
                          >
                            Academy
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-1.5 align-top">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            mustChoose
                              ? "bg-amber-500/15 text-amber-400"
                              : isNew
                              ? "bg-ov-accent/15 text-ov-accent"
                              : changedCount > 0
                                ? "border border-ov-control text-ov-accent"
                                : "border border-ov-control text-ov-muted"
                          }`}
                        >
                          {isYouth
                            ? "Talent"
                            : mustChoose
                              ? "Choose player"
                              : isNew
                              ? "New"
                              : changedCount > 0
                                ? "Updated"
                                : "Unchanged"}
                        </span>
                      </td>
                      <td className={`px-3 py-1.5 ${cell("name") ?? ""}`}>
                        <Input
                          className="h-8 w-40 rounded-lg border-ov-control bg-transparent text-sm"
                          value={draft.name}
                          onChange={(event) =>
                            patchDraft(index, { name: event.target.value, match_player_id: null, as_new: false })
                          }
                        />
                        {showChoice && (
                          <div className="mt-1.5 w-40">
                            <Select
                              value={draft.as_new ? "__new" : (draft.match_player_id ?? "")}
                              onValueChange={(value) =>
                                patchDraft(
                                  index,
                                  value === "__new"
                                    ? { as_new: true, match_player_id: null }
                                    : { as_new: false, match_player_id: value },
                                )
                              }
                            >
                              <SelectTrigger
                                aria-label={`Choose player for ${draft.name}`}
                                className={`h-8 w-full rounded-lg bg-transparent text-xs ${mustChoose ? "border-amber-400 text-amber-400" : "border-ov-control"}`}
                              >
                                <SelectValue placeholder="Choose player" />
                              </SelectTrigger>
                              <SelectContent>
                                {options.map((playerId) => {
                                  const player = importSquad.find((entry) => entry.id === playerId);
                                  if (!player) return null;
                                  return (
                                    <SelectItem key={playerId} value={playerId}>
                                      {player.name}
                                      {player.position ? ` · ${player.position}` : ""}
                                      {player.age != null ? ` · ${player.age}` : ""}
                                    </SelectItem>
                                  );
                                })}
                                <SelectItem value="__new">New player</SelectItem>
                              </SelectContent>
                            </Select>
                            {mustChoose && resolution?.status === "choose" && (
                              <div className="mt-1 text-[11px] text-amber-400">{resolution.reason}</div>
                            )}
                          </div>
                        )}
                        {!isYouth && (
                          <label className="mt-1.5 flex min-h-6 w-40 items-center gap-2 text-[11px] text-ov-muted">
                            <input
                              type="checkbox"
                              checked={isOnLoan(draft.stats)}
                              onChange={(event) =>
                                patchDraft(index, { stats: { ...(draft.stats ?? {}), on_loan: event.target.checked } })
                              }
                            />
                            <span className="truncate">
                              On loan
                            </span>
                          </label>
                        )}
                        {!isNew && diff?.playerName && diff.playerName !== draft.name && (
                          <div className="mt-1 text-[11px] text-ov-muted">
                            matches {diff.playerName}
                          </div>
                        )}
                      </td>
                      <td className={`px-3 py-1.5 ${cell("position") ?? ""}`}>
                        <PositionSelect
                          className="h-8 w-24 rounded-lg border-ov-control bg-transparent text-sm"
                          value={draft.position ?? null}
                          allowEmpty
                          onChange={(next) => patchDraft(index, { position: next })}
                        />
                        {changeBadge("position", index)}
                      </td>

                      <td className={`px-3 py-1.5 ${cell("overall") ?? ""}`}>
                        {numberField(index, "overall", draft)}
                        {changeBadge("overall", index)}
                      </td>
                      <td className={`px-3 py-1.5 ${cell("potential") ?? ""}`}>
                        {isYouth && (draft.potential_min != null || draft.potential_max != null) ? (
                          <div className="flex items-center gap-1">
                            {(["potential_min", "potential_max"] as const).map((key, i) => (
                              <span key={key} className="flex items-center gap-1">
                                {i === 1 && <span className="text-ov-muted">–</span>}
                                <Input
                                  type="number"
                                  inputMode="numeric"
                                  aria-label={i === 0 ? "POT min" : "POT max"}
                                  className="h-8 w-14 rounded-lg border-ov-control bg-transparent px-2 text-right text-sm tabular-nums"
                                  value={draft[key] ?? ""}
                                  onChange={(event) =>
                                    patchDraft(index, {
                                      [key]: event.target.value === "" ? null : Number(event.target.value),
                                    } as Partial<Draft>)
                                  }
                                />
                              </span>
                            ))}
                          </div>
                        ) : (
                          numberField(index, "potential", draft)
                        )}
                        {changeBadge("potential", index)}
                      </td>
                      <td className={`px-3 py-1.5 ${cell("age") ?? ""}`}>
                        {numberField(index, "age", draft)}
                        {changeBadge("age", index)}
                      </td>
                      <td className={`px-3 py-1.5 ${cell("market_value") ?? ""}`}>
                        {numberField(index, "market_value", draft)}
                        {changeBadge("market_value", index)}
                      </td>
                      <td className={`px-3 py-1.5 ${cell("wage") ?? ""}`}>
                        {numberField(index, "wage", draft)}
                        {changeBadge("wage", index)}
                      </td>
                      <td className={`px-3 py-1.5 ${cell("contract_until") ?? ""}`}>
                        <Input
                          className="h-8 w-24 rounded-lg border-ov-control bg-transparent text-sm"
                          value={draft.contract_until ?? ""}
                          onChange={(event) =>
                            patchDraft(index, { contract_until: event.target.value || null })
                          }
                        />
                        {changeBadge("contract_until", index)}
                      </td>

                      <td className="px-3 py-1.5 text-right">
                        <button
                          type="button"
                          aria-label={`Remove ${draft.name}`}
                          className="rounded-md p-2 text-ov-muted hover:text-ov-warn"
                          onClick={() =>
                            setDrafts((current) =>
                              current ? current.filter((_, i) => i !== index) : current,
                            )
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {imports.data && imports.data.length > 0 && (
        <section className={CARD}>
          <h2 className="border-b border-ov-line p-5 font-tight text-lg font-semibold tracking-[-0.03em]">
            Previous uploads
          </h2>
          <ul className="divide-y divide-ov-line">
            {imports.data.map((row) => {
              const failedRow = photoState(row, Date.now()) === "failed" && row.status !== "discarded";
              return (
                <li
                  key={row.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-3 text-sm"
                >
                  <span className="min-w-0">
                    <span className="block truncate">{importStatusLabel(row, Date.now())}</span>
                    <span className="block truncate text-xs text-ov-muted">
                      {new Date(row.created_at).toLocaleString("en-GB")}
                      {row.file_name ? ` · ${row.file_name}` : ""}
                    </span>
                  </span>
                  {failedRow && !batchData?.batchId ? (
                    <button
                      type="button"
                      className={`${OUTLINE} min-h-11 shrink-0`}
                      disabled={retryMutation.isPending}
                      onClick={() => retryMutation.mutate([row.id])}
                    >
                      Try again
                    </button>
                  ) : (
                    <span />
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {drafts && drafts.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-ov-border bg-ov-card/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pl-[calc(1rem+env(safe-area-inset-left))] pr-[calc(1rem+env(safe-area-inset-right))] backdrop-blur">
          <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3">
            <span className={`text-sm ${needChoice > 0 || failedCount > 0 ? "text-amber-400" : "text-ov-muted"}`}>
              {unreadWarning
                ? `${unreadWarning} — try again to save`
                : needChoice > 0
                ? `Choose a player for ${needChoice} ${needChoice === 1 ? "row" : "rows"} to save`
                : busy
                  ? "Reading the remaining photos…"
                  : `${squadDrafts.length} to the squad · ${youthDrafts.length} to the academy — not saved yet`}
            </span>
            <button
              type="button"
              className={PRIMARY}
              disabled={saveBlocked}
              onClick={() => saveMutation.mutate()}
            >
              {saveMutation.isPending ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
