import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { listChallenges } from "@/lib/challenges.functions";

const catalogueQuery = () => queryOptions({ queryKey: ["challenge-catalogue"], queryFn: () => listChallenges(), staleTime: 30_000 });

export const Route = createFileRoute("/_authenticated/challenges/")({
  staticData: { sitemap: false },
  loader: ({ context }) => context.queryClient.ensureQueryData(catalogueQuery()),
  errorComponent: () => <p className="p-6">Challenges could not be loaded. Please try again.</p>,
  notFoundComponent: () => <p className="p-6">Challenge not found.</p>,
  head: () => ({ meta: [{ title: "Challenges — Career Chronicles" }, { name: "description", content: "Career Mode challenges with season goals, house rules and screenshot evidence." }, { property: "og:title", content: "Challenges — Career Chronicles" }, { property: "og:description", content: "Take on a five-season Career Mode challenge." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: ChallengesPage,
});
function ChallengesPage() {
  const { data: challenges } = useSuspenseQuery(catalogueQuery());
  return (
    <div className="ov-page text-ov-text">
      <AppHeader />
      <main className="mx-auto max-w-[848px] px-6 pb-16 pt-10">
        <h1>Challenges</h1>
        <p className="mt-2 text-[15px] text-ov-muted">Pick a club. Set the rules. Build your legacy.</p>
        <ul className="mt-10 space-y-4">
          {challenges.map((challenge) => (
            <li key={challenge.id}>
              <article className="rounded-xl bg-ov-card p-6">
                <p className="text-[13px] text-ov-muted">
                  {challenge.club} · {challenge.league} · {challenge.game}
                </p>
                {challenge.private && <p className="mt-2 text-[13px] text-ov-muted">Private · Only you</p>}
                <h2 className="mt-2 text-xl font-medium">{challenge.title}</h2>
                <p className="mt-1 text-[15px] text-ov-muted">{challenge.subtitle}</p>
                <p className="mt-4 text-[15px] leading-relaxed">{challenge.description}</p>
                <p className="mt-4 text-[13px] leading-relaxed text-ov-muted">
                  {challenge.seasons} seasons · {challenge.maxPoints} points · {challenge.difficulty}
                </p>
                <p className="mt-1 text-[13px] leading-relaxed text-ov-muted">{challenge.tags.join(" · ")}</p>
                <Link
                  to="/challenges/$challengeId"
                  params={{ challengeId: challenge.id }}
                  className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-ov-accent px-5 text-[15px] font-medium text-ov-bg transition-opacity duration-200 hover:opacity-90 sm:w-auto"
                >
                  Start challenge <ArrowRight className="size-4" strokeWidth={1.75} aria-hidden />
                </Link>
              </article>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
