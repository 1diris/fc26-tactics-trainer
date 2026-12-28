import { expect, test } from "bun:test";
import { pitchPlayerName } from "./pitch-display-name";

const cases = [
  ["Micky Van de Ven", "Van de Ven"],
  ["Matthijs De Ligt", "De Ligt"],
  ["Kevin De Bruyne", "De Bruyne"],
  ["Virgil Van Dijk", "Van Dijk"],
  ["Michele Di Gregorio", "Di Gregorio"],
  ["Alexis Mac Allister", "Mac Allister"],
  ["João Mário", "Mário"],
];

for (const [fullName, expected] of cases) {
  test(`pitch name for ${fullName}`, () => {
    expect(pitchPlayerName(fullName)).toBe(expected);
  });
}

test("prefix matching is case-insensitive and the display starts with a capital", () => {
  expect(pitchPlayerName("Micky van der Ven")).toBe("Van der Ven");
});
