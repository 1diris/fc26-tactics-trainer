import betis from "./betis-manquepierda.json";

export type Verify = { method: string; metric?: string; operator?: string; value?: number | string | string[]; playerName?: string };
export type Goal = { id: string; text: string; points: number; category: string; verify: Verify; phase?: string; help?: string; trophy?: boolean };
export type Rule = { id: string; title: string; description: string; type: string; verify: Verify };
export type Challenge = {
  id: string; title: string; subtitle: string; game: string; club: string; league: string;
  seasons: number; difficulty: string; tags: string[]; description: string;
  startingPoint: { ovr: number; transferBudget?: string; formation: string; europe?: string; starts?: string };
  screens: Record<string, { label: string; hint: string }>;
  metrics: Record<string, { screen: string; type: string; extract: string }>;
  rules: Rule[]; seasonGoals: { season: number; label: string; theme: string; goals: Goal[] }[];
  penalties: { id: string; trigger: string; consequence: string; points: number }[];
  ranks: { min: number; max: number | null; title: string }[]; maxPoints: number;
  private?: boolean; wildcard?: { id: string; description: string }; badges?: { id: string; title: string }[]; rulesNote?: string;
  /** Optional game layer: cards drawn per period, tokens, player stories, hidden badges and the season review. */
  eventCards?: { id: string; title: string; text: string }[]; cardPeriods?: string[];
  tokenCosts?: { id: string; cost: number; text: string }[];
  stories?: { id: string; player: string; title: string; steps: string[] }[]; storiesNote?: string;
  secretBadges?: { id: string; title: string; text: string; rule: string }[];
  seasonReview?: { league: string; cups: string[]; europe: string; rivalLabel: string };
  celebrations?: boolean;
};
export const challenges: Challenge[] = [betis];
export function getChallenge(id: string) {
  const challenge = challenges.find((item) => item.id === id);
  if (!challenge) throw new Error("Challenge not found.");
  return challenge;
}
export type Reading = { screen_ok: boolean; club_visible: boolean; value: number | string | null; details: string; confidence: number };
export type Completion = { completed: boolean; source: "manual" | "auto" };
export function compare(value: Reading["value"], operator: string | undefined, target: Verify["value"]) {
  if (value === null) return false;
  if (operator === "in") return Array.isArray(target) && typeof value === "string" && target.includes(value);
  if (operator === "==") return value === target;
  if (typeof value !== "number" || typeof target !== "number" || !Number.isFinite(value)) return false;
  switch (operator) { case "<": return value < target; case "<=": return value <= target; case ">": return value > target; case ">=": return value >= target; default: return false; }
}
export function evaluate(reading: Reading, verify: Verify) {
  if (!reading.screen_ok || !reading.club_visible || reading.confidence < 0.8 || reading.value === null) return "pending";
  return compare(reading.value, verify.operator, verify.value) ? "approved" : "not_met";
}
export function score(challenge: Challenge, completions: Record<string, Completion>, penalties: number) {
  return challenge.seasonGoals.flatMap((season) => season.goals).reduce((total, goal) => total + (completions[goal.id]?.completed ? goal.points : 0), 0) + penalties * (challenge.penalties.find((penalty) => penalty.id === "p3")?.points ?? 0);
}
export function currentRank(challenge: Challenge, points: number) {
  if (challenge.private) return [...challenge.ranks].reverse().find(rank => points >= rank.min) ?? challenge.ranks[0];
  return challenge.ranks.find((rank) => points >= rank.min && (rank.max === null || points <= rank.max)) ?? challenge.ranks[0];
}
/** Presentation only: no completion, penalty or progress is changed. */
export function challengeStanding(challenge: Challenge, completions: Record<string, Completion>, points: number, careerSeason?: number) {
  const completedThrough = challenge.seasonGoals.reduce((last, season) =>
    season.goals.every((goal) => completions[goal.id]?.completed) ? Math.max(last, season.season) : last, 0);
  const currentSeason = Math.min(challenge.seasons, Math.max(1, careerSeason ?? completedThrough + 1));
  const finishedThrough = Math.max(completedThrough, (careerSeason ?? 1) - 1);
  const playedThrough = Math.max(finishedThrough, ...challenge.seasonGoals.filter((season) =>
    season.goals.some((goal) => completions[goal.id]?.completed)).map((season) => season.season));
  const available = challenge.seasonGoals.filter((season) => season.season <= playedThrough)
    .reduce((total, season) => total + season.goals.reduce((sum, goal) => sum + goal.points, 0), 0);
  const relativePoints = points / available * challenge.maxPoints;
  const rank = finishedThrough > 0 && available > 0 ? currentRank(challenge, challenge.private ? relativePoints : Math.floor(relativePoints)) : undefined;
  return { currentSeason, available, rank, label: rank?.title ?? `Season ${currentSeason} in progress` };
}
/** Format catalogue prose without modifying the supplied definition. */
export function challengeMoneyText(text: string) {
  return text.replace(/€(\d+(?:[.,]\d+)?)([MK])/g, (_, amount: string, unit: string) =>
    `€${amount.replace(",", ".")}${unit.toLowerCase()}`);
}
export function challengeSeasonNumber(challenge: Challenge, label: string | null | undefined, fallback = 1) {
  const firstYear = challenge.seasonGoals[0]?.label.match(/\d+/)?.[0];
  const year = label?.match(/\d+/)?.[0];
  return year && firstYear ? Math.min(challenge.seasons, Math.max(1, Number(year) % 100 - Number(firstYear) % 100 + 1)) : fallback;
}
/** Unlike the display season, matching must not clamp older/future seasons into this challenge. */
export function matchesChallengeSeason(challenge: Challenge, label: string, season: number) {
  const first = challenge.seasonGoals[0]?.label.match(/\d+/)?.[0];
  const year = label.match(/\d+/)?.[0];
  return Boolean(first && year && Number(year) % 100 - Number(first) % 100 + 1 === season);
}
export const MAX_UPLOADS = 5;
export const MAX_IMAGES = 3;