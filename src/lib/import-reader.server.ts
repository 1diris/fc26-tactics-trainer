import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { isValidScreenshot } from "./screenshot-rules";
import { stopsQueue } from "./import-batch";

const BUCKET = "career-screenshots";

type Client = SupabaseClient<Database>;
type ClaimedImport = { id: string; storage_path: string; batch_id: string | null; user_id: string; career_id: string; attempts: number };

/**
 * Reads one photo that the caller has already claimed (status "processing")
 * and stores the result on its row. Never throws: a failure is saved on the row.
 */
export async function readClaimedImport(client: Client, row: ClaimedImport): Promise<void> {
  try {
    // The reader may run with full access: only ever open the owner's own folder.
    if (!row.storage_path.startsWith(`${row.user_id}/${row.career_id}/`)) {
      throw new Error("The photo is no longer stored. Choose it again.");
    }
    const { data: file, error: downloadError } = await client.storage.from(BUCKET).download(row.storage_path);
    if (downloadError || !file) throw new Error("The photo is no longer stored. Choose it again.");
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

    const { error } = await client
      .from("screenshot_imports")
      .update({
        status: players.length > 0 ? "extracted" : "empty",
        error_message: players.length > 0 ? null : "No players were found in this photo.",
        raw_result: raw as Json,
        player_count: players.length,
      })
      .eq("id", row.id)
      .eq("attempts", row.attempts)
      .eq("status", "processing");
    if (error) throw new Error(error.message);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error while reading the photo.";
    console.error("[import] photo could not be read", row.id, message);
    // Out of credits, blocked or rate limited: stop the photos still waiting
    // in this round, so they do not fail one by one. "Try again" restarts them.
    if (row.batch_id && stopsQueue(message)) {
      await client
        .from("screenshot_imports")
        .update({ status: "failed", error_message: message })
        .eq("batch_id", row.batch_id)
        .eq("status", "queued");
    }
    await client
      .from("screenshot_imports")
      .update({ status: "failed", error_message: message })
      .eq("id", row.id)
      .eq("attempts", row.attempts)
      .eq("status", "processing");
  }
}
