import { currentRank, type Challenge, type Completion } from "./catalogue";

export type CardResult = "success" | "failed" | "skipped" | null;
export type DrawnCard = { cardId: string; drawnAt: string; result: CardResult };
export type SeasonClose = { closedAt: string; bestMoment: string; trophies: string[]; unbeaten: boolean; profit: boolean; cityWins: number };
/** Everything saved beside goals and penalties: drawn cards, spent tokens, story steps and season summaries. */
export type Extras = {
  cards: Record<string, DrawnCard>;
  tokensSpent: { optionId: string; cost: number; at: string }[];
  stories: Record<string, number>;
  seasons: Record<string, SeasonClose>;
};
const record = (value: unknown): Record<string, unknown> => (typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {});
/** Reads stored extras defensively; anything malformed is left out rather than guessed. */
export function parseExtras(value: unknown): Extras {
  const raw = record(value);
  const cards: Extras["cards"] = {};
  for (const [key, entry] of Object.entries(record(raw["cards"]))) {
    const card = record(entry);
    const result = card["result"];
    if (typeof card["cardId"] !== "string") continue;
    cards[key] = { cardId: card["cardId"], drawnAt: typeof card["drawnAt"] === "string" ? card["drawnAt"] : "", result: result === "success" || result === "failed" || result === "skipped" ? result : null };
  }
  const tokensSpent = (Array.isArray(raw["tokensSpent"]) ? raw["tokensSpent"] : []).map(record)
    .filter((entry) => typeof entry["optionId"] === "string" && typeof entry["cost"] === "number")
    .map((entry) => ({ optionId: entry["optionId"] as string, cost: entry["cost"] as number, at: typeof entry["at"] === "string" ? entry["at"] : "" }));
  const stories: Extras["stories"] = {};
  for (const [key, done] of Object.entries(record(raw["stories"]))) if (typeof done === "number") stories[key] = done;
  const seasons: Extras["seasons"] = {};
  for (const [key, entry] of Object.entries(record(raw["seasons"]))) {
    const season = record(entry);
    seasons[key] = {
      closedAt: typeof season["closedAt"] === "string" ? season["closedAt"] : "",
      bestMoment: typeof season["bestMoment"] === "string" ? season["bestMoment"] : "",
      trophies: Array.isArray(season["trophies"]) ? season["trophies"].filter((item): item is string => typeof item === "string") : [],
      unbeaten: season["unbeaten"] === true, profit: season["profit"] === true,
      cityWins: typeof season["cityWins"] === "number" ? season["cityWins"] : 0,
    };
  }
  return { cards, tokensSpent, stories, seasons };
}
export function cardKey(season: number, period: string) { return `${season}-${period}`; }
/** One token per completed card; failed, skipped and open cards give none. */
export function tokenCount(extras: Extras) {
  const earned = Object.values(extras.cards).filter((card) => card.result === "success").length;
  const spent = extras.tokensSpent.reduce((sum, entry) => sum + entry.cost, 0);
  return { earned, spent, balance: earned - spent };
}
/** Cards that can still be drawn: a card is never repeated. */
export function cardsLeft(challenge: Challenge, extras: Extras) {
  const used = new Set(Object.values(extras.cards).map((card) => card.cardId));
  return (challenge.eventCards ?? []).filter((card) => !used.has(card.id));
}
/** Steps of a story that are done, never more than the story has. */
export function storySteps(challenge: Challenge, extras: Extras, storyId: string) {
  const story = challenge.stories?.find((item) => item.id === storyId);
  return Math.max(0, Math.min(story?.steps.length ?? 0, extras.stories[storyId] ?? 0));
}
/** A completed story gives its badge. */
export function storyBadges(challenge: Challenge, extras: Extras) {
  return (challenge.stories ?? []).filter((story) => story.steps.length > 0 && storySteps(challenge, extras, story.id) === story.steps.length);
}
/** Secret badges earned so far, from the season summaries and the token history. */
export function secretBadges(challenge: Challenge, extras: Extras) {
  const review = challenge.seasonReview;
  const seasons = Object.values(extras.seasons);
  const won = (season: SeasonClose, trophy: string | undefined) => trophy !== undefined && season.trophies.includes(trophy);
  const earned = (rule: string) => {
    if (rule === "invincibles") return seasons.some((season) => season.unbeaten);
    if (rule === "penny_pincher") return seasons.some((season) => season.profit);
    if (rule === "derby_king") return seasons.reduce((sum, season) => sum + season.cityWins, 0) >= 4;
    if (rule === "no_tokens") return extras.seasons[String(challenge.seasons)] !== undefined && extras.tokensSpent.length === 0;
    if (!review) return false;
    const cup = (season: SeasonClose) => review.cups.some((name) => won(season, name));
    if (rule === "double") return seasons.some((season) => won(season, review.league) && (cup(season) || won(season, review.europe)));
    if (rule === "treble") return seasons.some((season) => won(season, review.league) && cup(season) && won(season, review.europe));
    return false;
  };
  return (challenge.secretBadges ?? []).filter((badge) => earned(badge.rule));
}
/** What the browser may see: secret badges are left out, and only cards already drawn are included. */
export function publicChallenge(challenge: Challenge, extras?: Extras): Challenge {
  const { secretBadges: _hidden, eventCards, ...rest } = challenge;
  const drawn = new Set(Object.values(extras?.cards ?? {}).map((card) => card.cardId));
  return eventCards ? { ...rest, eventCards: eventCards.filter((card) => drawn.has(card.id)) } : rest;
}
/** The season-end figures: this season's points, its cards, and the rank on everything played through it. */
export function seasonSummary(challenge: Challenge, completions: Record<string, Completion>, penaltyCount: number, extras: Extras, season: number) {
  const sum = (seasons: Challenge["seasonGoals"], done: boolean) => seasons.flatMap((item) => item.goals).reduce((total, goal) => total + (!done || completions[goal.id]?.completed ? goal.points : 0), 0);
  const own = challenge.seasonGoals.filter((item) => item.season === season);
  const through = challenge.seasonGoals.filter((item) => item.season <= season);
  const penalty = penaltyCount * (challenge.penalties.find((item) => item.id === "p3")?.points ?? 0);
  const available = sum(through, false);
  const total = sum(through, true) + penalty;
  const cards = (challenge.cardPeriods ?? []).map((period) => extras.cards[cardKey(season, period)]).filter((card): card is DrawnCard => card !== undefined);
  return {
    points: sum(own, true), max: sum(own, false), total, available,
    cardsDrawn: cards.length, cardsCompleted: cards.filter((card) => card.result === "success").length,
    rank: available > 0 ? currentRank(challenge, total / available * challenge.maxPoints)?.title ?? null : null,
  };
}
