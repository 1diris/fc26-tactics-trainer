import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Deletes the signed-in user's account: every stored photo, every career with
 * its squads, tactics and transfers, challenge progress and the login itself.
 */
export const deleteAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ confirm: z.literal("DELETE") }).parse(input))
  .handler(async ({ context }) => {
    const { removeOwnPhotos } = await import("./photo-storage.server");
    // As the user: can only ever reach this user's own photos.
    await removeOwnPhotos(context.supabase);

    // The account being deleted is always the one that made this request.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;
    const { error: progressError } = await supabaseAdmin.from("challenge_progress").delete().eq("user_id", userId);
    if (progressError) throw new Error("Your account could not be deleted. Try again.");
    const { error: evidenceError } = await supabaseAdmin.from("challenge_verifications").delete().eq("user_id", userId);
    if (evidenceError) throw new Error("Your account could not be deleted. Try again.");
    // Careers, seasons, players, tactics, transfer targets, academy players,
    // imports and the profile are deleted together with the login.
    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (error) {
      console.error("[account] delete failed", error.message);
      throw new Error("Your account could not be deleted. Try again.");
    }
    return { deleted: true };
  });
