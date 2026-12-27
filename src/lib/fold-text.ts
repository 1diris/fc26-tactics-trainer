const SPECIAL: Record<string, string> = { ł: "l", ø: "o", đ: "d", ı: "i", ð: "d", ß: "ss", æ: "ae", œ: "oe", þ: "th" };

/**
 * Plain lower-case letters for searching: "Poznań" and "Poznan" fold to the
 * same text. Mirrors the `fold_text` database function behind
 * `fc_players.search_text`; change both together.
 */
export function foldText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[łøđıðßæœþ]/g, (letter) => SPECIAL[letter] ?? letter);
}
