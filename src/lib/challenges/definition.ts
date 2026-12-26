import { z } from "zod";
import type { Challenge } from "./catalogue";

const verify = z.object({ method: z.string(), metric: z.string().optional(), operator: z.string().optional(), value: z.union([z.number(), z.string(), z.array(z.string())]).optional(), playerName: z.string().optional() });
const schema = z.object({
  id: z.string(), title: z.string(), subtitle: z.string(), game: z.string(), club: z.string(), league: z.string(), seasons: z.number().int().positive(), difficulty: z.string(), tags: z.array(z.string()), description: z.string(),
  startingPoint: z.object({ ovr: z.number(), transferBudget: z.string().optional(), formation: z.string(), europe: z.string().optional(), starts: z.string().optional() }),
  screens: z.record(z.object({ label: z.string(), hint: z.string() })), metrics: z.record(z.object({ screen: z.string(), type: z.string(), extract: z.string() })),
  rules: z.array(z.object({ id: z.string(), title: z.string(), description: z.string(), type: z.string(), verify })),
  seasonGoals: z.array(z.object({ season: z.number(), label: z.string(), theme: z.string(), goals: z.array(z.object({ id: z.string(), text: z.string(), points: z.number(), category: z.string(), verify, phase: z.string().optional(), help: z.string().optional() })) })),
  penalties: z.array(z.object({ id: z.string(), trigger: z.string(), consequence: z.string(), points: z.number() })),
  ranks: z.array(z.object({ min: z.number(), max: z.number().nullable(), title: z.string() })), maxPoints: z.number(),
  wildcard: z.object({ id: z.string(), description: z.string() }).optional(), badges: z.array(z.object({ id: z.string(), title: z.string() })).optional(), rulesNote: z.string().optional(),
});
export function parsePrivateChallenge(value: unknown): Challenge {
  const parsed = schema.parse(value);
  // Optional fields are absent in JSON; the schema never supplies undefined values.
  return { ...JSON.parse(JSON.stringify(parsed)) as Challenge, private: true };
}