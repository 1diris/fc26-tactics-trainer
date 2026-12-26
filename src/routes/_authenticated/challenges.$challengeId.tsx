import { stripPhotoMetadata } from "@/lib/photo-clean";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ArrowLeft, ChevronDown, Trophy, RotateCcw, Plus, Minus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AppHeader } from "@/components/app-header";
import { Button } from "@/components/ui/button";
import { ChallengeObjective } from "@/components/challenge-objective";
import { supabase } from "@/integrations/supabase/client";
import { score, challengeStanding, challengeMoneyText, challengeSeasonNumber, type Completion } from "@/lib/challenges/catalogue";
import { seasonPhases, currentPhase, nextUp } from "@/lib/challenges/phases";
import { getChallengeProgress, startChallenge, updateChallenge, verifyChallengeGoal, unlinkChallenge, changeChallengeExtras } from "@/lib/challenges.functions";
import { cardKey, seasonSummary, tokenCount } from "@/lib/challenges/extras";
import { EventCard, TokensSection, StoriesSection, BadgesSection, SeasonSummary, TrophyCelebration } from "@/components/challenge-extras";

const progressQuery = (challengeId: string) => queryOptions({ queryKey: ["challenge", challengeId], queryFn: () => getChallengeProgress({ data: { challengeId } }), staleTime: 0 });
export const Route = createFileRoute("/_authenticated/challenges/$challengeId")({
  staticData: { sitemap: false },
  loader: ({ params, context }) => context.queryClient.ensureQueryData(progressQuery(params.challengeId)),
  errorComponent: () => <div className="ov-page p-6"><p>Challenge not found or unavailable.</p><Link to="/challenges" className="mt-4 inline-flex min-h-11 items-center underline">Challenges</Link></div>,
  notFoundComponent: () => <p className="p-6">Challenge not found.</p>,
  head: ({ loaderData }) => { const challenge = loaderData?.challenge; return { meta: [{ title: `${challenge?.title ?? "Challenge"} — Career Chronicles` }, { name: "description", content: challenge?.description ?? "Career Mode challenge" }, { property: "og:title", content: `${challenge?.title ?? "Challenge"} — Career Chronicles` }, { property: "og:description", content: challenge?.description ?? "Career Mode challenge" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }, { name: "robots", content: "noindex, nofollow" }] }; },
  component: ChallengePage,
});
function ChallengePage() {
  const { challengeId } = Route.useParams();
  const { data } = useSuspenseQuery(progressQuery(challengeId));
  const challenge = data.challenge;
  const queryClient = useQueryClient(); const start = useServerFn(startChallenge); const update = useServerFn(updateChallenge); const verify = useServerFn(verifyChallengeGoal); const unlink = useServerFn(unlinkChallenge); const unlinkMutation = useMutation({ mutationFn: () => unlink({ data: { challengeId } }), onSuccess: () => { refresh(); queryClient.invalidateQueries({ queryKey: ["career-challenges"] }); toast.success("Challenge unlinked"); }, onError: (e: Error) => toast.error(e.message) });
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmWildcard, setConfirmWildcard] = useState(false);
  const completions = (data.progress?.completions ?? {}) as Record<string, Completion>;
  const points = score(challenge, completions, data.progress?.penalty_count ?? 0);
  const careerSeason = challengeSeasonNumber(challenge, data.career?.seasonLabel);
  const standing = challengeStanding(challenge, completions, points, data.career ? careerSeason : undefined);
  const rank = standing.rank;
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["challenge", challengeId] });
  const startMutation = useMutation({ mutationFn: () => start({ data: { challengeId } }), onSuccess: refresh, onError: (error) => toast.error(error.message) });
  const change = useMutation({ mutationFn: (action: { action: "goal" | "penalty" | "reset"; goalId?: string; completed?: boolean; delta?: number }) => update({ data: { challengeId, ...action } }), onSuccess: (_, action) => {
    setConfirmReset(false); setConfirmWildcard(false); void refresh(); queryClient.invalidateQueries({ queryKey: ["career-challenges"] });
    // A calm note for a goal, the bigger moment for a trophy.
    const goal = action.action === "goal" && action.completed && challenge.celebrations ? challenge.seasonGoals.flatMap((season) => season.goals).find((item) => item.id === action.goalId) : undefined;
    if (goal?.trophy) setTrophy({ text: challengeMoneyText(goal.text), points: goal.points });
    else if (goal) toast.success(`Goal completed · +${goal.points} p`);
  }, onError: (error) => toast.error(error.message) });
  const [trophy, setTrophy] = useState<{ text: string; points: number } | null>(null);
  const extras = data.extras;
  const changeExtras = useServerFn(changeChallengeExtras);
  type ExtrasChange = { action: "draw" | "card_result" | "spend" | "story" | "season"; season?: number; period?: string; key?: string; result?: "success" | "failed" | "skipped" | null; optionId?: string; storyId?: string; done?: number; bestMoment?: string; trophies?: string[]; unbeaten?: boolean; profit?: boolean; cityWins?: number };
  const game = useMutation({ mutationFn: (change: ExtrasChange) => changeExtras({ data: { challengeId, ...change } }), onSuccess: async (result, change) => {
    await refresh();
    if (change.action === "card_result" && change.result === "success") toast.success("Card completed · +1 token");
    if (change.action === "story") { const story = challenge.stories?.find((item) => item.id === change.storyId); if (story && change.done === story.steps.length) toast.success(`Badge earned: ${story.title}`); }
    for (const title of result.newBadges) toast.success(`Secret badge found: ${title}`);
  }, onError: (error) => toast.error(error.message) });
  const hasGame = Boolean(challenge.cardPeriods?.length);
  async function upload(goalId: string, files: File[]) {
    const { data: session } = await supabase.auth.getUser(); if (!session.user) throw new Error("Please sign in again.");
    const paths: string[] = []; let submitted = false;
    try {
      for (const file of files) {
        // Only the picture leaves the device: location and other metadata are removed first.
        const clean = await stripPhotoMetadata(file);
        const path = `${session.user.id}/${challengeId}/${goalId}/${crypto.randomUUID()}.${clean.type === "image/png" ? "png" : "jpg"}`; const { error } = await supabase.storage.from("challenge-screenshots").upload(path, clean, { contentType: clean.type }); if (error) throw new Error(error.message); paths.push(path); }
      submitted = true; await verify({ data: { challengeId, goalId, paths } });
    } finally { if (!submitted && paths.length) await supabase.storage.from("challenge-screenshots").remove(paths); await refresh(); }
  }
  const objective = (item: { id: string; verify: import("@/lib/challenges/catalogue").Verify }, title: string, description?: string, goalPoints?: number, hard?: boolean) => <ChallengeObjective key={item.id} challenge={challenge} id={item.id} title={challengeMoneyText(title)} description={description ? challengeMoneyText(description) : undefined} points={goalPoints} hard={hard} verify={item.verify} live={data.liveGoals[item.id]} completion={completions[item.id]} history={data.history} busy={change.isPending || !data.progress} onToggle={(completed) => change.mutate({ action: "goal", goalId: item.id, completed })} onUpload={(files) => upload(item.id, files)} />;
  const facts: [string, string | number][] = [
    ["Starting OVR", challenge.startingPoint.ovr],
    ...(challenge.startingPoint.transferBudget ? ([["Transfer budget", challengeMoneyText(challenge.startingPoint.transferBudget)]] as [string, string][]) : []),
    ...(challenge.startingPoint.starts ? ([["Starts", challenge.startingPoint.starts]] as [string, string][]) : []),
    ["Formation", challenge.startingPoint.formation],
    ...(challenge.startingPoint.europe ? ([["Europe", challenge.startingPoint.europe]] as [string, string][]) : []),
    ["Seasons", challenge.seasons],
  ];
  const phased = challenge.seasonGoals.some((season) => seasonPhases(season.goals).length > 0);
  const upcoming = phased && data.progress ? nextUp(challenge, completions, standing.currentSeason) : [];
  const drawnCard = (season: number, period: string) => { const state = extras.cards[cardKey(season, period)]; return { state, card: challenge.eventCards?.find((item) => item.id === state?.cardId) }; };
  const activeCard = (challenge.cardPeriods ?? []).map((period) => drawnCard(standing.currentSeason, period)).find((item) => item.state?.result === null)?.card;
  const quiet =
    "inline-flex min-h-11 items-center gap-2 rounded-xl border border-ov-line px-4 text-[15px] text-ov-text transition-colors duration-200 hover:bg-ov-card disabled:opacity-50";
  const label = "text-[13px] text-ov-muted";
  const penaltyCount = data.progress?.penalty_count ?? 0;

  return (
    <div className="ov-page text-ov-text">
      <AppHeader />
      <main className="mx-auto max-w-[848px] px-6 pb-36 pt-6">
        <Link
          to="/challenges"
          className="inline-flex min-h-11 items-center gap-2 text-[15px] text-ov-muted transition-colors duration-200 hover:text-ov-text"
        >
          <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden />
          Challenges
        </Link>

        <header className="mt-4">
          <p className={label}>
            {challenge.club} · {challenge.league} · {challenge.game}
          </p>
          {challenge.private && <p className="mt-2 text-[13px] text-ov-muted">Private · Only you</p>}
          <h1 className="mt-2">{challenge.title}</h1>
          <p className="mt-2 text-[15px] text-ov-muted">{challenge.subtitle}</p>
          {upcoming.length > 0 && (
            <section className="mt-6" aria-labelledby="next-up-heading">
              <h2 id="next-up-heading" className={label}>Next up</h2>
              <ul className="mt-2 border-t border-ov-line">
                {upcoming.map((item) => (
                  <li key={item.goal.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 border-b border-ov-line py-3">
                    <span className="min-w-0">
                      <span className="block text-[15px] leading-relaxed">{challengeMoneyText(item.goal.text)}</span>
                      <span className="mt-1 block text-[13px] text-ov-muted">
                        Season {item.season}{item.phase ? ` · ${item.phase}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 pt-0.5 text-[13px] tabular-nums text-ov-muted">+{item.goal.points} p</span>
                  </li>
                ))}
              </ul>
              {activeCard && (
                <p className="border-b border-ov-line py-3 text-[15px] leading-relaxed">
                  <span className="block text-[13px] text-ov-muted">Event card · {activeCard.title}</span>
                  {activeCard.text}
                </p>
              )}
            </section>
          )}
          <p className="mt-4 text-[15px] leading-relaxed text-ov-muted">{challenge.description}</p>
          <dl className="mt-6 grid grid-cols-2 gap-x-6 border-t border-ov-line sm:grid-cols-3">
            {facts.map(([name, value]) => (
              <div key={name} className="border-b border-ov-line py-4">
                <dt className={label}>{name}</dt>
                <dd className="mt-1 text-[15px]">{value}</dd>
              </div>
            ))}
          </dl>
          {data.career && (
            <p className="mt-4 flex flex-wrap items-center gap-3 text-[15px] text-ov-muted">
              <span>
                Linked to career:{" "}
                <Link to="/karrierer/$id" params={{ id: data.career.id }} className="text-ov-text underline underline-offset-4">
                  {data.career.club} · {data.career.name}
                </Link>
              </span>
              <button type="button" disabled={unlinkMutation.isPending} onClick={() => unlinkMutation.mutate()} className={quiet}>
                Unlink
              </button>
            </p>
          )}
        </header>

        {!data.progress && (
          <div className="mt-8">
            <Button
              disabled={startMutation.isPending}
              onClick={() => startMutation.mutate()}
              className="min-h-12 w-full rounded-xl bg-ov-accent px-5 text-[15px] font-medium text-ov-bg shadow-none hover:bg-ov-accent/90 sm:w-auto"
            >
              {startMutation.isPending ? <Loader2 className="animate-spin" /> : <Trophy />}
              Start challenge
            </Button>
          </div>
        )}

        <section className="mt-10" aria-labelledby="season-goals-heading">
          <h2 id="season-goals-heading" className={label}>Season goals</h2>
          <div className="mt-2">
            {challenge.seasonGoals.map((season) => (
              <details key={`${season.season}-${standing.currentSeason}`} open={season.season === standing.currentSeason} className="group/season">
                <summary className="min-h-11 cursor-pointer list-none border-b border-ov-line py-4 [&::-webkit-details-marker]:hidden">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4">
                    <h3 className="text-[17px] font-medium">
                      Season {season.season} <span className="font-normal text-ov-muted">· {season.label}</span>
                    </h3>
                    <span className="flex items-center gap-2 text-[13px] tabular-nums text-ov-muted">
                      {season.goals.reduce((sum, goal) => sum + (completions[goal.id]?.completed ? goal.points : 0), 0)} /{" "}
                      {season.goals.reduce((sum, goal) => sum + goal.points, 0)} p
                      <ChevronDown className="size-4 shrink-0 transition-transform group-open/season:rotate-180" aria-hidden />
                    </span>
                  </div>
                  <p className="mt-2 text-[13px] leading-relaxed text-ov-muted">{season.theme}</p>
                </summary>
                {seasonPhases(season.goals).length === 0
                  ? season.goals.map((goal) => objective(goal, goal.text, goal.help, goal.points))
                  : seasonPhases(season.goals).map((phase) => {
                      const active = season.season === standing.currentSeason && phase.phase === currentPhase(season.goals, completions);
                      return (
                        <details key={`${phase.phase}-${active}`} open={active} className="group/phase">
                          <summary className="grid min-h-11 cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-ov-line py-3 pl-4 [&::-webkit-details-marker]:hidden">
                            <h4 className="text-[15px] font-medium">{phase.phase}</h4>
                            <span className="flex items-center gap-2 text-[13px] tabular-nums text-ov-muted">
                              {phase.goals.reduce((sum, goal) => sum + (completions[goal.id]?.completed ? goal.points : 0), 0)} /{" "}
                              {phase.goals.reduce((sum, goal) => sum + goal.points, 0)} p
                              <ChevronDown className="size-4 shrink-0 transition-transform group-open/phase:rotate-180" aria-hidden />
                            </span>
                          </summary>
                          {phase.goals.map((goal) => objective(goal, goal.text, goal.help, goal.points))}
                          {challenge.cardPeriods?.includes(phase.phase) && (
                            <EventCard
                              period={phase.phase} {...drawnCard(season.season, phase.phase)} left={data.cardsLeft}
                              canDraw={Boolean(data.progress) && season.season <= standing.currentSeason} busy={game.isPending}
                              onDraw={() => game.mutate({ action: "draw", season: season.season, period: phase.phase })}
                              onResult={(result) => game.mutate({ action: "card_result", key: cardKey(season.season, phase.phase), result })}
                            />
                          )}
                        </details>
                      );
                    })}
                {hasGame && data.progress && (
                  <SeasonSummary
                    challenge={challenge} season={season.season} closed={extras.seasons[String(season.season)]}
                    summary={seasonSummary(challenge, completions, penaltyCount, extras, season.season)}
                    canFinish={season.season <= standing.currentSeason} busy={game.isPending}
                    onSave={(answers) => game.mutateAsync({ action: "season", season: season.season, ...answers })}
                  />
                )}
              </details>
            ))}
          </div>
        </section>

        <div className="mt-10 border-t border-ov-line">
          {challenge.wildcard && (
            <section className="border-b border-ov-line py-4" aria-label="Wildcard">
              <p className="text-[15px]">{completions[challenge.wildcard.id]?.completed ? "Wildcard used" : "Wildcard available"}</p>
              <p className="mt-2 text-[13px] leading-relaxed text-ov-muted">{challenge.wildcard.description} Do not add a penalty for that breach.</p>
              {!completions[challenge.wildcard.id]?.completed && (confirmWildcard ? <div className="mt-3"><p className="text-[15px]">Use your only wildcard? This cannot be undone without resetting the challenge.</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" className={quiet} disabled={change.isPending} onClick={() => change.mutate({ action: "goal", goalId: challenge.wildcard!.id, completed: true })}>Confirm wildcard</button><button type="button" className={quiet} onClick={() => setConfirmWildcard(false)}>Cancel</button></div></div> : <button type="button" className={`${quiet} mt-3`} disabled={!data.progress || change.isPending} onClick={() => setConfirmWildcard(true)}>Use wildcard</button>)}
            </section>
          )}
          <details className="ov-section">
            <summary>
              House rules <ChevronDown className="ov-chevron size-4" aria-hidden />
            </summary>
            <div className="pb-2">
              {challenge.rulesNote && <p className="pb-2 text-[13px] leading-relaxed text-ov-muted">{challenge.rulesNote}</p>}
              {challenge.rules.map((rule) => objective(rule, rule.title, rule.description, undefined, rule.type === "hard"))}
            </div>
          </details>

          {challenge.badges && <details className="ov-section"><summary>Badges · No points<ChevronDown className="ov-chevron size-4" aria-hidden /></summary><div className="pb-4">{challenge.badges.map(badge => badge.id === "badge-no-wildcard" && completions[challenge.wildcard?.id ?? ""]?.completed ? <p key={badge.id} className="py-4 text-[15px] text-ov-muted">{badge.title} · Not eligible</p> : objective({ id: badge.id, verify: { method: "manual" } }, badge.title, badge.id === "badge-no-wildcard" ? "Confirm at the end of season 5 if the wildcard was never used." : undefined))}</div></details>}

          {hasGame && data.progress && (
            <>
              <TokensSection challenge={challenge} extras={extras} penaltyCount={penaltyCount} busy={game.isPending} onSpend={(optionId) => game.mutate({ action: "spend", optionId })} />
              <StoriesSection challenge={challenge} extras={extras} busy={game.isPending} onStep={(storyId, done) => game.mutate({ action: "story", storyId, done })} />
              <BadgesSection challenge={challenge} extras={extras} secret={data.secret} />
            </>
          )}

          <details className="ov-section">
            <summary>
              <span>
                Penalties{penaltyCount > 0 && <span className="text-ov-muted"> · {penaltyCount}</span>}
              </span>
              <ChevronDown className="ov-chevron size-4" aria-hidden />
            </summary>
            <div className="pb-6">
              {challenge.penalties.map((penalty) => (
                <div key={penalty.id} className="border-t border-ov-line py-4 first:border-t-0 first:pt-0">
                  <p className="text-[15px]">{penalty.trigger}</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-ov-muted">{penalty.consequence}</p>
                  {penalty.id === "p3" && (
                    <div className="mt-3 flex items-center justify-between gap-4">
                      <span className="text-[13px] text-ov-muted">−5 p each</span>
                      <div className="flex items-center gap-3">
                        <Button
                          size="icon"
                          variant="outline"
                          className="size-11 rounded-xl border-ov-line bg-transparent shadow-none"
                          title="Remove penalty"
                          aria-label="Remove penalty"
                          disabled={!data.progress || !data.progress.penalty_count || change.isPending}
                          onClick={() => change.mutate({ action: "penalty", delta: -1 })}
                        >
                          <Minus />
                        </Button>
                        <span className="w-6 text-center text-xl tabular-nums">{penaltyCount}</span>
                        <Button
                          size="icon"
                          variant="outline"
                          className="size-11 rounded-xl border-ov-line bg-transparent shadow-none"
                          title="Add penalty"
                          aria-label="Add penalty"
                          disabled={!data.progress || change.isPending}
                          onClick={() => change.mutate({ action: "penalty", delta: 1 })}
                        >
                          <Plus />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </details>

          <details className="ov-section">
            <summary>
              <span>
                Manager ranks<span className="text-ov-muted"> · {standing.label}</span>
              </span>
              <ChevronDown className="ov-chevron size-4" aria-hidden />
            </summary>
            <p className="pb-2 text-[13px] text-ov-muted">Rank compares points with the maximum available in seasons played so far. Points and overall progress stay unchanged.</p>
            <ul className="pb-4">
              {challenge.ranks.map((item, index) => (
                <li key={item.title} className="flex items-baseline justify-between gap-4 py-2 text-[15px]">
                  <span className={rank?.title === item.title ? "font-medium" : "text-ov-muted"}>
                    {item.title}
                    {rank?.title === item.title ? " · Current rank" : ""}
                  </span>
                  <span className="shrink-0 text-[13px] tabular-nums text-ov-muted">
                    {Math.round(item.min / challenge.maxPoints * 100)}%{challenge.ranks[index + 1] ? `–<${Math.round((challenge.ranks[index + 1]?.min ?? challenge.maxPoints) / challenge.maxPoints * 100)}%` : "+"}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        </div>

        {data.progress && (
          <section className="mt-6">
            {confirmReset ? (
              <>
                <p className="text-[15px]">{hasGame ? "Reset challenge? All checkboxes and penalties are cleared. All drawn cards, tokens, stories and season summaries are deleted. This cannot be undone." : "Reset all checkboxes and penalties? This cannot be undone."}</p>
                <p className="mt-1 text-[13px] text-ov-muted">Screenshot history and upload limits are retained.</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" className={`${quiet} border-ov-danger text-ov-danger`} disabled={change.isPending} onClick={() => change.mutate({ action: "reset" })}>
                    Reset challenge
                  </button>
                  <button type="button" className={quiet} onClick={() => setConfirmReset(false)}>
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                className="inline-flex min-h-11 items-center gap-2 text-[15px] text-ov-muted transition-colors duration-200 hover:text-ov-text"
                onClick={() => setConfirmReset(true)}
              >
                <RotateCcw className="size-4" strokeWidth={1.75} aria-hidden />
                Reset challenge
              </button>
            )}
          </section>
        )}
      </main>

      <TrophyCelebration goal={trophy} onClose={() => setTrophy(null)} />
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ov-line bg-ov-card pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
        <div className="mx-auto flex max-w-[848px] items-center gap-5 px-6 py-4">
          <div className="min-w-0 shrink-0">
            <p className="text-[15px] font-medium tabular-nums">
              {points} / {challenge.maxPoints} p
            </p>
            <p className="truncate text-[13px] text-ov-muted">{standing.label}{hasGame && data.progress ? ` · ${tokenCount(extras).balance} token${tokenCount(extras).balance === 1 ? "" : "s"}` : ""}</p>
          </div>
          <progress
            max={challenge.maxPoints}
            value={Math.max(0, points)}
            aria-label="Challenge points"
            className="h-1 min-w-0 flex-1 overflow-hidden rounded-xl [&::-moz-progress-bar]:bg-ov-muted [&::-webkit-progress-bar]:bg-ov-line [&::-webkit-progress-value]:bg-ov-muted"
          />
        </div>
      </div>
    </div>
  );
}
