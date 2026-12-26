import { beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

// Opt-in live regression tests: only a private fixture created for a temporary
// account may be supplied. No real challenge ID is accepted.
const id = process.env.CHALLENGE_TOKEN_TEST_ID;
const enabled = id?.startsWith("zz-token-test-") === true;
let url, headers, userId;
if (enabled) {
  const session = JSON.parse(readFileSync("/root/.cache/lovable-auth/session.json", "utf8"));
  const env = Object.fromEntries(readFileSync(".env", "utf8").split("\n").filter((line) => line.includes("=")).map((line) => {
    const at = line.indexOf("="); return [line.slice(0, at), line.slice(at + 1).replace(/^"|"$/g, "")];
  }));
  userId = session.user_id;
  url = `${env.VITE_SUPABASE_URL}/rest/v1`;
  headers = { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" };
}
const cards = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`${Math.floor(i / 2) + 1}-${i % 2 ? "January" : "Autumn"}`, { cardId: `test-${i}`, drawnAt: "2026-12-26", result: "success" }]));
async function state() {
  const res = await fetch(`${url}/challenge_progress?challenge_id=eq.${id}&user_id=eq.${userId}&select=penalty_count,extras,completions`, { headers });
  expect(res.ok).toBe(true);
  const rows = await res.json(); expect(rows).toHaveLength(1); return rows[0];
}
async function seed(penalties, earned = 6) {
  const res = await fetch(`${url}/challenge_progress?challenge_id=eq.${id}&user_id=eq.${userId}`, { method: "PATCH", headers, body: JSON.stringify({ penalty_count: penalties, completions: {}, extras: { cards: Object.fromEntries(Object.entries(cards).slice(0, earned)), tokensSpent: [], stories: { test: 1 }, seasons: { 1: { bestMoment: "Test summary" } } } }) });
  expect(res.ok).toBe(true);
  expect((await state()).penalty_count).toBe(penalties);
}
const spend = () => fetch(`${url}/rpc/change_challenge_extras`, { method: "POST", headers, body: JSON.stringify({ p_challenge_id: id, p_action: "spend", p_payload: { optionId: "c26-t2" } }) });
describe.skipIf(!enabled)("temporary-account token penalty transaction", () => {
  beforeEach(async () => { await seed(2); });
  test("2 tokens remove exactly one −5 p penalty, leaving goals and other extras intact", async () => {
    const before = await state(); expect((await spend()).ok).toBe(true);
    const after = await state();
    expect(after.penalty_count).toBe(1);
    expect(after.penalty_count * -5 - before.penalty_count * -5).toBe(5);
    expect(after.extras.tokensSpent).toHaveLength(1);
    expect(after.extras.tokensSpent[0]).toMatchObject({ optionId: "c26-t2", cost: 2 });
    for (const key of ["cards", "stories", "seasons"]) expect(after.extras[key]).toEqual(before.extras[key]);
    expect(after.completions).toEqual(before.completions);
  });
  test("with no penalties, spending is rejected and no tokens are charged", async () => {
    await seed(0); const before = await state();
    const res = await spend(); expect(res.ok).toBe(false);
    expect((await res.json()).message).toBe("No penalties to remove");
    expect(await state()).toEqual(before);
  });
  test("insufficient tokens cannot remove a penalty", async () => {
    await seed(2, 1); const before = await state();
    const res = await spend(); expect(res.ok).toBe(false);
    expect((await res.json()).message).toBe("Not enough tokens");
    expect(await state()).toEqual(before);
  });
  test("two simultaneous spends cannot remove the last penalty twice", async () => {
    await seed(1);
    const responses = await Promise.all([spend(), spend()]);
    expect(responses.filter((res) => res.ok)).toHaveLength(1);
    const after = await state(); expect(after.penalty_count).toBe(0);
    expect(after.extras.tokensSpent).toHaveLength(1);
    expect(after.extras.tokensSpent[0].cost).toBe(2);
  });
});