import { normalizePosition } from "./football";

/**
 * Rules for linking a squad player to the shared player database.
 * A surname alone is not enough: the first name or initial must fit too, and
 * age and position have to support the link. The one exception is a player
 * the career started with whose club has exactly one database player of that
 * surname, with both age and position fitting.
 */

/** "surname" means only the surname is known: never enough for an automatic link. */
export type NameFit = "full" | "initial" | "known-as" | "nickname" | "surname";

export type DatabaseCandidate = {
  id: string;
  short_name: string;
  long_name?: string | null;
  age?: number | null;
  positions?: readonly string[] | null;
  overall?: number | null;
  nationality_name?: string | null;
  /** The club the player belongs to in the database (his original club). */
  club_name?: string | null;
};

export type SquadCandidate = {
  name: string;
  age?: number | null;
  position?: string | null;
  overall?: number | null;
  nationality?: string | null;
  /** Seasons between the career's first season and the season the age is from. */
  seasonsPlayed?: number;
  /** Part of the squad the career started with, not signed later. */
  originalSquad?: boolean;
};

const LETTERS: Record<string, string> = {
  ø: "o", æ: "ae", œ: "oe", ł: "l", đ: "d", ð: "d", ß: "ss", ı: "i", þ: "th",
};

/** Common short forms of first names, short form first. */
const NICKNAMES: readonly (readonly [string, string])[] = [
  ["matty", "matthew"], ["matt", "matthew"], ["mat", "matthew"], ["mike", "michael"],
  ["mikey", "michael"], ["bill", "william"], ["billy", "william"], ["will", "william"],
  ["tony", "anthony"], ["toni", "antonio"], ["tino", "valentino"], ["joe", "joseph"],
  ["joey", "joseph"], ["josh", "joshua"], ["harry", "harold"], ["harry", "henry"],
  ["jack", "john"], ["johnny", "john"], ["jonny", "jonathan"], ["jon", "jonathan"],
  ["charlie", "charles"], ["eddie", "edward"], ["ted", "edward"], ["teddy", "edward"],
  ["tom", "thomas"], ["tommy", "thomas"], ["jim", "james"], ["jimmy", "james"],
  ["jamie", "james"], ["bobby", "robert"], ["rob", "robert"], ["robbie", "robert"],
  ["andy", "andrew"], ["nick", "nicholas"], ["nico", "nicolas"], ["pepe", "jose"],
  ["paco", "francisco"], ["fran", "francisco"], ["kiko", "francisco"], ["quique", "enrique"],
  ["manu", "manuel"], ["manu", "emmanuel"], ["rafa", "rafael"], ["dani", "daniel"],
  ["santi", "santiago"], ["javi", "javier"], ["xavi", "xavier"], ["nacho", "ignacio"],
  ["lolo", "manuel"], ["chema", "jose"], ["juanmi", "juan"], ["leo", "lionel"],
  ["leo", "leonardo"], ["gabi", "gabriel"], ["fede", "federico"], ["ale", "alessandro"],
  ["sasha", "aleksandar"], ["sasha", "alexander"], ["sandro", "alessandro"],
];

const CP1252: Record<string, number> = {
  "€": 0x80, "‚": 0x82, "ƒ": 0x83, "„": 0x84, "…": 0x85, "†": 0x86, "‡": 0x87, "ˆ": 0x88, "‰": 0x89,
  "Š": 0x8a, "‹": 0x8b, "Œ": 0x8c, "Ž": 0x8e, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95,
  "–": 0x96, "—": 0x97, "˜": 0x98, "™": 0x99, "š": 0x9a, "›": 0x9b, "œ": 0x9c, "ž": 0x9e, "Ÿ": 0x9f,
};

/**
 * Some database names were stored with broken accents ("B. Å eÅ¡ko" for
 * "B. Šeško", "MartÃ­ VilÃ" for "Martí Vilà"). Puts the letters back when the
 * whole text can be read that way; otherwise returns it unchanged.
 */
export function repairMojibake(text: string): string {
  if (!/[\u00C2-\u00EF]/.test(text)) return text;
  const bytes: number[] = [];
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    let byte = code <= 0xff ? code : CP1252[char];
    if (byte === undefined) return text;
    // The second half of "Š" or "à" is a no-break space that was stored as a space.
    const previous = bytes.at(-1) ?? 0;
    if (char === " " && previous >= 0xc3 && previous <= 0xc5) byte = 0xa0;
    bytes.push(byte);
  }
  const last = bytes.at(-1) ?? 0;
  if (last >= 0xc3 && last <= 0xc5) bytes.push(0xa0);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(bytes));
  } catch {
    return text;
  }
}

/** Lower-case Latin name parts without accents, dots or other alphabets. */
export function nameTokens(name: string | null | undefined): string[] {
  if (!name) return [];
  return repairMojibake(name)
    // The database appends the name in its own script ("Andriy LuninЛунін"),
    // sometimes garbled; only the Latin part is compared. A word that is cut
    // in the middle is dropped whole, so half a name is never compared.
    .replace(/[A-Za-z]*[\u00C0-\u00FF](?![A-Za-z\u00C0-\u024F\s.'’-]|$)[\s\S]*$/u, "")
    .replace(/[^\u0000-\u024F\u1E00-\u1EFF][\s\S]*$/u, "")
    .toLowerCase()
    .replace(/[øæœłđðßıþ]/g, (char) => LETTERS[char] ?? char)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

const STRENGTH: Record<NameFit, number> = { full: 4, initial: 3, "known-as": 2, nickname: 1, surname: 0 };

function stronger(a: NameFit | null, b: NameFit | null): NameFit | null {
  if (!a) return b;
  if (!b) return a;
  return STRENGTH[a] >= STRENGTH[b] ? a : b;
}

/** How two first names relate: the same, an initial of each other, a nickname, or unrelated. */
function firstNameFit(left: string, right: string): NameFit | null {
  if (!left || !right) return null;
  if (left === right) return "full";
  if (left.length === 1 || right.length === 1) return left[0] === right[0] ? "initial" : null;
  const [short, long] = left.length <= right.length ? [left, right] : [right, left];
  if (short.length >= 3 && long.startsWith(short)) return "nickname";
  if (NICKNAMES.some(([nick, full]) => (nick === short && full === long) || (nick === long && full === short))) {
    return "nickname";
  }
  return null;
}

function fitAgainstShortName(squad: string[], short: string[]): NameFit | null {
  if (short.length === 0) return null;
  if (short.join(" ") === squad.join(" ")) return "full";
  const squadFirst = squad[0] ?? "";
  if (squad.length === 1) {
    // "Rodrigo" for a player listed as "Rodri"; a surname alone never counts.
    if (short.length === 1) return firstNameFit(squadFirst, short[0] ?? "") === "nickname" ? "nickname" : null;
    return short.at(-1) === squadFirst ? "surname" : null;
  }
  if (short.length === 1) {
    // Database lists a single known-as name, e.g. "Amad" for "Amad Diallo".
    return squadFirst === short[0] ? "known-as" : null;
  }
  if (squad.at(-1) !== short.at(-1)) return null;
  const middle = short.slice(1, -1);
  if (!middle.every((part) => squad.includes(part))) return null;
  return firstNameFit(squadFirst, short[0] ?? "");
}

function fitAgainstLongName(squad: string[], long: string[]): NameFit | null {
  if (long.length < 2) return null;
  const squadFirst = squad[0] ?? "";
  if (squad.length === 1) {
    // A single name must be the given name the player goes by, never the surname.
    if (squadFirst.length > 1 && long[0] === squadFirst) return "known-as";
    return long.slice(1).includes(squadFirst) ? "surname" : null;
  }
  const rest = squad.slice(1);
  if (!rest.every((part) => long.includes(part))) return null;
  if (squadFirst.length > 1 && long.includes(squadFirst) && long.indexOf(squadFirst) < long.length - 1) {
    return "full";
  }
  // An initial is only compared with the first given name.
  if (squadFirst.length === 1) return firstNameFit(squadFirst, long[0] ?? "");
  return long
    .slice(0, -1)
    .map((given) => firstNameFit(squadFirst, given))
    .reduce<NameFit | null>(stronger, null);
}

/**
 * Whether a squad name can be this database player. Returns null when the first
 * names disagree, e.g. "Jack Fletcher" against "I. Fletcher", and "surname"
 * when the squad name is a bare surname.
 */
export function nameFit(squadName: string, player: Pick<DatabaseCandidate, "short_name" | "long_name">): NameFit | null {
  const squad = nameTokens(squadName);
  if (squad.length === 0) return null;
  const long = nameTokens(player.long_name);
  const byLong = fitAgainstLongName(squad, long);
  let byShort = fitAgainstShortName(squad, nameTokens(player.short_name));
  // "J. Fletcher" only proves the initial: with a full first name on our side
  // the database's full name has to agree as well.
  if (byShort === "initial" && (squad[0] ?? "").length > 1 && long.length >= 2) byShort = null;
  return stronger(byShort, byLong);
}

/** Years a career age may differ from database age plus seasons played. */
export const AGE_TOLERANCE = 1;

/**
 * How a save's ages relate to the database when the career starts. Saves often
 * run a year ahead of the database from day one; `years` is that head start,
 * measured on links whose names agree, and `calibrated` says it was measured.
 */
export type AgeBaseline = { years: number; calibrated: boolean };

export const NO_BASELINE: AgeBaseline = { years: 0, calibrated: false };

/** `gaps` are career age minus seasons played minus database age, per trusted link. */
export function careerAgeBaseline(gaps: readonly number[]): AgeBaseline {
  if (gaps.length < 3) return NO_BASELINE;
  const sorted = [...gaps].sort((a, b) => a - b);
  return { years: sorted[Math.floor(sorted.length / 2)] ?? 0, calibrated: true };
}

/**
 * Compares the career age with database age plus the seasons played since the
 * career started. true = supports the link, false = contradicts it, null =
 * cannot tell.
 */
export function ageSupports(
  squadAge: number | null | undefined,
  databaseAge: number | null | undefined,
  seasonsPlayed = 0,
  baseline: AgeBaseline = NO_BASELINE,
): boolean | null {
  if (squadAge == null || databaseAge == null) return null;
  const off = squadAge - (databaseAge + seasonsPlayed + baseline.years);
  if (Math.abs(off) <= AGE_TOLERANCE) return true;
  // Before the head start is measured, a save up to three years ahead is undecided.
  if (!baseline.calibrated && off > 0 && off <= 3) return null;
  return false;
}

/** true = plays there in the database, false = keeper/outfield clash, null = cannot tell. */
export function positionSupports(squadPosition: string | null | undefined, databasePositions: readonly string[] | null | undefined): boolean | null {
  const own = normalizePosition(squadPosition);
  const theirs = (databasePositions ?? []).map((position) => normalizePosition(position)).filter(Boolean);
  if (!own || theirs.length === 0) return null;
  if (theirs.includes(own)) return true;
  if (own === "GK" || theirs[0] === "GK") return false;
  return null;
}

function clubKey(club: string | null | undefined): string {
  return nameTokens(club).join(" ");
}

/**
 * The database's name for the club a career is played with ("Dortmund" →
 * "Borussia Dortmund"). Null when no club or more than one club fits.
 */
export function resolveClub(careerClub: string | null | undefined, databaseClubs: readonly string[]): string | null {
  const wanted = nameTokens(careerClub);
  if (wanted.length === 0) return null;
  const clubs = [...new Set(databaseClubs)];
  const exact = clubs.filter((club) => clubKey(club) === wanted.join(" "));
  if (exact.length > 0) return exact.length === 1 ? (exact[0] ?? null) : null;
  const containing = clubs.filter((club) => {
    const tokens = nameTokens(club);
    return wanted.every((token) => tokens.includes(token));
  });
  return containing.length === 1 ? (containing[0] ?? null) : null;
}

/** Players saved more than this long after the career's first player were signed later. */
export const FIRST_IMPORT_WINDOW_MS = 60 * 60 * 1000;

/**
 * Players the career started with: saved in the first import and present in
 * the first season. Anyone added later counts as a signing.
 */
export function originalSquadIds(
  players: readonly { id: string; created_at: string }[],
  firstSeasonPlayerIds: ReadonlySet<string>,
): Set<string> {
  const times = players.map((player) => Date.parse(player.created_at)).filter((time) => !Number.isNaN(time));
  if (times.length === 0) return new Set();
  const cutoff = Math.min(...times) + FIRST_IMPORT_WINDOW_MS;
  return new Set(
    players
      .filter((player) => firstSeasonPlayerIds.has(player.id) && Date.parse(player.created_at) <= cutoff)
      .map((player) => player.id),
  );
}

export type MatchDecision =
  | { status: "matched"; id: string }
  | { status: "review"; reason: string }
  | { status: "none" };

/** Score lead the best candidate needs over the next one. */
const CLEAR_LEAD = 10;

type NamedCandidate = { candidate: DatabaseCandidate; fit: NameFit };

/** The one database player at the career's club with this player's surname, if the name is a bare surname. */
function clubNamesake(player: SquadCandidate, named: readonly NamedCandidate[], careerClub: string | null): DatabaseCandidate | null {
  const club = clubKey(careerClub);
  if (!club || !player.originalSquad) return null;
  const atClub = named.filter((entry) => clubKey(entry.candidate.club_name) === club);
  const only = atClub[0];
  if (atClub.length !== 1 || !only) return null;
  return only.fit === "surname" || nameTokens(player.name).length === 1 ? only.candidate : null;
}

/**
 * A bare surname is only enough for a player the career started with, when
 * his club has exactly one player of that name in the database and both age
 * and position fit him. Null when the rule does not apply.
 */
function clubSurnameMatch(
  player: SquadCandidate,
  named: readonly NamedCandidate[],
  takenIds: ReadonlySet<string>,
  baseline: AgeBaseline,
  careerClub: string | null,
): MatchDecision | null {
  const only = clubNamesake(player, named, careerClub);
  if (!only) return null;
  const age = ageSupports(player.age, only.age, player.seasonsPlayed ?? 0, baseline);
  const position = positionSupports(player.position, only.positions);
  if (age !== true || position !== true) return null;
  return takenIds.has(only.id)
    ? { status: "review", reason: "Already linked to another player in this squad." }
    : { status: "matched", id: only.id };
}

/**
 * Career age minus seasons played minus database age, for the one database
 * player this squad player most plainly is; used to measure how far a save
 * runs ahead of the database. Null when nobody is plain enough.
 */
export function headStartSample(
  player: SquadCandidate,
  candidates: readonly DatabaseCandidate[],
  careerClub: string | null = null,
): number | null {
  if (player.age == null) return null;
  const named = candidates.flatMap((candidate) => {
    const fit = nameFit(player.name, candidate);
    return fit ? [{ candidate, fit }] : [];
  });
  const inPosition = (candidate: DatabaseCandidate) => positionSupports(player.position, candidate.positions) === true;
  const clear = named.filter((entry) => (entry.fit === "full" || entry.fit === "initial") && inPosition(entry.candidate));
  let pick = clear.length === 1 ? clear[0]?.candidate : undefined;
  if (!pick && clear.length === 0) {
    const namesake = clubNamesake(player, named, careerClub);
    if (namesake && inPosition(namesake)) pick = namesake;
  }
  return pick?.age == null ? null : player.age - (player.seasonsPlayed ?? 0) - pick.age;
}

/**
 * Picks the database player for one squad player, or says why it is unsure.
 * `takenIds` are database players already linked to someone else in the squad.
 */
export function decideMatch(
  player: SquadCandidate,
  candidates: readonly DatabaseCandidate[],
  takenIds: ReadonlySet<string> = new Set(),
  baseline: AgeBaseline = NO_BASELINE,
  /** The career's club as the database names it; enables the bare-surname rule. */
  careerClub: string | null = null,
): MatchDecision {
  const seasonsPlayed = player.seasonsPlayed ?? 0;
  const named = candidates.flatMap((candidate) => {
    const fit = nameFit(player.name, candidate);
    return fit ? [{ candidate, fit }] : [];
  });
  if (named.length === 0) return { status: "none" };
  const byClub = clubSurnameMatch(player, named, takenIds, baseline, careerClub);
  if (named.every((entry) => entry.fit === "surname")) {
    return byClub ?? { status: "review", reason: "Only the surname is known." };
  }

  const nation = nameTokens(player.nationality).join(" ");
  const qualified = named.flatMap(({ candidate, fit }) => {
    const age = ageSupports(player.age, candidate.age, seasonsPlayed, baseline);
    const position = positionSupports(player.position, candidate.positions);
    if (fit === "surname" || age === false || position === false) return [];
    const strong = fit === "full" || fit === "initial";
    if (strong ? !(age || position) : !(age && position)) return [];
    let score = STRENGTH[fit] * 10 + (age ? 15 : 0) + (position ? 15 : 0);
    if (position && normalizePosition(candidate.positions?.[0]) === normalizePosition(player.position)) score += 10;
    if (player.age != null && candidate.age != null) {
      score -= Math.min(10, Math.abs(player.age - candidate.age - seasonsPlayed - baseline.years) * 3);
    }
    if (player.overall != null && candidate.overall != null) {
      score += Math.max(-10, 15 - Math.abs(candidate.overall - player.overall) * 2);
    }
    if (nation && candidate.nationality_name && nameTokens(candidate.nationality_name).join(" ") === nation) score += 20;
    return [{ candidate, score }];
  });
  if (qualified.length === 0) return byClub ?? { status: "review", reason: "Age or position does not confirm the name." };

  const free = qualified.filter((entry) => !takenIds.has(entry.candidate.id)).sort((a, b) => b.score - a.score);
  const best = free[0];
  if (!best) return { status: "review", reason: "Already linked to another player in this squad." };
  const runnerUp = free[1];
  if (runnerUp && best.score - runnerUp.score < CLEAR_LEAD) {
    return byClub?.status === "matched" ? byClub : { status: "review", reason: "Several database players fit." };
  }
  return { status: "matched", id: best.candidate.id };
}

/** Two squad players never end up on the same database player: both go to review. */
export function resolveSharedMatches<K>(decisions: ReadonlyMap<K, MatchDecision>): Map<K, MatchDecision> {
  const counts = new Map<string, number>();
  for (const decision of decisions.values()) {
    if (decision.status === "matched") counts.set(decision.id, (counts.get(decision.id) ?? 0) + 1);
  }
  const resolved = new Map<K, MatchDecision>();
  for (const [key, decision] of decisions) {
    resolved.set(
      key,
      decision.status === "matched" && (counts.get(decision.id) ?? 0) > 1
        ? { status: "review", reason: "Another player in this squad fits the same database player." }
        : decision,
    );
  }
  return resolved;
}

export type LinkedPlayer = {
  id: string;
  name: string;
  age?: number | null;
  /** Seasons between the career's first season and the season the age is from. */
  seasonsPlayed?: number;
  position?: string | null;
  /** "manual", "auto", "review" or null. */
  source?: string | null;
  match: DatabaseCandidate | null;
};

/**
 * Existing links that need a second look. Nothing is changed: duplicates and
 * clear mismatches are only flagged, and a manual link is only flagged when it
 * is shared with another manual link.
 */
export function reviewFlags(players: readonly LinkedPlayer[]): Map<string, string> {
  const flags = new Map<string, string>();
  const linked = players.filter((player) => player.match);

  const trustedGaps = linked.flatMap((player) => {
    const match = player.match;
    if (!match || player.age == null || match.age == null) return [];
    const fit = player.source === "manual" ? "full" : nameFit(player.name, match);
    return fit === "full" || fit === "initial" ? [player.age - (player.seasonsPlayed ?? 0) - match.age] : [];
  });
  const baseline = careerAgeBaseline(trustedGaps);

  const byMatch = new Map<string, LinkedPlayer[]>();
  for (const player of linked) {
    const id = player.match?.id;
    if (id) byMatch.set(id, [...(byMatch.get(id) ?? []), player]);
  }
  for (const group of byMatch.values()) {
    if (group.length < 2) continue;
    const manual = group.filter((player) => player.source === "manual");
    // One manual link is the user's decision; the automatic ones give way.
    const flagged = manual.length === 1 ? group.filter((player) => player.source !== "manual") : group;
    for (const player of flagged) {
      const other = group.find((entry) => entry.id !== player.id);
      flags.set(player.id, `Shares ${player.match?.short_name ?? "a database player"} with ${other?.name ?? "another player"}.`);
    }
  }

  for (const player of linked) {
    const match = player.match;
    if (!match || player.source === "manual" || flags.has(player.id)) continue;
    if (!nameFit(player.name, match)) {
      flags.set(player.id, `Name does not fit ${match.short_name}.`);
    } else if (ageSupports(player.age, match.age, player.seasonsPlayed ?? 0, baseline) === false) {
      flags.set(player.id, `Age does not fit ${match.short_name} (${match.age}).`);
    } else if (positionSupports(player.position, match.positions) === false) {
      flags.set(player.id, `Position does not fit ${match.short_name}.`);
    }
  }

  for (const player of players) {
    if (!player.match && player.source === "review") {
      flags.set(player.id, "No confident database match. Choose the player yourself.");
    }
  }
  return flags;
}

/** Keep the written surname in a first search, before the broad accent fallback. */
export function exactSurnameFilters(name: string): string {
  const written = (name.trim().split(/\s+/).at(-1) ?? "").replace(/[^\p{L}\p{N}-]/gu, "");
  const normalized = nameTokens(name).at(-1) ?? "";
  return [written, normalized].filter((part, index, all) => part && all.findIndex((candidate) => candidate.toLowerCase() === part.toLowerCase()) === index)
    .flatMap((part) => [`short_name.ilike.%${part}%`, `long_name.ilike.%${part}%`]).join(",");
}
