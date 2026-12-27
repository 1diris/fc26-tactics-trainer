import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { STALE_MESSAGE, STALE_MS, importExpired, nextClientRead, photoState, type PhotoState } from "./import-batch";
import type { ExtractedPlayer } from "./ai-extract.server";

/** The address the user is on; the database turns it into the reader's address. */
function requestOrigin(): string {
  const request = getRequest();
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? url.host;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return "none";
  return `https://${host}`;
}

export type ImportPhoto = {
  id: string;
  name: string;
  path: string;
  state: PhotoState;
  error: string | null;
  players: ExtractedPlayer[];
};

/**
 * Queues uploaded photos for reading on the server. Reading is started by the
 * database, so it continues when the phone is locked or the app is closed.
 */
export const queueImportPhotos = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        careerId: z.string().uuid(),
        seasonId: z.string().uuid(),
        batchId: z.string().uuid(),
        photos: z
          .array(
            z.object({
              path: z.string().min(1).max(500),
              name: z.string().max(200),
              mimeType: z.string().min(3).max(100),
            }),
          )
          .min(1)
          .max(10),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("enqueue_screenshot_imports", {
      p_career_id: data.careerId,
      p_season_id: data.seasonId,
      p_batch_id: data.batchId,
      p_paths: data.photos.map((photo) => photo.path),
      p_names: data.photos.map((photo) => photo.name),
      p_mimes: data.photos.map((photo) => photo.mimeType),
      p_origin: requestOrigin(),
    });
    if (error) throw new Error(error.message);
    return { queued: data.photos.length };
  });

/** The round of photos that is uploaded but not saved yet, with what was read so far. */
export const getImportBatch = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ careerId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const now = Date.now();
    const cutoff = new Date(now - STALE_MS).toISOString();

    // A photo "processing" for more than 10 minutes will not finish: mark it failed.
    await supabase
      .from("screenshot_imports")
      .update({ status: "failed", error_message: STALE_MESSAGE })
      .eq("career_id", data.careerId)
      .eq("status", "processing")
      .or(`started_at.lt.${cutoff},and(started_at.is.null,created_at.lt.${cutoff})`);

    const { data: latest, error: latestError } = await supabase
      .from("screenshot_imports")
      .select("batch_id")
      .eq("career_id", data.careerId)
      .not("batch_id", "is", null)
      .not("status", "in", "(approved,discarded)")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (latestError) throw new Error(latestError.message);
    const batchId = latest?.batch_id ?? null;
    const none = { batchId: null, photos: [] as ImportPhoto[], clientRead: null as string | null };
    if (!batchId) return { ...none, expiredBatchId: null as string | null };

    const { data: rows, error } = await supabase
      .from("screenshot_imports")
      .select("id, status, error_message, storage_path, file_name, raw_result, started_at, created_at, updated_at, reading_deleted_at, photo_deleted_at")
      .eq("batch_id", batchId)
      .neq("status", "discarded")
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(60);
    if (error) throw new Error(error.message);
    // Its photos or readings were deleted by the 7-day rule: it cannot be reviewed or saved any more.
    if (importExpired(rows ?? [])) return { ...none, expiredBatchId: batchId as string | null };

    const { playersFromRaw } = await import("./ai-extract.server");
    const photos: ImportPhoto[] = (rows ?? []).map((row) => {
      const state = photoState(row, now);
      return {
        id: row.id,
        name: row.file_name ?? "Photo",
        path: row.storage_path,
        state,
        error:
          state === "failed"
            ? row.status === "processing"
              ? STALE_MESSAGE
              : (row.error_message ?? "The photo could not be read.")
            : null,
        players: row.status === "extracted" ? playersFromRaw(row.raw_result) : [],
      };
    });
    return {
      batchId,
      photos,
      expiredBatchId: null as string | null,
      clientRead: nextClientRead(rows ?? [], now, requestOrigin() === "none"),
    };
  });

/**
 * Reads one queued photo while the page is open. Used when the background
 * reader has not picked it up; the claim makes sure a photo is read only once.
 */
export const readImportNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ importId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: claimed, error } = await context.supabase.rpc("claim_screenshot_import", {
      p_import_id: data.importId,
    });
    if (error) throw new Error(error.message);
    const row = claimed?.[0];
    if (!row) return { read: false };
    const { readClaimedImport } = await import("./import-reader.server");
    await readClaimedImport(context.supabase, row);
    return { read: true };
  });

export const retryImports = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ ids: z.array(z.string().uuid()).min(1).max(40) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("retry_screenshot_imports", {
      p_ids: data.ids,
      p_origin: requestOrigin(),
    });
    if (error) throw new Error(error.message);
    return { retried: data.ids.length };
  });

/** Skips single photos, or closes the whole round after Save or Cancel. */
export const closeImports = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        careerId: z.string().uuid(),
        batchId: z.string().uuid(),
        outcome: z.enum(["approved", "discarded"]),
        ids: z.array(z.string().uuid()).max(60).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const scope = () =>
      supabase.from("screenshot_imports").update({ status: "discarded" }).eq("career_id", data.careerId).eq("batch_id", data.batchId);
    if (data.ids) {
      const { error } = await scope().in("id", data.ids);
      if (error) throw new Error(error.message);
      return { closed: true };
    }
    if (data.outcome === "approved") {
      const { error } = await supabase
        .from("screenshot_imports")
        .update({ status: "approved" })
        .eq("career_id", data.careerId)
        .eq("batch_id", data.batchId)
        .eq("status", "extracted");
      if (error) throw new Error(error.message);
    }
    const { error } = await scope().not("status", "in", "(approved,discarded)");
    if (error) throw new Error(error.message);
    if (data.outcome === "approved") {
      // The import is saved: the original photos are no longer needed.
      const { deleteSavedPhotos } = await import("./photo-storage.server");
      await deleteSavedPhotos(supabase, data.careerId, data.batchId);
    }
    return { closed: true };
  });

export const listImports = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ careerId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("screenshot_imports")
      .select("id, status, player_count, error_message, created_at, started_at, file_name, batch_id, reading_deleted_at, photo_deleted_at")
      .eq("career_id", data.careerId)
      .order("created_at", { ascending: false })
      .limit(15);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });
