import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { challenges, type Challenge } from "./catalogue";
import { parsePrivateChallenge } from "./definition";

export async function accessibleChallenges(client: SupabaseClient<Database>): Promise<Challenge[]> {
  const { data, error } = await client.from("private_challenges").select("definition").order("created_at");
  if (error) throw new Error(error.message);
  return [...challenges, ...(data ?? []).map(row => parsePrivateChallenge(row.definition))];
}
export async function accessibleChallenge(client: SupabaseClient<Database>, id: string): Promise<Challenge> {
  const bundled = challenges.find(item => item.id === id);
  if (bundled) return bundled;
  const { data, error } = await client.from("private_challenges").select("definition").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Challenge not found.");
  return parsePrivateChallenge(data.definition);
}

export async function careerSnapshots(client: SupabaseClient<Database>, careerId: string) {
  type Row = Pick<Database["public"]["Tables"]["player_snapshots"]["Row"], "player_id" | "season_id" | "overall" | "position" | "wage" | "stats" | "age">;
  const rows: Row[] = [];
  for (;;) {
    const { data, error } = await client.from("player_snapshots").select("player_id, season_id, overall, position, wage, stats, age").eq("career_id", careerId).order("id").range(rows.length, rows.length + 499);
    if (error) throw new Error("Could not read the linked season squad.");
    if (!data?.length) break;
    rows.push(...data);
  }
  return { data: rows, error: null };
}