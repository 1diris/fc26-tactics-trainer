import { test, expect } from "bun:test";
import { accessibleChallenges, accessibleChallenge } from "./private.server";
import { getChallenge, challenges } from "./catalogue";

// The database is the visibility boundary; a filtered-out row must never be
// replaced by a bundled private definition or guessed fallback.
const client = (row) => ({ from: () => ({ select: () => ({ order: async () => ({ data: row ? [row] : [], error: null }), eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }) }) });
test("a private definition filtered out by ownership is not found", async () => {
  await expect(accessibleChallenge(client(null), "private-test")).rejects.toThrow("Challenge not found.");
});
test("a user without private definitions sees only the public catalogue", async () => {
  expect(await accessibleChallenges(client(null))).toEqual(challenges);
});
test("an accessible private definition is returned marked private", async () => {
  const definition = { ...getChallenge("betis-manquepierda"), id: "private-test", title: "Private test" };
  const result = await accessibleChallenge(client({ definition }), "private-test");
  expect(result.id).toBe("private-test");
  expect(result.private).toBe(true);
  expect((await accessibleChallenges(client({ definition }))).map(c => c.id)).toEqual(["betis-manquepierda", "private-test"]);
});
test("the bundled public catalogue contains no private definitions", () => {
  expect(challenges.map(c => c.id)).toEqual(["betis-manquepierda"]);
  expect(challenges.some(c => c.private)).toBe(false);
});