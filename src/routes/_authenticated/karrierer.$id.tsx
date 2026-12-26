import { createFileRoute, Link, Outlet, useParams, useRouterState } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeftRight,
  LayoutGrid,
  Star,
  Target,
  Upload,
  Users,
} from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { CareerBadge, ClubName } from "@/components/club-badge";
import { clubIdentity } from "@/lib/club-identity";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { careerDataQuery } from "@/lib/career-queries";
import { setCurrentSeason } from "@/lib/career.functions";
import { sortedSeasons } from "@/lib/squad";

export const Route = createFileRoute("/_authenticated/karrierer/$id")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Career dashboard — Career Chronicles" },
      { name: "description", content: "Manage your saved Career Mode club, squad, tactics, academy and transfers." },
      { property: "og:title", content: "Career dashboard — Career Chronicles" },
      { property: "og:description", content: "Your club's Career Mode management workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CareerLayout,
});

const NAV_ITEMS = [
  { to: "/karrierer/$id", label: "Overview", exact: true, Icon: LayoutGrid },
  { to: "/karrierer/$id/trup", label: "Squad", exact: false, Icon: Users },
  { to: "/karrierer/$id/taktik", label: "Tactics", exact: false, Icon: Target },
  { to: "/karrierer/$id/akademi", label: "Academy", exact: false, Icon: Star },
  { to: "/karrierer/$id/marked", label: "Transfers", exact: false, Icon: ArrowLeftRight },
  { to: "/karrierer/$id/import", label: "Import", exact: false, Icon: Upload },
] as const;

// Phones get five items; Import is a button on Squad instead.
const BOTTOM_ITEMS = NAV_ITEMS.filter((item) => item.label !== "Import");


function CareerLayout() {
  const { id } = useParams({ from: "/_authenticated/karrierer/$id" });
  // Presentation only: the pages already in the approved layout use the narrow column.
  const narrow = useRouterState({
    select: (state) => {
      const rest = state.location.pathname.replace(/\/$/, "").slice(`/karrierer/${id}`.length);
      return rest === "" || rest === "/trup" || rest === "/taktik" || rest === "/marked" || rest === "/akademi" || rest.startsWith("/spiller/");
    },
  });
  const { data } = useSuspenseQuery(careerDataQuery(id));
  const queryClient = useQueryClient();
  const changeSeason = useServerFn(setCurrentSeason);

  const identity = clubIdentity(data.career.club, data.career.badge);
  const seasons = sortedSeasons(data.seasons);
  const activeSeasonId = data.career.current_season_id ?? seasons[0]?.id ?? "";

  const seasonMutation = useMutation({
    mutationFn: (seasonId: string) => changeSeason({ data: { careerId: id, seasonId } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["career", id] }),
  });

  return (
    <div className={`minimal-overview-shell min-h-screen bg-ov-bg${narrow ? " minimal-narrow" : ""}`}>
      <AppHeader />
      <div className="border-b border-ov-line bg-ov-bg font-body">
        <div className="mx-auto max-w-[1200px] px-5 pt-6 pb-6 sm:pb-0">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
            <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
              <CareerBadge club={data.career.club} badge={data.career.badge} size={44} />
              <div className="min-w-0">
                <p className="text-[13px] text-ov-muted">{data.career.league ?? "Career"}</p>
                <h1 className="mt-1 font-tight text-3xl font-bold tracking-[-0.03em] text-ov-text sm:text-[40px] sm:leading-[1.1]">
                  <ClubName full={identity.fullName} short={identity.shortName} />
                </h1>
              </div>
            </div>
            {seasons.length > 0 && (
              <div className="w-[140px] sm:w-[160px]">
                <p className="mb-1.5 text-[13px] text-ov-muted">Season</p>
                <Select
                  value={activeSeasonId}
                  onValueChange={(value) => seasonMutation.mutate(value)}
                >
                  <SelectTrigger
                    aria-label="Active season"
                    className="h-11 rounded-xl border-ov-line bg-ov-card text-[15px] text-ov-text"
                  >
                    <SelectValue placeholder="Season" />
                  </SelectTrigger>
                  <SelectContent>
                    {seasons.map((season) => (
                      <SelectItem key={season.id} value={season.id}>
                        {season.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <nav aria-label="Career tabs" className="-mx-5 mt-6 hidden sm:flex overflow-x-auto px-5 [scrollbar-width:none]">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                params={{ id }}
                activeOptions={{ exact: item.exact }}
                className="group relative mr-7 shrink-0 whitespace-nowrap py-3 text-[15px] text-ov-muted transition-colors hover:text-ov-text data-[status=active]:font-medium data-[status=active]:text-ov-text"
              >
                {item.label}
                <span className="absolute bottom-0 left-0 right-0 hidden h-0.5 rounded-t-full bg-ov-accent group-data-[status=active]:block" />
              </Link>
            ))}
          </nav>
        </div>
      </div>
      <main className="mx-auto max-w-[1200px] px-5 pt-8 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:pb-8">
        <Outlet />
      </main>

      <nav
        aria-label="Career bottom navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 border-t border-ov-line bg-ov-bg pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] sm:hidden"
        style={{ minHeight: "calc(3.5rem + env(safe-area-inset-bottom))" }}
      >
        {BOTTOM_ITEMS.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            params={{ id }}
            activeOptions={{ exact: item.exact }}
            className="flex min-h-11 flex-col items-center justify-center gap-1 py-2 text-ov-muted transition-colors duration-200 data-[status=active]:text-ov-accent"
          >
            <item.Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden />
            <span className="text-[11px]">{item.label}</span>
          </Link>
        ))}
      </nav>

    </div>
  );
}
