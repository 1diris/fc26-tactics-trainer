import { normalizePosition } from "./football";
import { normalizeContract, normalizeSquadRole } from "./import-photos";

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "google/gemini-3.7-flash";

export type ExtractedPlayer = {
  name: string;
  position: string | null;
  overall: number | null;
  potential: number | null;
  potential_min: number | null;
  potential_max: number | null;
  plan: string | null;
  is_youth: boolean;
  age: number | null;
  market_value: number | null;
  wage: number | null;
  contract_until: string | null;
  preferred_foot: string | null;
  nationality: string | null;
  shirt_number: number | null;
  form: number | null;
  stats: Record<string, string | number | boolean | null>;
  uncertain_fields: string[];
};

const SYSTEM_PROMPT = `You are a data extractor for a football management tool.
You receive one image of a game career: a squad list, a player card or a stats overview. It is
either a screenshot or a photo of a TV screen. The game may be in Danish, English or another
language, and the image may show the first-team squad OR the youth academy.

Read EVERY player row in the image, top to bottom, including rows that are dimmed, highlighted
or partly cut off at the edge, as long as the name can be read. Do not guess: use null for any
field that is not shown in this image. Squad lists show different columns on different tabs,
so most images only have some of the fields.

Column names in Danish: Nr. = shirt number, Pos = position, Navn = name, SML = overall,
År = age, Rolle = squad role, Værdi = value, Løn = wage, Kontrakt = contract.

Respond ONLY with JSON in this shape:
{"players":[{
 "name": string,                    // exactly as written, with accents, e.g. "B. Šeško"
 "position": string|null,           // the abbreviation exactly as written, e.g. "MV", "HB", "COM", "ANG", "ST"
 "overall": number|null,            // OVR / SML: the two-digit number inside the diamond badge
 "potential": number|null,          // POT, only if a potential column is shown (single number)
 "potential_range": string|null,    // if POT is shown as a range, e.g. "80 - 94"
 "plan": string|null,               // growth plan if visible, e.g. "Balanced"
 "age": number|null,
 "market_value": number|null,       // in whole euros: "68,0 M €" => 68000000, "900,0 K €" => 900000
 "wage": number|null,               // whole euros per week: "101,9 K €" => 101900, "9,2 K €" => 9200
 "contract_until": string|null,     // as shown: "3å 9m" => "3y 9m", "9m" => "9m", or a year such as "2029"
 "squad_role": string|null,         // the Rolle / Role column as written, e.g. "Nøglespiller"
 "on_loan": boolean,                // true only if a small red flag followed by another club's badge sits right after the name
 "preferred_foot": string|null,     // "Right" or "Left"
 "nationality": string|null,
 "shirt_number": number|null,       // null when the column shows "-"
 "form": number|null,               // 1-10 if visible
 "stats": object,                   // other visible stats, e.g. {"appearances":12,"goals":7,"assists":3}
 "uncertain_fields": string[],      // fields you are unsure about
 "is_youth": boolean                // true only on the Youth Academy screen
}]}
A comma in a number is a decimal comma. Read each row's numbers from that row only.
Other icons after a name (injury, clock) are not loans.
"is_youth" is true only for the Youth Academy / youth team screen, where potential is shown as
a range. Players in the first-team squad list are never youth, whatever their age.
No explanation, no markdown code block.`;

export async function extractPlayersFromImage(
  dataUrl: string,
): Promise<{ players: ExtractedPlayer[]; raw: unknown }> {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) throw new Error("AI is not configured for this project.");

  const response = await fetch(GATEWAY_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Lovable-API-Key": apiKey,
    },
    body: JSON.stringify({
      model: MODEL,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Read all players and their data from this screenshot.",
            },
            { type: "image_url", image_url: { url: dataUrl } },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    let message = body;
    try {
      const parsed = JSON.parse(body) as { error?: { message?: string }; message?: string };
      message = parsed.error?.message ?? parsed.message ?? body;
    } catch {
      /* keep raw body */
    }
    if (response.status === 429) {
      throw new Error("Too many requests to the AI right now. Try again in a moment.");
    }
    if (response.status === 402) {
      throw new Error(`AI credits are exhausted: ${message}`);
    }
    if (response.status === 403) {
      throw new Error(`AI is blocked for this workspace: ${message}`);
    }
    throw new Error(`AI error (${response.status}): ${message}`);
  }

  const payload = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = payload.choices?.[0]?.message?.content ?? "";
  const cleaned = content
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();

  let parsed: { players?: unknown };
  try {
    parsed = JSON.parse(cleaned) as { players?: unknown };
  } catch {
    throw new Error("AI could not read the image as player data. Try a clearer screenshot.");
  }

  return { players: playersFromRaw(parsed), raw: parsed };
}

/** Turns the reader's stored answer into players; also used to reuse an earlier reading. */
export function playersFromRaw(raw: unknown): ExtractedPlayer[] {
  const list = raw && typeof raw === "object" ? (raw as { players?: unknown }).players : null;
  const rawPlayers = Array.isArray(list) ? list : [];
  return rawPlayers
    .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === "object")
    .map((entry) => normalizeExtracted(entry))
    .filter((player): player is ExtractedPlayer => player !== null);
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[^0-9.,kmM]/g, "").replace(",", ".");
  if (!cleaned) return null;
  const multiplier = /m$/i.test(cleaned) ? 1_000_000 : /k$/i.test(cleaned) ? 1000 : 1;
  const numeric = Number.parseFloat(cleaned.replace(/[kmM]$/i, ""));
  return Number.isFinite(numeric) ? numeric * multiplier : null;
}

function toInt(value: unknown, min: number, max: number): number | null {
  const numeric = toNumber(value);
  if (numeric === null) return null;
  const rounded = Math.round(numeric);
  return rounded >= min && rounded <= max ? rounded : null;
}

function toText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeStats(value: unknown): Record<string, string | number | boolean | null> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result: Record<string, string | number | boolean | null> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (raw === null) result[key] = null;
    else if (typeof raw === "number" || typeof raw === "string" || typeof raw === "boolean") {
      result[key] = raw;
    }
  }
  return result;
}

/** POT is shown in the academy as a range, e.g. "80 - 94". */
function parsePotentialRange(entry: Record<string, unknown>): {
  potential_min: number | null;
  potential_max: number | null;
} {
  const explicitMin = toInt(entry["potential_min"], 30, 99);
  const explicitMax = toInt(entry["potential_max"], 30, 99);
  if (explicitMin !== null || explicitMax !== null) {
    return { potential_min: explicitMin ?? explicitMax, potential_max: explicitMax ?? explicitMin };
  }
  const raw = toText(entry["potential_range"]) ?? toText(entry["potential"]);
  if (raw) {
    const parts = raw.match(/\d{2}/g);
    if (parts && parts.length >= 2) {
      const min = Number(parts[0]);
      const max = Number(parts[1]);
      if (min >= 30 && max <= 99 && min <= max) return { potential_min: min, potential_max: max };
    }
  }
  const single = toInt(entry["potential"], 30, 99);
  return { potential_min: single, potential_max: single };
}

function normalizeExtracted(entry: Record<string, unknown>): ExtractedPlayer | null {
  const name = toText(entry["name"]);
  if (!name) return null;
  const uncertain = Array.isArray(entry["uncertain_fields"])
    ? (entry["uncertain_fields"] as unknown[]).filter((f): f is string => typeof f === "string")
    : [];
  return {
    name,
    position: normalizePosition(toText(entry["position"])),
    overall: toInt(entry["overall"], 30, 99),
    potential: toInt(entry["potential"], 30, 99),
    ...parsePotentialRange(entry),
    plan: toText(entry["plan"]),
    is_youth: entry["is_youth"] === true,
    age: toInt(entry["age"], 14, 50),
    market_value: toNumber(entry["market_value"]),
    wage: toNumber(entry["wage"]),
    contract_until: normalizeContract(toText(entry["contract_until"])),
    preferred_foot: toText(entry["preferred_foot"]),
    nationality: toText(entry["nationality"]),
    shirt_number: toInt(entry["shirt_number"], 1, 99),
    form: toInt(entry["form"], 1, 10),
    stats: {
      ...normalizeStats(entry["stats"]),
      ...(typeof entry["on_loan"] === "boolean" ? { on_loan: entry["on_loan"] } : {}),
      ...(normalizeSquadRole(toText(entry["squad_role"])) ? { squad_role: normalizeSquadRole(toText(entry["squad_role"])) } : {}),
    },
    uncertain_fields: uncertain,
  };
}
