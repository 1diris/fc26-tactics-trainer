import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { PHOTO_RETENTION_DAYS, photoDeleteDue } from "@/lib/photo-retention";
import { CAREER_RESTORE_DAYS } from "@/lib/career-trash";

/**
 * Daily clean-up, called by the scheduler: deletes the original photos of
 * saved imports and of challenge screenshots already read, when they are still
 * stored, and every other photo after 7 days. The data read from them is kept.
 * Careers deleted more than 7 days ago are then permanently deleted, their
 * stored photos first. Readings of imports that were never saved are erased
 * with their photos, and files whose career no longer exists are removed.
 */
export const Route = createFileRoute("/api/public/jobs/delete-old-photos")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { CAREER_PHOTOS, CHALLENGE_PHOTOS, markChallengePhotosDeleted, markPhotosDeleted, removePhotos } = await import("@/lib/photo-storage.server");
        const args = { p_days: PHOTO_RETENTION_DAYS, p_limit: 500 };
        const [{ data, error: careerError }, { data: challengeData, error: challengeError }] = await Promise.all([
          supabaseAdmin.rpc("stale_career_photos", args),
          supabaseAdmin.rpc("stale_challenge_photos", args),
        ]);
        const error = careerError ?? challengeError;
        if (error) {
          console.error("[photos] clean-up could not list photos", error.message);
          return new Response("Server error", { status: 500 });
        }
        const now = Date.now();
        const paths = (data ?? [])
          .filter((photo) => photoDeleteDue({ saved: photo.saved, uploadedAt: photo.uploaded_at }, now))
          .map((photo) => photo.path);
        const challengePaths = (challengeData ?? [])
          .filter((photo) => photoDeleteDue({ saved: photo.saved, uploadedAt: photo.uploaded_at }, now))
          .map((photo) => photo.path);
        try {
          await removePhotos(supabaseAdmin, CHALLENGE_PHOTOS, challengePaths);
          await markChallengePhotosDeleted(supabaseAdmin, challengePaths);
          await removePhotos(supabaseAdmin, CAREER_PHOTOS, paths);
          await markPhotosDeleted(supabaseAdmin, paths);
        } catch (cause) {
          console.error("[photos] clean-up failed", cause instanceof Error ? cause.message : cause);
          return new Response("Server error", { status: 500 });
        }
        // Readings of unsaved, skipped and failed imports go with their photos.
        const { data: readings, error: readingError } = await supabaseAdmin.rpc("expire_import_readings", { p_days: PHOTO_RETENTION_DAYS });
        if (readingError) {
          console.error("[photos] readings not erased", readingError.message);
          return new Response("Server error", { status: 500 });
        }
        let careers = 0;
        let orphans = 0;
        try {
          const { purgeExpiredCareers, removeOrphanPhotos } = await import("@/lib/career-trash.server");
          careers = await purgeExpiredCareers(supabaseAdmin, CAREER_RESTORE_DAYS, now);
          orphans = await removeOrphanPhotos(supabaseAdmin);
        } catch (cause) {
          console.error("[careers] clean-up failed", cause instanceof Error ? cause.message : cause);
          return new Response("Server error", { status: 500 });
        }
        return Response.json({ deleted: paths.length + challengePaths.length, careers, readings: readings ?? 0, orphans });
      },
    },
  },
});
