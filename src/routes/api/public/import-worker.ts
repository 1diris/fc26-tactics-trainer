import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const Body = z.object({ importId: z.string().uuid(), token: z.string().uuid() });

/**
 * Called by the database for each queued squad photo, so reading continues
 * when the user's phone is locked. The one-time token on the photo's job is
 * the proof that the call comes from the database.
 */
export const Route = createFileRoute("/api/public/import-worker")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: z.infer<typeof Body>;
        try {
          body = Body.parse(await request.json());
        } catch {
          return new Response("Bad request", { status: 400 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        // Claims the photo only when the token matches and nobody reads it yet.
        const { data: claimed, error } = await supabaseAdmin.rpc("claim_screenshot_import", {
          p_import_id: body.importId,
          p_token: body.token,
        });
        if (error) return new Response("Server error", { status: 500 });
        const row = claimed?.[0];
        if (!row) return new Response("Unauthorized", { status: 401 });

        const { readClaimedImport } = await import("@/lib/import-reader.server");
        await readClaimedImport(supabaseAdmin, row);
        return Response.json({ ok: true });
      },
    },
  },
});
