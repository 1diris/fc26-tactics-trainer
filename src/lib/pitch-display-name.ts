const SURNAME_PREFIXES = new Set([
  "al",
  "da",
  "de",
  "der",
  "di",
  "dos",
  "el",
  "la",
  "le",
  "mac",
  "st",
  "ten",
  "ter",
  "van",
]);

/** Display-only surname for the pitch, including any surname prefixes. */
export function pitchPlayerName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";

  let start = parts.length - 1;
  while (start > 0) {
    const previous = parts[start - 1]?.toLowerCase().replace(/[.,]/g, "") ?? "";
    if (!SURNAME_PREFIXES.has(previous)) break;
    start -= 1;
  }

  const surname = parts.slice(start).join(" ");
  return surname.charAt(0).toUpperCase() + surname.slice(1);
}
