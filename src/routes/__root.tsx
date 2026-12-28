import type { ErrorComponentProps } from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { supabase } from "@/integrations/supabase/client";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { APP_BACKGROUND } from "../lib/app-colors";
import homeIcon from "@/assets/career-chronicles-180-v3-black.png.asset.json";
import shareImage from "@/assets/career-chronicles-preview-v2.png.asset.json";


function NotFoundComponent() {
  return (
    <div className="ov-page flex items-center justify-center px-6 text-ov-text">
      <div className="max-w-md text-center">
        <h1 className="!text-[56px] !font-light leading-none !tracking-[-0.04em] text-ov-text">404</h1>
        <h2 className="mt-4 text-[20px] font-medium text-ov-text">Page not found</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-ov-muted">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-8">
          <Link
            to="/"
            className="inline-flex min-h-12 items-center justify-center rounded-xl bg-ov-accent px-6 text-[15px] font-medium text-ov-bg transition-opacity duration-200 hover:opacity-90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "apple-mobile-web-app-title", content: "Career Chronicles" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "color-scheme", content: "dark" },
      { name: "theme-color", content: APP_BACKGROUND },
      { name: "google-site-verification", content: "AtS8cfZGGqbNukD97xAYkw2uUsMfZOv2i8Vwa9svSSs" },
      { title: "Career Chronicles — Career Mode assistant" },
      {
        name: "description",
        content:
          "Turn Career Mode screenshots into an organised squad, review player data, plan tactics and manage transfers.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:image", content: `https://careerchronicles.app${shareImage.url}` },
      { name: "twitter:image", content: `https://careerchronicles.app${shareImage.url}` },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      // Fonts must not block the first paint.
      {
        rel: "preload",
        as: "style",
        href: "https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=Archivo:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&family=Inter:wght@400;500;600&family=Inter+Tight:wght@600;700&family=DM+Mono:wght@400;500&display=swap",
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=Archivo:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&family=Inter:wght@400;500;600&family=Inter+Tight:wght@600;700&family=DM+Mono:wght@400;500&display=swap",
        media: "print",
        "data-font-css": "true",
      } as unknown as { rel: string },
      { rel: "icon", href: "/favicon-v2.svg", type: "image/svg+xml" },
      { rel: "manifest", href: "/manifest.webmanifest?v=4" },
      {
        rel: "apple-touch-icon",
        href: homeIcon.url,
        sizes: "180x180",
        type: "image/png",
      },
    ],
    scripts: [
      {
        children:
          "requestAnimationFrame(function(){document.querySelectorAll('link[data-font-css]').forEach(function(l){l.media='all'})})",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="da">
      <head>
        <HeadContent />
        {/* Same colour for light and dark phones; head() keeps only one tag per name. */}
        <meta name="theme-color" media="(prefers-color-scheme: light)" content={APP_BACKGROUND} />
        <meta name="theme-color" media="(prefers-color-scheme: dark)" content={APP_BACKGROUND} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
    return () => data.subscription.unsubscribe();
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      <Toaster position="top-right" />
    </QueryClientProvider>
  );
}

