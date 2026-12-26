/**
 * Club identity: badge, short name and code for a career, worked out from the
 * club text the career already has. Display only: nothing here is stored on
 * the career unless the owner edits the badge, and nothing here is used to
 * match clubs, leagues or players.
 */

export const BADGE_ICONS = [
  "horns", "lion", "eagle", "magpie", "wolf", "bull", "horse", "bee", "fox", "crown",
  "star", "anchor", "ship", "tower", "tree", "flame", "lightning", "shield", "ball", "hammer",
] as const;
export type BadgeIcon = (typeof BADGE_ICONS)[number];

export const BADGE_ICON_LABELS: Record<BadgeIcon, string> = {
  horns: "Devil horns", lion: "Lion", eagle: "Eagle", magpie: "Magpie", wolf: "Wolf", bull: "Bull",
  horse: "Horse", bee: "Bee", fox: "Fox", crown: "Crown", star: "Star", anchor: "Anchor", ship: "Ship",
  tower: "Tower", tree: "Tree", flame: "Flame", lightning: "Lightning", shield: "Shield", ball: "Ball",
  hammer: "Hammer",
};

/** Full name, short name, code, first colour, second colour, icon (null = show the code). */
type ClubEntry = readonly [string, string, string, string, string, BadgeIcon | null];

// Approved by the owner on 26 Dec 2026. Display only: never used to match players, clubs or leagues.
export const CLUBS: readonly ClubEntry[] = [
  ["AFC Bournemouth", "Bournemouth", "BOU", "#D32F3B", "#171717", null],
  ["Arsenal", "Arsenal", "ARS", "#D32F3B", "#FFFFFF", null],
  ["Aston Villa", "Aston Villa", "AVL", "#7A263A", "#83BFE3", "lion"],
  ["Brentford", "Brentford", "BRE", "#D32F3B", "#FFFFFF", "bee"],
  ["Brighton & Hove Albion", "Brighton", "BHA", "#1763AD", "#FFFFFF", null],
  ["Burnley", "Burnley", "BUR", "#7A263A", "#83BFE3", null],
  ["Chelsea", "Chelsea", "CHE", "#1763AD", "#FFFFFF", "lion"],
  ["Crystal Palace", "Crystal Palace", "CRY", "#1763AD", "#D32F3B", "eagle"],
  ["Everton", "Everton", "EVE", "#1763AD", "#FFFFFF", "tower"],
  ["Fulham FC", "Fulham", "FUL", "#FFFFFF", "#171717", null],
  ["Leeds United", "Leeds", "LEE", "#FFFFFF", "#1763AD", null],
  ["Liverpool", "Liverpool", "LIV", "#D32F3B", "#FFFFFF", null],
  ["Manchester City", "Man City", "MCI", "#83BFE3", "#FFFFFF", "ship"],
  ["Manchester United", "Man United", "MUN", "#D32F3B", "#FFFFFF", "horns"],
  ["Newcastle United", "Newcastle", "NEW", "#171717", "#FFFFFF", "magpie"],
  ["Nottingham Forest", "Forest", "NFO", "#D32F3B", "#FFFFFF", "tree"],
  ["Sunderland", "Sunderland", "SUN", "#D32F3B", "#FFFFFF", null],
  ["Tottenham Hotspur", "Spurs", "TOT", "#FFFFFF", "#152A4A", null],
  ["West Ham United", "West Ham", "WHU", "#7A263A", "#83BFE3", "hammer"],
  ["Wolverhampton Wanderers", "Wolves", "WOL", "#E7B640", "#171717", "wolf"],
  ["Athletic Club", "Athletic Club", "ATH", "#D32F3B", "#FFFFFF", "lion"],
  ["Atlético Madrid", "Atlético", "ATM", "#D32F3B", "#FFFFFF", null],
  ["CA Osasuna", "Osasuna", "OSA", "#D32F3B", "#152A4A", null],
  ["Deportivo Alavés", "Alavés", "ALV", "#1763AD", "#FFFFFF", null],
  ["Elche CF", "Elche", "ELC", "#FFFFFF", "#16834A", null],
  ["FC Barcelona", "Barcelona", "BAR", "#8C2038", "#1763AD", null],
  ["Getafe CF", "Getafe", "GET", "#1763AD", "#FFFFFF", null],
  ["Girona FC", "Girona", "GIR", "#D32F3B", "#FFFFFF", null],
  ["Levante UD", "Levante", "LEV", "#8C2038", "#1763AD", null],
  ["Rayo Vallecano", "Rayo", "RAY", "#FFFFFF", "#D32F3B", "lightning"],
  ["RC Celta", "Celta", "CEL", "#83BFE3", "#FFFFFF", null],
  ["RCD Espanyol", "Espanyol", "ESP", "#1763AD", "#FFFFFF", null],
  ["RCD Mallorca", "Mallorca", "MLL", "#D32F3B", "#171717", null],
  ["Real Betis Balompié", "Betis", "BET", "#16834A", "#FFFFFF", "crown"],
  ["Real Madrid", "Real Madrid", "RMA", "#FFFFFF", "#E7B640", "crown"],
  ["Real Oviedo", "Oviedo", "OVI", "#1763AD", "#FFFFFF", null],
  ["Real Sociedad", "Real Sociedad", "RSO", "#1763AD", "#FFFFFF", null],
  ["Sevilla FC", "Sevilla", "SEV", "#FFFFFF", "#D32F3B", null],
  ["Valencia CF", "Valencia", "VAL", "#FFFFFF", "#171717", null],
  ["Villarreal CF", "Villarreal", "VIL", "#F3D447", "#1763AD", null],
  ["1. FC Heidenheim 1846", "Heidenheim", "HDH", "#D32F3B", "#1763AD", null],
  ["1. FC Köln", "Köln", "KOE", "#D32F3B", "#FFFFFF", null],
  ["1. FC Union Berlin", "Union Berlin", "UNB", "#D32F3B", "#FFFFFF", null],
  ["1. FSV Mainz 05", "Mainz", "MAI", "#D32F3B", "#FFFFFF", null],
  ["Bayer 04 Leverkusen", "Leverkusen", "LEV", "#D32F3B", "#171717", "lion"],
  ["Borussia Dortmund", "Dortmund", "BVB", "#F3D447", "#171717", "bee"],
  ["Borussia Mönchengladbach", "Gladbach", "BMG", "#171717", "#FFFFFF", "horse"],
  ["Eintracht Frankfurt", "Frankfurt", "SGE", "#D32F3B", "#171717", "eagle"],
  ["FC Augsburg", "Augsburg", "FCA", "#D32F3B", "#FFFFFF", null],
  ["FC Bayern München", "Bayern", "BAY", "#D32F3B", "#FFFFFF", null],
  ["FC St. Pauli", "St. Pauli", "STP", "#684534", "#FFFFFF", null],
  ["Hamburger SV", "Hamburg", "HSV", "#1763AD", "#FFFFFF", null],
  ["RB Leipzig", "Leipzig", "RBL", "#D32F3B", "#FFFFFF", "bull"],
  ["SC Freiburg", "Freiburg", "SCF", "#D32F3B", "#171717", null],
  ["SV Werder Bremen", "Werder", "SVW", "#16834A", "#FFFFFF", null],
  ["TSG 1899 Hoffenheim", "Hoffenheim", "TSG", "#1763AD", "#FFFFFF", null],
  ["VfB Stuttgart", "Stuttgart", "VFB", "#FFFFFF", "#D32F3B", null],
  ["VfL Wolfsburg", "Wolfsburg", "WOB", "#16834A", "#FFFFFF", "wolf"],
  ["AC Milan", "Milan", "MIL", "#D32F3B", "#171717", "horns"],
  ["Atalanta", "Atalanta", "ATA", "#1763AD", "#171717", null],
  ["Bologna", "Bologna", "BOL", "#D32F3B", "#152A4A", null],
  ["Cagliari", "Cagliari", "CAG", "#D32F3B", "#1763AD", null],
  ["Como", "Como", "COM", "#1763AD", "#FFFFFF", null],
  ["Cremonese", "Cremonese", "CRE", "#A3A3A3", "#D32F3B", null],
  ["Fiorentina", "Fiorentina", "FIO", "#7546A8", "#FFFFFF", null],
  ["Genoa", "Genoa", "GEN", "#D32F3B", "#152A4A", null],
  ["Hellas Verona FC", "Verona", "VER", "#F3D447", "#1763AD", null],
  ["Inter", "Inter", "INT", "#1763AD", "#171717", null],
  ["Juventus", "Juventus", "JUV", "#FFFFFF", "#171717", null],
  ["Lazio", "Lazio", "LAZ", "#83BFE3", "#FFFFFF", "eagle"],
  ["Lecce", "Lecce", "LEC", "#F3D447", "#D32F3B", null],
  ["Napoli", "Napoli", "NAP", "#83BFE3", "#FFFFFF", null],
  ["Parma", "Parma", "PAR", "#F3D447", "#1763AD", null],
  ["Pisa", "Pisa", "PIS", "#1763AD", "#171717", null],
  ["Roma", "Roma", "ROM", "#8C2038", "#F3D447", "wolf"],
  ["Sassuolo", "Sassuolo", "SAS", "#16834A", "#171717", null],
  ["Torino", "Torino", "TOR", "#762F3F", "#FFFFFF", "bull"],
  ["Udinese", "Udinese", "UDI", "#FFFFFF", "#171717", null],
  ["AJ Auxerre", "Auxerre", "AJA", "#1763AD", "#FFFFFF", null],
  ["Angers SCO", "Angers", "ANG", "#171717", "#FFFFFF", null],
  ["AS Monaco", "Monaco", "MON", "#D32F3B", "#FFFFFF", null],
  ["FC Lorient", "Lorient", "LOR", "#EB7A2D", "#171717", null],
  ["FC Metz", "Metz", "MET", "#762F3F", "#FFFFFF", null],
  ["FC Nantes", "Nantes", "NAN", "#F3D447", "#16834A", null],
  ["Le Havre AC", "Le Havre", "HAC", "#83BFE3", "#152A4A", null],
  ["Lille OSC", "Lille", "LIL", "#D32F3B", "#152A4A", null],
  ["OGC Nice", "Nice", "NIC", "#D32F3B", "#171717", "eagle"],
  ["Olympique de Marseille", "Marseille", "MAR", "#FFFFFF", "#83BFE3", null],
  ["Olympique Lyonnais", "Lyon", "LYO", "#FFFFFF", "#1763AD", "lion"],
  ["Paris FC", "Paris FC", "PFC", "#152A4A", "#83BFE3", null],
  ["Paris Saint-Germain", "PSG", "PSG", "#152A4A", "#D32F3B", "tower"],
  ["RC Lens", "Lens", "RCL", "#D32F3B", "#E7B640", null],
  ["RC Strasbourg Alsace", "Strasbourg", "RCS", "#1763AD", "#FFFFFF", null],
  ["Stade Brestois 29", "Brest", "BST", "#D32F3B", "#FFFFFF", null],
  ["Stade Rennais FC", "Rennes", "REN", "#D32F3B", "#171717", null],
  ["Toulouse FC", "Toulouse", "TOU", "#7546A8", "#FFFFFF", null],
  ["Lech Poznań", "Lech Poznań", "LPO", "#1763AD", "#FFFFFF", null],
  ["Real Zaragoza", "Zaragoza", "ZAR", "#FFFFFF", "#1763AD", "lion"],
  ["1. FC Saarbrücken", "Saarbrücken", "FCS", "#1763AD", "#171717", null],
];
/** Other common ways to write a club. Each one names exactly one club in the list. */
const ALIASES: Record<string, string> = {
  "man utd": "Manchester United",
  "manchester utd": "Manchester United",
  "tottenham": "Tottenham Hotspur",
  "nottm forest": "Nottingham Forest",
  "bayern munich": "FC Bayern München",
  "bayern munchen": "FC Bayern München",
  "paris sg": "Paris Saint-Germain",
  "inter milan": "Inter",
  "internazionale": "Inter",
  "atletico de madrid": "Atlético Madrid",
  "athletic bilbao": "Athletic Club",
  "real betis": "Real Betis Balompié",
  "celta vigo": "RC Celta",
  "celta de vigo": "RC Celta",
  "bayer leverkusen": "Bayer 04 Leverkusen",
  "monchengladbach": "Borussia Mönchengladbach",
  "cologne": "1. FC Köln",
  "werder bremen": "SV Werder Bremen",
  "hamburg sv": "Hamburger SV",
  "hellas verona": "Hellas Verona FC",
  "juve": "Juventus",
};

/** Words that are part of a club's formal name but rarely typed. */
const FORMAL_WORDS = new Set([
  "fc", "cf", "afc", "ac", "as", "sc", "sv", "ud", "rcd", "rc", "ca", "ogc", "aj", "tsg", "vfb", "vfl", "fsv",
  "osc", "sco", "ss", "ssc", "us", "sd", "cd", "kks", "de", "1", "04", "05", "29", "1846", "1899",
]);

/** Too vague to name one club: "Paris" could be either Paris club. */
const VAGUE = new Set(["paris", "real", "united", "city", "borussia", "olympique", "stade"]);

export const NEUTRAL_COLOURS = { primary: "#4B5563", secondary: "#F5F5F5" } as const;

function words(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[øØ]/g, "o")
    .replace(/[łŁ]/g, "l")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function plainWords(text: string): string[] {
  const all = words(text);
  const plain = all.filter((word) => !FORMAL_WORDS.has(word));
  return plain.length > 0 ? plain : all;
}

function buildIndex(): Map<string, ClubEntry | null> {
  const index = new Map<string, ClubEntry | null>();
  const add = (key: string, club: ClubEntry) => {
    if (key.length < 3 || VAGUE.has(key)) return;
    const existing = index.get(key);
    // A spelling that fits two clubs names neither of them.
    if (existing === undefined) index.set(key, club);
    else if (existing !== club) index.set(key, null);
  };
  for (const club of CLUBS) {
    add(words(club[0]).join(" "), club);
    add(plainWords(club[0]).join(" "), club);
    add(words(club[1]).join(" "), club);
  }
  for (const [alias, fullName] of Object.entries(ALIASES)) {
    const club = CLUBS.find((entry) => entry[0] === fullName);
    if (club) add(alias, club);
  }
  return index;
}

let cachedIndex: Map<string, ClubEntry | null> | undefined;

function findClub(text: string): ClubEntry | null {
  cachedIndex ??= buildIndex();
  const exact = cachedIndex.get(words(text).join(" "));
  if (exact) return exact;
  return cachedIndex.get(plainWords(text).join(" ")) ?? null;
}

/** A three-character code made from a club name that is not in the list. */
export function generateClubCode(name: string): string {
  const parts = plainWords(name);
  const [first = "", second = "", third = ""] = parts;
  let code: string;
  if (parts.length >= 3) code = first.charAt(0) + second.charAt(0) + third.charAt(0);
  else if (parts.length === 2) code = first.charAt(0) + second.slice(0, 2);
  else code = first.slice(0, 3);
  return code.toUpperCase().padEnd(3, "X").slice(0, 3);
}

const SHORT_LIMIT = 18;

function shortenName(name: string): string {
  const clean = name.trim().replace(/[^\p{L}\p{N}.)]+$/u, "") || name.trim();
  if (clean.length <= SHORT_LIMIT) return clean;
  const kept = clean.split(/\s+/).filter((word) => !FORMAL_WORDS.has(words(word).join("")));
  const joined = kept.join(" ");
  if (joined.length > 0 && joined.length <= SHORT_LIMIT) return joined;
  const firstTwo = kept.slice(0, 2).join(" ");
  if (firstTwo.length > 0 && firstTwo.length <= SHORT_LIMIT) return firstTwo;
  return (kept[0] ?? clean).slice(0, SHORT_LIMIT);
}

/** What the owner changed in Edit. Anything left out follows the club default. */
export type BadgeOverride = {
  shortName?: string;
  code?: string;
  primary?: string;
  secondary?: string;
  /** "code" shows the code instead of an icon. */
  icon?: BadgeIcon | "code";
  /** The owner's own image in private storage. */
  imagePath?: string;
};

export type ClubIdentity = {
  fullName: string;
  shortName: string;
  code: string;
  primary: string;
  secondary: string;
  /** null shows the code. */
  icon: BadgeIcon | null;
  imagePath: string | null;
  /** False when the club is not in the list and neutral defaults are used. */
  known: boolean;
};

const HEX = /^#[0-9a-fA-F]{6}$/;
const CODE = /^[A-Z0-9]{3}$/;
const IMAGE_PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.png$/;

export function isBadgeIcon(value: unknown): value is BadgeIcon {
  return typeof value === "string" && (BADGE_ICONS as readonly string[]).includes(value);
}

/** Reads a stored badge edit, keeping only values that are safe to show. */
export function parseBadgeOverride(value: unknown): BadgeOverride {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const raw = value as Record<string, unknown>;
  const result: BadgeOverride = {};
  const shortName = typeof raw["shortName"] === "string" ? raw["shortName"].trim() : "";
  if (shortName.length > 0 && shortName.length <= 24) result.shortName = shortName;
  const code = typeof raw["code"] === "string" ? raw["code"].trim().toUpperCase() : "";
  if (CODE.test(code)) result.code = code;
  if (typeof raw["primary"] === "string" && HEX.test(raw["primary"])) result.primary = raw["primary"].toUpperCase();
  if (typeof raw["secondary"] === "string" && HEX.test(raw["secondary"])) result.secondary = raw["secondary"].toUpperCase();
  if (raw["icon"] === "code" || isBadgeIcon(raw["icon"])) result.icon = raw["icon"];
  if (typeof raw["imagePath"] === "string" && IMAGE_PATH.test(raw["imagePath"])) result.imagePath = raw["imagePath"];
  return result;
}

/** The automatic identity for a club, before any edit by the owner. */
export function defaultClubIdentity(club: string): ClubIdentity {
  const entry = findClub(club);
  if (entry) {
    const [fullName, shortName, code, primary, secondary, icon] = entry;
    return { fullName, shortName, code, primary, secondary, icon, imagePath: null, known: true };
  }
  const fullName = club.trim() || "Career";
  return {
    fullName,
    shortName: shortenName(fullName),
    code: generateClubCode(fullName),
    primary: NEUTRAL_COLOURS.primary,
    secondary: NEUTRAL_COLOURS.secondary,
    icon: null,
    imagePath: null,
    known: false,
  };
}

/** The identity to show: the club default with the owner's edits on top. */
export function clubIdentity(club: string, stored?: unknown): ClubIdentity {
  const base = defaultClubIdentity(club);
  const edit = parseBadgeOverride(stored);
  return {
    ...base,
    shortName: edit.shortName ?? base.shortName,
    code: edit.code ?? base.code,
    primary: edit.primary ?? base.primary,
    secondary: edit.secondary ?? base.secondary,
    icon: edit.icon === undefined ? base.icon : edit.icon === "code" ? null : edit.icon,
    imagePath: edit.imagePath ?? null,
  };
}

/** Largest badge image the owner may choose. */
export const BADGE_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export const BADGE_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** Why a chosen image cannot be used, or null when it can. */
export function badgeImageProblem(file: { type: string; size: number }): string | null {
  if (!(BADGE_IMAGE_TYPES as readonly string[]).includes(file.type)) return "Use a JPG, PNG or WebP image.";
  if (file.size > BADGE_IMAGE_MAX_BYTES) return "This image is larger than 2 MB. Choose a smaller one.";
  if (file.size === 0) return "This image is empty. Choose another one.";
  return null;
}

/** Where a career's own badge image is stored: one private folder per career. */
export function badgeImagePath(userId: string, careerId: string, fileId: string): string {
  return `${userId}/${careerId}/${fileId}.png`;
}

/** True when the path is this user's badge image for this career. */
export function ownsBadgeImage(path: string, userId: string, careerId: string): boolean {
  return IMAGE_PATH.test(path) && path.startsWith(`${userId}/${careerId}/`);
}
