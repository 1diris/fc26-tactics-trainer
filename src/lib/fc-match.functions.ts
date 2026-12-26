import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import {
  careerAgeBaseline,
  decideMatch,
  exactSurnameFilters,
  headStartSample,
  nameFit,
  nameTokens,
  originalSquadIds,
  resolveClub,
  resolveSharedMatches,
  type MatchDecision,
} from "@/lib/fc-auto-match";

const FC_COLUMNS =
  "id, external_id, short_name, long_name, positions, overall, potential, value_eur, wage_eur, age, club_name, league_name, face_url";

/** Searches the shared FC 26 database by name, for manual matching. */
export const searchFcPlayersByName = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ query: z.string().min(2), limit: z.number().min(1).max(50).optional() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const term = data.query.trim();
    const { data: rows, error } = await context.supabase
      .from("fc_players")
      .select(FC_COLUMNS)
      .or(`short_name.ilike.%${term}%,long_name.ilike.%${term}%`)
      .order("overall", { ascending: false })
      .limit(data.limit ?? 20);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

/** Links (or unlinks) a career player to a player in the FC 26 database. */
export const setPlayerFcMatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        playerId: z.string().uuid(),
        fcPlayerId: z.string().uuid().nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    if (data.fcPlayerId) {
      // Two players in one squad can never share a database player.
      const { data: player } = await context.supabase
        .from("players")
        .select("career_id")
        .eq("id", data.playerId)
        .maybeSingle();
      if (player) {
        const { data: holders } = await context.supabase
          .from("players")
          .select("name")
          .eq("career_id", player.career_id)
          .eq("fc_player_id", data.fcPlayerId)
          .neq("id", data.playerId)
          .limit(1);
        const holder = holders?.[0];
        if (holder) {
          throw new Error(`${holder.name} is already matched to this player. Change that match first.`);
        }
      }
    }
    const { error } = await context.supabase
      .from("players")
      .update({
        fc_player_id: data.fcPlayerId,
        fc_match_source: data.fcPlayerId ? "manual" : null,
      })
      .eq("id", data.playerId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Tries to link every unmatched squad player to the FC 26 database.
 * Existing links are never changed. A link is stored only when the first name
 * or initial fits, age and position support it, and no other squad player has
 * the same database player; uncertain players are left unmatched for review.
 */
export const autoMatchSquad = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ careerId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: players, error } = await supabase
      .from("players")
      .select("id, name, nationality, primary_position, fc_player_id, fc_match_source, created_at")
      .eq("career_id", data.careerId);
    if (error) throw new Error(error.message);

    const squad = players ?? [];
    const unmatched = squad.filter((player) => !player.fc_player_id);
    if (unmatched.length === 0) {
      return { checked: 0, matched: 0, review: 0, remaining: 0 };
    }

    const [{ data: career }, { data: seasons }, { data: snapshots }] = await Promise.all([
      supabase.from("careers").select("club").eq("id", data.careerId).maybeSingle(),
      supabase.from("seasons").select("id, sort_order").eq("career_id", data.careerId),
      supabase
        .from("player_snapshots")
        .select("player_id, season_id, overall, age, position, created_at")
        .eq("career_id", data.careerId)
        .order("created_at", { ascending: false }),
    ]);

    // Seasons played since the career started, per season: ages are compared
    // with database age plus this, never with the raw database age.
    const seasonIndex = new Map(
      [...(seasons ?? [])].sort((a, b) => a.sort_order - b.sort_order).map((season, index) => [season.id, index]),
    );
    const latest = new Map<
      string,
      { overall: number | null; age: number | null; position: string | null; seasonsPlayed: number }
    >();
    for (const snapshot of snapshots ?? []) {
      const seasonsPlayed = seasonIndex.get(snapshot.season_id) ?? 0;
      const known = latest.get(snapshot.player_id);
      if (!known || seasonsPlayed > known.seasonsPlayed) {
        latest.set(snapshot.player_id, {
          overall: snapshot.overall,
          age: snapshot.age,
          position: snapshot.position,
          seasonsPlayed,
        });
      }
    }

    // The bare-surname rule needs the career's club as the database names it,
    // and only covers players the career started with (never later signings).
    const loose = (text: string) =>
      [...text].map((char) => ("aeiouycnszgodl".includes(char) ? "_" : char)).join("");
    const clubWord = nameTokens(career?.club).sort((a, b) => b.length - a.length)[0];
    let careerClub: string | null = null;
    if (clubWord && clubWord.length >= 3) {
      const { data: clubRows } = await supabase
        .from("fc_players")
        .select("club_name")
        .ilike("club_name", `%${loose(clubWord)}%`)
        .limit(1000);
      careerClub = resolveClub(
        career?.club,
        (clubRows ?? []).flatMap((row) => (row.club_name ? [row.club_name] : [])),
      );
    }
    const firstSeasonIds = new Set(
      (snapshots ?? [])
        .filter((snapshot) => seasonIndex.get(snapshot.season_id) === 0)
        .map((snapshot) => snapshot.player_id),
    );
    const originals = originalSquadIds(squad, firstSeasonIds);

    // Database players already used in this squad can never be given out again.
    const linked = squad.filter((player) => player.fc_player_id);
    const takenIds = new Set(linked.flatMap((player) => (player.fc_player_id ? [player.fc_player_id] : [])));
    const gaps: number[] = [];
    if (takenIds.size > 0) {
      const { data: linkedRows } = await supabase
        .from("fc_players")
        .select("id, short_name, long_name, age")
        .in("id", [...takenIds]);
      const byId = new Map((linkedRows ?? []).map((row) => [row.id, row]));
      for (const player of linked) {
        const match = player.fc_player_id ? byId.get(player.fc_player_id) : undefined;
        const snapshot = latest.get(player.id);
        if (!match || snapshot?.age == null || match.age == null) continue;
        const fit = player.fc_match_source === "manual" ? "full" : nameFit(player.name, match);
        if (fit === "full" || fit === "initial") gaps.push(snapshot.age - snapshot.seasonsPlayed - match.age);
      }
    }

    type Candidate = {
      id: string;
      short_name: string;
      long_name: string | null;
      overall: number | null;
      age: number | null;
      positions: string[] | null;
      nationality_name: string | null;
      club_name: string | null;
    };
    const candidatesByPlayer = new Map<string, Candidate[]>();
    for (const player of unmatched) {
      const lastName = nameTokens(player.name).at(-1);
      if (!lastName || lastName.length < 2) continue;

      // Names in the database can carry accents (e.g. "Sánchez"), so letters
      // that often have one are matched loosely; the name rules decide after.
      const pattern = loose(lastName);
      const columns = "id, short_name, long_name, overall, age, positions, nationality_name, club_name";

      // Exact written surnames first: the loose accent search can match
      // thousands of rows and its cap must not hide a real namesake.
      const { data: exact } = await supabase
        .from("fc_players")
        .select(columns)
        .or(exactSurnameFilters(player.name))
        .limit(300);
      const { data: found } = await supabase
        .from("fc_players")
        .select(columns)
        .or(`short_name.ilike.%${pattern}%,long_name.ilike.%${pattern}%`)
        .limit(300);
      // Every namesake at the career's club is needed to know there is exactly one.
      const { data: atClub } = careerClub
        ? await supabase
            .from("fc_players")
            .select(columns)
            .eq("club_name", careerClub)
            .or(`short_name.ilike.%${pattern}%,long_name.ilike.%${pattern}%`)
            .limit(100)
        : { data: [] };
      const candidates = [...new Map([...(exact ?? []), ...(found ?? []), ...(atClub ?? [])].map((row) => [row.id, row])).values()];
      candidatesByPlayer.set(player.id, candidates);

      // A first import has no links to measure the save's head start on, so
      // players with one plain namesake in their own position are used too.
      const snapshot = latest.get(player.id);
      const gap = headStartSample(
        {
          name: player.name,
          age: snapshot?.age ?? null,
          position: snapshot?.position ?? player.primary_position,
          seasonsPlayed: snapshot?.seasonsPlayed ?? 0,
          originalSquad: originals.has(player.id),
        },
        candidates,
        careerClub,
      );
      if (gap != null) gaps.push(gap);
    }
    const baseline = careerAgeBaseline(gaps);

    const decisions = new Map<string, MatchDecision>();
    for (const player of unmatched) {
      const candidates = candidatesByPlayer.get(player.id);
      if (!candidates) continue;
      const snapshot = latest.get(player.id);
      decisions.set(
        player.id,
        decideMatch(
          {
            name: player.name,
            age: snapshot?.age ?? null,
            position: snapshot?.position ?? player.primary_position,
            overall: snapshot?.overall ?? null,
            nationality: player.nationality,
            seasonsPlayed: snapshot?.seasonsPlayed ?? 0,
            originalSquad: originals.has(player.id),
          },
          candidates,
          takenIds,
          baseline,
          careerClub,
        ),
      );
    }

    let matched = 0;
    let review = 0;
    for (const [playerId, decision] of resolveSharedMatches(decisions)) {
      if (decision.status === "none") continue;
      const update =
        decision.status === "matched"
          ? { fc_player_id: decision.id, fc_match_source: "auto" }
          : { fc_match_source: "review" };
      // Only touch players that are still unmatched.
      const { error: updateError } = await supabase
        .from("players")
        .update(update)
        .eq("id", playerId)
        .is("fc_player_id", null);
      if (updateError) continue;
      if (decision.status === "matched") matched += 1;
      else review += 1;
    }

    return {
      checked: unmatched.length,
      matched,
      review,
      remaining: unmatched.length - matched,
    };
  });
