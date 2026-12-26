import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { isValidScreenshot } from "./screenshot-rules";
import type { Json } from "@/integrations/supabase/types";

const BUCKET = "career-screenshots";

/**
 * Downloads an uploaded screenshot, sends it to Lovable AI and returns the
 * extracted players for the user to review before anything is saved.
 */
export const analyzeScreenshot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        careerId: z.string().uuid(),
        seasonId: z.string().uuid(),
        storagePath: z.string().min(1),
        mimeType: z.string().min(3),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // A reading that was cut off (the phone left the app) never reached its
    // error handler and would otherwise stay "processing" for ever.
    await supabase
      .from("screenshot_imports")
      .update({ status: "failed", error_message: "Connection lost before the photo was read." })
      .eq("career_id", data.careerId)
      .eq("storage_path", data.storagePath)
      .eq("status", "processing");

    // Trying the same photo again reuses a finished reading instead of paying for a new one.
    const { data: finished } = await supabase
      .from("screenshot_imports")
      .select("id, raw_result")
      .eq("career_id", data.careerId)
      .eq("storage_path", data.storagePath)
      .eq("status", "extracted")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (finished?.raw_result) {
      const { playersFromRaw } = await import("./ai-extract.server");
      const reused = playersFromRaw(finished.raw_result);
      if (reused.length > 0) return { importId: finished.id, players: reused };
    }

    const { data: importRow, error: importError } = await supabase
      .from("screenshot_imports")
      .insert({
        career_id: data.careerId,
        season_id: data.seasonId,
        user_id: userId,
        storage_path: data.storagePath,
        status: "processing",
      })
      .select("id")
      .single();
    if (importError || !importRow) {
      throw new Error(importError?.message ?? "Could not create import.");
    }

    try {
      const { data: file, error: downloadError } = await supabase.storage
        .from(BUCKET)
        .download(data.storagePath);
      if (downloadError || !file) {
        throw new Error(downloadError?.message ?? "Could not download the uploaded image.");
      }

      if (!isValidScreenshot(file.type, file.size, 15 * 1024 * 1024)) {
        throw new Error("Use a non-empty PNG, JPG or WebP image under 15 MB.");
      }

      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = "";
      const chunkSize = 0x8000;
      for (let offset = 0; offset < bytes.length; offset += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
      }
      const dataUrl = `data:${file.type};base64,${btoa(binary)}`;

      const { extractPlayersFromImage } = await import("./ai-extract.server");
      const { players, raw } = await extractPlayersFromImage(dataUrl);

      await supabase
        .from("screenshot_imports")
        .update({
          status: players.length > 0 ? "extracted" : "empty",
          raw_result: raw as Json,
          player_count: players.length,
        })
        .eq("id", importRow.id);

      return { importId: importRow.id, players };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error during analysis.";
      await supabase
        .from("screenshot_imports")
        .update({ status: "failed", error_message: message })
        .eq("id", importRow.id);
      throw new Error(message);
    }
  });

export const listImports = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ careerId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("screenshot_imports")
      .select("id, status, player_count, error_message, created_at")
      .eq("career_id", data.careerId)
      .order("created_at", { ascending: false })
      .limit(15);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });
