import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  staticData: { sitemap: "exclude-subtree" },
  head: () => ({
    meta: [
      { title: "Account — Career Chronicles" },
      { name: "description", content: "Access your saved Career Mode careers, squads, tactics and challenges." },
      { property: "og:title", content: "Account — Career Chronicles" },
      { property: "og:description", content: "Your Career Mode workspace in Career Chronicles." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    return { user: data.user };
  },
  // A skeleton instead of a blank screen while the session is checked.
  pendingMs: 200,
  pendingComponent: () => (
    <div className="ov-page p-6">
      <div className="mx-auto max-w-[848px] space-y-4">
        <div className="h-8 w-48 animate-pulse rounded-xl bg-ov-card" />
        <div className="h-16 w-32 animate-pulse rounded-xl bg-ov-card" />
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="h-14 animate-pulse rounded-xl bg-ov-card" />
        ))}
      </div>
    </div>
  ),
  component: () => <Outlet />,
});
