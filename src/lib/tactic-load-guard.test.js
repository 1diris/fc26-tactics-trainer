import { expect, test } from "bun:test";
import { TacticLoadGuard } from "./tactic-load-guard";

test("slow saved-lineup response stays pending, then hydrates once", async () => {
  const guard = new TacticLoadGuard();
  let release;
  const response = new Promise((resolve) => { release = resolve; });
  let ready = false;
  const loading = response.then(() => { ready = true; });
  expect(guard.consume("Standard", ready)).toBe(false);
  release();
  await loading;
  expect(guard.consume("Standard", ready)).toBe(true);
  expect(guard.consume("Standard", ready)).toBe(false);
});

test("a suggestion after initial load survives a late refetch", () => {
  const guard = new TacticLoadGuard();
  let lineup = { GK: "saved" };
  expect(guard.consume("Standard", true)).toBe(true);
  guard.edit("Standard");
  lineup = { GK: "suggested" };
  if (guard.consume("Standard", true)) lineup = { GK: "late saved" };
  expect(lineup).toEqual({ GK: "suggested" });
});

test("an unsaved edit before a slow initial response is never overwritten", () => {
  const guard = new TacticLoadGuard();
  expect(guard.consume("Standard", false)).toBe(false);
  guard.edit("Standard");
  expect(guard.consume("Standard", true)).toBe(false);
  expect(guard.consume("Standard", true)).toBe(false);
});

test("selecting another tactic hydrates that tactic, including returning to Standard", () => {
  const guard = new TacticLoadGuard();
  guard.edit("Standard");
  expect(guard.consume("Alternate", false)).toBe(false);
  expect(guard.consume("Alternate", true)).toBe(true);
  expect(guard.consume("Standard", true)).toBe(true);
});