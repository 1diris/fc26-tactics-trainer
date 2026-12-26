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