import type { Challenge, Completion, Goal } from "./catalogue";

export type Phase = { phase: string; goals: Goal[] };
/** A season's goals grouped by phase, in the order the phases first appear. Empty when the season has no phases. */
export function seasonPhases(goals: Goal[]): Phase[] {
  const phases: Phase[] = [];
  for (const goal of goals) {
    if (!goal.phase) continue;
    const existing = phases.find((item) => item.phase === goal.phase);
    if (existing) existing.goals.push(goal);
    else phases.push({ phase: goal.phase, goals: [goal] });
  }
  return phases;
}
/**
 * The phase the season has reached, read from the ticks only: the latest phase
 * with a completed goal, or the one after it once every goal there is done.
 * A phase is never reopened by an earlier, unfinished one.
 */
export function currentPhase(goals: Goal[], completions: Record<string, Completion>): string | null {
  const phases = seasonPhases(goals);
  if (!phases.length) return null;
  const done = (goal: Goal) => completions[goal.id]?.completed === true;
  let index = 0;
  phases.forEach((phase, i) => { if (phase.goals.some(done)) index = i; });
  if (phases[index]?.goals.every(done) && index < phases.length - 1) index += 1;
  return phases[index]?.phase ?? null;
}
export type UpcomingGoal = { goal: Goal; season: number; label: string; phase: string | null };
/** The nearest open goals: the current phase first, then later phases and seasons. */
export function nextUp(challenge: Challenge, completions: Record<string, Completion>, currentSeason: number, count = 3): UpcomingGoal[] {
  const upcoming: UpcomingGoal[] = [];
  for (const season of challenge.seasonGoals) {
    if (season.season < currentSeason) continue;
    const phases = seasonPhases(season.goals);
    const from = season.season === currentSeason ? currentPhase(season.goals, completions) : null;
    const start = Math.max(0, phases.findIndex((phase) => phase.phase === from));
    const goals = phases.length ? phases.slice(start).flatMap((phase) => phase.goals) : season.goals;
    for (const goal of goals) {
      if (completions[goal.id]?.completed) continue;
      upcoming.push({ goal, season: season.season, label: season.label, phase: goal.phase ?? null });
      if (upcoming.length === count) return upcoming;
    }
  }
  return upcoming;
}
