import { test, expect } from "bun:test";
import { needsImportCheck, reviewOrder } from "./import-review";
const complete = { name: "Complete", position: "CM", overall: 80, age: 22, market_value: 2000000, wage: 0, contract_until: "1y 9m" };
test("missing and uncertain values come first, in their original order", () => {
  expect(reviewOrder([complete, { ...complete, overall: null }, { ...complete, uncertain_fields: ["wage"] }, complete])).toEqual([1, 2, 0, 3]);
});
test("unknown POT does not need checking; zero wage is valid", () => {
  expect(needsImportCheck({ ...complete, potential: null, uncertain_fields: ["potential"] })).toBe(false);
});
test("a player needing an identity choice comes first", () => {
  expect(reviewOrder([complete, complete], [false, true])).toEqual([1, 0]);
});
test("each required missing field needs checking", () => {
  for (const field of ["position", "overall", "age", "market_value", "wage", "contract_until"]) {
    expect(needsImportCheck({ ...complete, [field]: null })).toBe(true);
  }
  expect(needsImportCheck({ ...complete, name: " " })).toBe(true);
});
