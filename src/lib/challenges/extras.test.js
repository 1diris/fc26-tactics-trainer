import { describe, expect, test } from "bun:test";
import { cardKey, cardsLeft, parseExtras, publicChallenge, seasonSummary, secretBadges, storyBadges, tokenCount } from "./extras";
import { parsePrivateChallenge } from "./definition";

const goal = (id, points, extra = {}) => ({ id, text: id, points, category: "x", verify: { method: "manual" }, ...extra });
const challenge = parsePrivateChallenge({
  id: "t", title: "T", subtitle: "", game: "", club: "", league: "", seasons: 2, difficulty: "hard", tags: [], description: "",
  startingPoint: { ovr: 80, formation: "4-3-3" }, screens: {}, metrics: {}, rules: [],
  seasonGoals: [
    { season: 1, label: "26/27", theme: "", goals: [goal("a", 10, { phase: "Autumn" }), goal("b", 15, { phase: "Finish", trophy: true })] },
    { season: 2, label: "27/28", theme: "", goals: [goal("c", 25, { phase: "Autumn" })] },
  ],
  penalties: [{ id: "p3", trigger: "", consequence: "", points: -5 }],
  ranks: [{ min: 0, max: 25, title: "Low" }, { min: 25, max: 50, title: "Mid" }, { min: 50, max: 75, title: "High" }, { min: 75, max: null, title: "Top" }], maxPoints: 100,
  eventCards: [{ id: "c1", title: "One", text: "" }, { id: "c2", title: "Two", text: "" }, { id: "c3", title: "Three", text: "" }], cardPeriods: ["Autumn", "January"],
  tokenCosts: [{ id: "t1", cost: 1, text: "" }, { id: "t2", cost: 2, text: "" }],
  stories: [{ id: "s1", player: "P", title: "Story", steps: ["x", "y"] }],
  secretBadges: [
    { id: "b1", title: "The Double", text: "", rule: "double" }, { id: "b2", title: "The Treble", text: "", rule: "treble" },
    { id: "b3", title: "Invincibles", text: "", rule: "invincibles" }, { id: "b4", title: "Derby King", text: "", rule: "derby_king" },
    { id: "b5", title: "Penny Pincher", text: "", rule: "penny_pincher" }, { id: "b6", title: "No Help Needed", text: "", rule: "no_tokens" },
  ],
  seasonReview: { league: "Premier League", cups: ["FA Cup", "League Cup"], europe: "Champions League", rivalLabel: "Wins" },
});
const season = (extra = {}) => ({ closedAt: "2027-06-01", bestMoment: "", trophies: [], unbeaten: false, profit: false, cityWins: 0, ...extra });
const titles = (extras) => secretBadges(challenge, parseExtras(extras)).map((badge) => badge.title);
const drawn = (cardId, result = null) => ({ cardId, drawnAt: "2026-12-26", result });

describe("event cards and tokens", () => {
  test("a card that was drawn cannot be drawn again", () => {
    const extras = parseExtras({ cards: { [cardKey(1, "Autumn")]: drawn("c2") } });
    expect(cardsLeft(challenge, extras).map((card) => card.id)).toEqual(["c1", "c3"]);
  });
  test("only a completed card earns a token; failing or skipping costs nothing", () => {
    const extras = parseExtras({ cards: { "1-Autumn": drawn("c1", "success"), "1-January": drawn("c2", "failed"), "2-Autumn": drawn("c3", "skipped") } });
    expect(tokenCount(extras)).toEqual({ earned: 1, spent: 0, balance: 1 });
  });
  test("spent tokens are taken off the balance", () => {
    const extras = parseExtras({ cards: { "1-Autumn": drawn("c1", "success"), "1-January": drawn("c2", "success"), "2-Autumn": drawn("c3", "success") }, tokensSpent: [{ optionId: "t2", cost: 2, at: "" }] });
    expect(tokenCount(extras)).toEqual({ earned: 3, spent: 2, balance: 1 });
  });
  test("nothing saved means no cards, no tokens and no badges", () => {
    expect(parseExtras(null)).toEqual({ cards: {}, tokensSpent: [], stories: {}, seasons: {} });
    expect(tokenCount(parseExtras(undefined)).balance).toBe(0);
    expect(titles({})).toEqual([]);
  });
});
describe("stories and badges", () => {
  test("a story gives its badge only when every step is done", () => {
    expect(storyBadges(challenge, parseExtras({ stories: { s1: 1 } }))).toEqual([]);
    expect(storyBadges(challenge, parseExtras({ stories: { s1: 2 } })).map((story) => story.title)).toEqual(["Story"]);
  });
  test("secret badges and undrawn cards never reach the browser", () => {
    const shown = publicChallenge(challenge, parseExtras({ cards: { "1-Autumn": drawn("c2") } }));
    expect(shown.secretBadges).toBeUndefined();
    expect(shown.eventCards.map((card) => card.id)).toEqual(["c2"]);
    expect(JSON.stringify(publicChallenge(challenge))).not.toContain("Derby King");
  });
  test("the Double is the league with a cup or the Champions League; the Treble needs all three", () => {
    expect(titles({ seasons: { 1: season({ trophies: ["Premier League"] }) } })).toEqual([]);
    expect(titles({ seasons: { 1: season({ trophies: ["Premier League", "League Cup"] }) } })).toEqual(["The Double"]);
    expect(titles({ seasons: { 1: season({ trophies: ["Premier League"] }), 2: season({ trophies: ["FA Cup"] }) } })).not.toContain("The Double");
    expect(titles({ seasons: { 1: season({ trophies: ["Premier League", "FA Cup", "Champions League"] }) } })).toEqual(["The Double", "The Treble"]);
  });
  test("Invincibles, Penny Pincher and Derby King (four wins over City in total)", () => {
    expect(titles({ seasons: { 1: season({ unbeaten: true, profit: true, cityWins: 2 }) } })).toEqual(["Invincibles", "Penny Pincher"]);
    expect(titles({ seasons: { 1: season({ cityWins: 2 }), 2: season({ cityWins: 2 }) } })).toEqual(["Derby King", "No Help Needed"]);
  });
  test("No Help Needed needs the last season finished and no token ever spent", () => {
    expect(titles({ seasons: { 1: season() } })).toEqual([]);
    expect(titles({ seasons: { 2: season() } })).toEqual(["No Help Needed"]);
    expect(titles({ seasons: { 2: season() }, tokensSpent: [{ optionId: "t1", cost: 1, at: "" }] })).toEqual([]);
  });
});
describe("season summary", () => {
  test("shows the season's points, its completed cards and the rank on seasons played", () => {
    const extras = parseExtras({ cards: { "1-Autumn": drawn("c1", "success"), "1-January": drawn("c2", "failed"), "2-Autumn": drawn("c3", "success") } });
    const done = { a: { completed: true, source: "manual" }, b: { completed: true, source: "manual" } };
    expect(seasonSummary(challenge, done, 0, extras, 1)).toMatchObject({ points: 25, max: 25, cardsDrawn: 2, cardsCompleted: 1, rank: "Top" });
    expect(seasonSummary(challenge, done, 0, extras, 2)).toMatchObject({ points: 0, max: 25, cardsDrawn: 1, cardsCompleted: 1, rank: "High" });
    expect(seasonSummary(challenge, done, 2, extras, 1)).toMatchObject({ points: 25, total: 15, rank: "High" });
  });
});
