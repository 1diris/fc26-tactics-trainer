import { test, expect } from "bun:test";
import { liveCareerGoal } from "./live-goals";
import { score, challengeStanding, getChallenge, matchesChallengeSeason } from "./catalogue";
import { parsePrivateChallenge } from "./definition";

const player = (fields = {}) => ({ name: "Academy prospect", position: "RB", overall: 75, wage: 100000, stats: {}, ...fields });
const rb = { method: "career", metric: "best_rb_ovr", operator: ">=", value: 80 };
const wages = { method: "career", metric: "total_weekly_wages", operator: "<", value: 3000000 };
test("best RB shows live progress and reaches the target at 80", () => {
  expect(liveCareerGoal(rb, [player()])).toEqual({ label: "Best RB: 75 / 80", value: 75, reached: false });
  expect(liveCareerGoal(rb, [player({ overall: 80 })]).reached).toBe(true);
});
test("a loaned-out RB cannot fill the hole at right back; Danish HB is supported", () => {
  expect(liveCareerGoal(rb, [player({ overall: 85, stats: { on_loan: true } }), player({ position: "HB" })]).value).toBe(75);
});
test("named player uses exactly one saved player and the supplied 78 and 85 thresholds", () => {
  const verify = { method: "career", metric: "player_ovr", playerName: "Academy prospect", operator: ">=", value: 78 };
  expect(liveCareerGoal(verify, [player({ overall: 77 })]).reached).toBe(false);
  expect(liveCareerGoal(verify, [player({ overall: 78 })]).reached).toBe(true);
  expect(liveCareerGoal({ ...verify, value: 85 }, [player({ overall: 84 })]).reached).toBe(false);
  expect(liveCareerGoal({ ...verify, value: 85 }, [player({ overall: 85 })]).reached).toBe(true);
  expect(liveCareerGoal(verify, [player(), player({ overall: 90 })]).value).toBeNull();
});
test("wages include loaned-out players and must be strictly below three million", () => {
  const squad = [player({ wage: 2900000 }), player({ wage: 100000, stats: { on_loan: true } })];
  expect(liveCareerGoal(wages, squad)).toEqual({ label: "Wages: €3.0m / €3.0m", value: 3000000, reached: false });
  expect(liveCareerGoal(wages, [player({ wage: 2999999 })]).reached).toBe(true);
  expect(liveCareerGoal(wages, [player({ wage: 3200000 })]).label).toBe("Wages: €3.2m / €3.0m");
});
test("missing season, wage or OVR never suggests completion", () => {
  expect(liveCareerGoal(wages, []).value).toBeNull();
  expect(liveCareerGoal(wages, [player({ wage: null })]).reached).toBe(false);
  expect(liveCareerGoal(rb, [player({ overall: null })]).value).toBeNull();
});
test("live goals read that season only, never a clamped earlier or later season", () => {
  const c = { ...getChallenge("betis-manquepierda"), seasonGoals: [{ season: 1, label: "26/27", goals: [] }] };
  expect(matchesChallengeSeason(c, "2026-27", 1)).toBe(true);
  expect(matchesChallengeSeason(c, "27/28", 2)).toBe(true);
  expect(matchesChallengeSeason(c, "25/26", 1)).toBe(false);
  expect(matchesChallengeSeason(c, "31/32", 5)).toBe(false);
});
test("live suggestions do not award points or mutate saved squad or completions", () => {
  const squad = [player({ overall: 85 })];
  const before = JSON.stringify(squad);
  const completions = {};
  expect(liveCareerGoal(rb, squad).reached).toBe(true);
  expect(JSON.stringify(squad)).toBe(before);
  expect(score(getChallenge("betis-manquepierda"), completions, 0)).toBe(0);
  expect(completions).toEqual({});
});
test("private definition validates schema and keeps wildcard and badges outside points", () => {
  const base = getChallenge("betis-manquepierda");
  const challenge = parsePrivateChallenge({ ...base, wildcard: { id: "wildcard", description: "Once" }, badges: [{ id: "badge-double", title: "The Double" }] });
  expect(challenge.private).toBe(true);
  expect(score(challenge, { wildcard: { completed: true, source: "manual" }, "badge-double": { completed: true, source: "manual" } }, 0)).toBe(0);
  expect(score(challenge, {}, 2)).toBe(-10);
  expect(() => parsePrivateChallenge({ id: "incomplete" })).toThrow();
});
test("four manager rank bands are season-relative at 25, 50 and 75 percent", () => {
  const c = { ...getChallenge("betis-manquepierda"), ranks: [{ min: 0, max: 15, title: "Sacked by Christmas" }, { min: 16, max: 31, title: "Steady hand" }, { min: 32, max: 47, title: "Old Trafford favourite" }, { min: 48, max: null, title: "Sir material" }] };
  for (const [points, title] of [[0,"Sacked by Christmas"],[2,"Sacked by Christmas"],[3,"Steady hand"],[6,"Old Trafford favourite"],[9,"Sir material"],[12,"Sir material"]]) expect(challengeStanding(c, {}, points, 2).rank.title).toBe(title);
});
test("50-point private challenges use exact percentage boundaries without rounding down", () => {
  const c = { ...getChallenge("betis-manquepierda"), private: true, maxPoints: 50, ranks: [{ min: 0, max: 12.5, title: "Low" }, { min: 12.5, max: 25, title: "Steady" }, { min: 25, max: 37.5, title: "Favourite" }, { min: 37.5, max: null, title: "Top" }] };
  for (const [points, title] of [[2,"Low"],[3,"Steady"],[5,"Steady"],[6,"Favourite"],[8,"Favourite"],[9,"Top"],[12,"Top"]]) expect(challengeStanding(c, {}, points, 2).rank.title).toBe(title);
  expect(challengeStanding(c, {}, 0, 1).label).toBe("Season 1 in progress");
});
test("a private challenge can omit budget and show its mid-season start", () => {
  const base = getChallenge("betis-manquepierda");
  const c = parsePrivateChallenge({ ...base, startingPoint: { ovr: 84, formation: "4-2-1-3", starts: "Five matches into 26/27", europe: "UEFA Champions League" } });
  expect(c.startingPoint.transferBudget).toBeUndefined();
  expect(c.startingPoint.starts).toBe("Five matches into 26/27");
});
test("the replacement named-player target is 82 OVR and requires confirmation", () => {
  const verify = { method: "career", metric: "player_ovr", playerName: "Academy prospect", operator: ">=", value: 82 };
  expect(liveCareerGoal(verify, [player({ overall: 81 })]).reached).toBe(false);
  expect(liveCareerGoal(verify, [player({ overall: 82 })]).reached).toBe(true);
});
import { seasonPhases, currentPhase, nextUp } from "./phases";
const g = (id, phase, points = 1) => ({ id, text: id, points, category: phase, phase, verify: { method: "manual" } });
const phasedSeason = [g("a1", "Autumn"), g("a2", "Autumn"), g("j1", "January"), g("s1", "Spring"), g("f1", "Finish")];
const phased = { seasonGoals: [{ season: 1, label: "26/27", theme: "", goals: phasedSeason }, { season: 2, label: "27/28", theme: "", goals: [g("b1", "Autumn"), g("b2", "January")] }] };
const tick = (...ids) => Object.fromEntries(ids.map((id) => [id, { completed: true, source: "manual" }]));
test("goals group into Autumn, January, Spring and Finish in order", () => {
  expect(seasonPhases(phasedSeason).map((p) => [p.phase, p.goals.length])).toEqual([["Autumn", 2], ["January", 1], ["Spring", 1], ["Finish", 1]]);
});
test("the open phase starts at Autumn, moves on when a phase is done, and follows a tick in a later phase", () => {
  expect(currentPhase(phasedSeason, {})).toBe("Autumn");
  expect(currentPhase(phasedSeason, tick("a1"))).toBe("Autumn");
  expect(currentPhase(phasedSeason, tick("a1", "a2"))).toBe("January");
  expect(currentPhase(phasedSeason, tick("s1"))).toBe("Finish");
  expect(currentPhase(phasedSeason, tick("f1"))).toBe("Finish");
});
test("Next up shows the 3 nearest open goals from the current phase onward", () => {
  expect(nextUp(phased, {}, 1).map((u) => u.goal.id)).toEqual(["a1", "a2", "j1"]);
  expect(nextUp(phased, tick("a1"), 1).map((u) => u.goal.id)).toEqual(["a2", "j1", "s1"]);
  // A missed Autumn goal is not "next" once January has started.
  expect(nextUp(phased, tick("j1"), 1).map((u) => u.goal.id)).toEqual(["s1", "f1", "b1"]);
  expect(nextUp(phased, {}, 2).map((u) => [u.goal.id, u.season, u.phase])).toEqual([["b1", 2, "Autumn"], ["b2", 2, "January"]]);
});
test("average squad age below 25 leaves out loaned-out players and needs every age", () => {
  const age = { method: "career", metric: "average_squad_age", operator: "<", value: 25 };
  expect(liveCareerGoal(age, [player({ age: 24 }), player({ age: 25 }), player({ age: 40, stats: { on_loan: true } })])).toEqual({ label: "Average age: 24.5 / 25", value: 24.5, reached: true });
  expect(liveCareerGoal(age, [player({ age: 25 }), player({ age: 25 })]).reached).toBe(false);
  expect(liveCareerGoal(age, [player({ age: 24 }), player({ age: null })]).value).toBeNull();
});
test("loaned-out players count in total weekly wages", () => {
  expect(liveCareerGoal(wages, [player({ wage: 2000000 }), player({ wage: 1500000, stats: { on_loan: true } })]).reached).toBe(false);
});
test("a private definition keeps goal phases, help text and the rules note", () => {
  const base = { id: "x", title: "x", subtitle: "", game: "", club: "", league: "", seasons: 1, difficulty: "", tags: [], description: "", startingPoint: { ovr: 80, formation: "4-3-3" }, screens: {}, metrics: {}, rules: [], penalties: [], ranks: [{ min: 0, max: null, title: "r" }], maxPoints: 1, rulesNote: "note",
    seasonGoals: [{ season: 1, label: "26/27", theme: "", goals: [{ ...g("a", "Autumn"), help: "hint" }] }] };
  const parsed = parsePrivateChallenge(base);
  expect(parsed.rulesNote).toBe("note");
  expect(parsed.seasonGoals[0].goals[0]).toMatchObject({ phase: "Autumn", help: "hint" });
});
