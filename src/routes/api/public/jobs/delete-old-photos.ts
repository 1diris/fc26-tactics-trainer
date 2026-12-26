import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { PHOTO_RETENTION_DAYS, photoDeleteDue } from "@/lib/photo-retention";

/**
 * Daily clean-up, called by the scheduler: deletes the original photos of
 * saved imports that are still stored, and every other photo after 7 days.
 * The player data read from the photos is kept.
 */
export const Route = createFileRoute("/api/public/jobs/delete-old-photos")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { CAREER_PHOTOS, markPhotosDeleted, removePhotos } = await import("@/lib/photo-storage.server");
        const { data, error } = await supabaseAdmin.rpc("stale_career_photos", {
          p_days: PHOTO_RETENTION_DAYS,
          p_limit: 500,
        });
        if (error) {
          console.error("[photos] clean-up could not list photos", error.message);
          return new Response("Server error", { status: 500 });
        }
        const now = Date.now();
        const paths = (data ?? [])
          .filter((photo) => photoDeleteDue({ saved: photo.saved, uploadedAt: photo.uploaded_at }, now))
          .map((photo) => photo.path);
        try {
          await removePhotos(supabaseAdmin, CAREER_PHOTOS, paths);
          await markPhotosDeleted(supabaseAdmin, paths);
        } catch (cause) {
          console.error("[photos] clean-up failed", cause instanceof Error ? cause.message : cause);
          return new Response("Server error", { status: 500 });
        }
        return Response.json({ deleted: paths.length });
      },
    },
  },
});
