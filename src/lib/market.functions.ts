import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { nameFit } from "@/lib/fc-auto-match";
import { foldText } from "@/lib/fold-text";
import type { Json } from "@/integrations/supabase/types";
import { normalizePosition } from "@/lib/football";
import { MARKET_SORT_KEYS, RANKED_PRESETS } from "@/lib/market-sort";
import {
  BARGAIN_MIN_OVERALL,
  GEM_MAX_AGE,
  GEM_MIN_AGE,
  GEM_MIN_POTENTIAL,
  WONDERKID_MAX_AGE,
  WONDERKID_MIN_POTENTIAL,
  isRankedPreset,
  presetPage,
  type PresetRow,
} from "@/lib/market-presets";

const FC_PLAYER_COLUMNS =
  "id, external_id, short_name, long_name, positions, overall, potential, value_eur, wage_eur, release_clause_eur, age, height_cm, weight_kg, club_name, league_name, league_level, nationality_name, preferred_foot, weak_foot, skill_moves, contract_until, pace, shooting, passing, dribbling, defending, physic, face_url";

const searchInput = z.object({
  query: z.string().max(120).optional(),
  positions: z.array(z.string().max(5)).max(8).optional(),
  minOverall: z.number().int().min(0).max(99).nullable().optional(),
  maxOverall: z.number().int().min(0).max(99).nullable().optional(),
  minPotential: z.number().int().min(0).max(99).nullable().optional(),
  maxPotential: z.number().int().min(0).max(99).nullable().optional(),
  minAge: z.number().int().min(14).max(80).nullable().optional(),
  maxAge: z.number().int().min(14).max(80).nullable().optional(),
  league: z.string().max(80).nullable().optional(),
  /** Country of the chosen league: "Bundesliga" exists in Germany and Austria. */
  leagueCountry: z.string().max(80).nullable().optional(),
  minValue: z.number().min(0).nullable().optional(),
  maxValue: z.number().min(0).nullable().optional(),
  minWage: z.number().min(0).nullable().optional(),
  maxWage: z.number().min(0).nullable().optional(),
  foot: z.enum(["Left", "Right"]).nullable().optional(),
  sort: z.enum(["overall", "potential", "value_asc", "value_desc", "age"]).optional(),
  preset: z
    .enum(["wonderkids", "gems", "bargains", "expiring", "free_agents"])
    .nullable()
    .optional(),
  page: z.number().int().min(0).max(200).optional(),
  /** Database players the club already owns; left out of the results. */
  excludeIds: z.array(z.string().uuid()).max(120).optional(),
});

export type MarketSearchInput = z.infer<typeof searchInput>;
export type MarketPreset = NonNullable<NonNullable<MarketSearchInput["preset"]>>;

const PAGE_SIZE = 50;
/** Only what the quick-pick ranking needs, so every candidate can be read cheaply. */
const RANKING_COLUMNS = "id, external_id, overall, potential, value_eur, age";
const RANKING_CHUNK = 1000;

/** The filter calls shared by the full search and the slim ranking read. */
interface Filterable {
  or(filters: string): this;
  overlaps(column: string, value: string[]): this;
  gte(column: string, value: number): this;
  gt(column: string, value: number): this;
  lte(column: string, value: number): this;
  eq(column: string, value: string): this;
  is(column: string, value: null): this;
  not(column: string, operator: string, value: string): this;
}

export const searchMarketPlayers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => searchInput.parse(input))
  .handler(async ({ data, context }) => {
    const preset = data.preset ?? null;
    const ranked = preset != null && RANKED_PRESETS.has(preset);

    /** The search filters and the list's indexed rules, applied in the database. */
    const applyFilters = <Q extends Filterable>(start: Q): Q => {
      let query = start;
      const term = data.query?.trim();
      if (term) {
        // Plain letters on both sides, so "Poznan" finds "Poznań" and the reverse.
        const escaped = foldText(term).replace(/[%,()]/g, " ").trim();
        if (escaped) query = query.or(`search_text.ilike.%${escaped}%`);
      }
      if (data.positions && data.positions.length > 0) {
        query = query.overlaps("positions", data.positions);
      }
      if (data.minOverall != null) query = query.gte("overall", data.minOverall);
      if (data.maxOverall != null) query = query.lte("overall", data.maxOverall);
      if (data.minPotential != null) query = query.gte("potential", data.minPotential);
      if (data.maxPotential != null) query = query.lte("potential", data.maxPotential);
      if (data.minAge != null) query = query.gte("age", data.minAge);
      if (data.maxAge != null) query = query.lte("age", data.maxAge);
      if (data.league) query = query.eq("league_name", data.league);
      if (data.league && data.leagueCountry) query = query.eq("league_country", data.leagueCountry);
      if (data.minValue != null) query = query.gte("value_eur", data.minValue);
      if (data.maxValue != null) query = query.lte("value_eur", data.maxValue);
      if (data.minWage != null) query = query.gte("wage_eur", data.minWage);
      if (data.maxWage != null) query = query.lte("wage_eur", data.maxWage);
      if (data.foot) query = query.eq("preferred_foot", data.foot);
      if (data.excludeIds && data.excludeIds.length > 0) {
        query = query.not("id", "in", `(${data.excludeIds.join(",")})`);
      }

      // Preset constraints that map straight onto indexed columns.
      switch (preset) {
        case "wonderkids":
          query = query
            .lte("age", Math.min(WONDERKID_MAX_AGE, data.maxAge ?? WONDERKID_MAX_AGE))
            .gte("potential", WONDERKID_MIN_POTENTIAL)
            .gt("value_eur", 0);
          break;
        case "gems":
          query = query
            .gte("age", Math.max(GEM_MIN_AGE, data.minAge ?? GEM_MIN_AGE))
            .lte("age", Math.min(GEM_MAX_AGE, data.maxAge ?? GEM_MAX_AGE))
            .gte("potential", GEM_MIN_POTENTIAL)
            .gt("value_eur", 0);
          break;
        case "bargains":
          query = query
            .gte("overall", Math.max(BARGAIN_MIN_OVERALL, data.minOverall ?? BARGAIN_MIN_OVERALL))
            .gt("value_eur", 0);
          break;
        case "expiring":
          query = query.lte("contract_until", new Date().getFullYear());
          break;
        case "free_agents":
          query = query.is("club_name", null);
          break;
        default:
          break;
      }
      return query;
    };

    if (ranked && isRankedPreset(preset)) {
      // Every player that passes the filters is read (slim columns only), the
      // list's own rules and score are applied to all of them, and only then
      // is the page cut out. No rating-based cap on the candidates.
      // A query object keeps the last range it was given, so each chunk gets its own.
      const slimChunk = (from: number, size: number) =>
        applyFilters(context.supabase.from("fc_players").select(RANKING_COLUMNS, { count: "exact" }))
          .order("id", { ascending: true })
          .range(from, from + size - 1);
      const first = await slimChunk(0, RANKING_CHUNK);
      if (first.error) throw new Error(first.error.message);
      const candidates: PresetRow[] = [...(first.data ?? [])];
      const matching = first.count ?? candidates.length;
      const chunk = candidates.length;
      if (chunk > 0 && matching > chunk) {
        const starts: number[] = [];
        for (let from = chunk; from < matching; from += chunk) starts.push(from);
        const rest = await Promise.all(starts.map((from) => slimChunk(from, chunk)));
        for (const part of rest) {
          if (part.error) throw new Error(part.error.message);
          candidates.push(...(part.data ?? []));
        }
      }

      const page = data.page ?? 0;
      const { players: pageRows, total } = presetPage(preset, candidates, page, PAGE_SIZE);
      const ids = pageRows.map((row) => row.id);
      // Full details are read for the one page that is shown.
      const { data: full, error } = await context.supabase
        .from("fc_players")
        .select(FC_PLAYER_COLUMNS)
        .in("id", ids.length > 0 ? ids : ["00000000-0000-0000-0000-000000000000"]);
      if (error) throw new Error(error.message);
      const byId = new Map((full ?? []).map((row) => [row.id, row]));
      const players = ids.flatMap((id) => {
        const row = byId.get(id);
        return row ? [row] : [];
      });
      return { players, total, page, pageSize: PAGE_SIZE };
    }

    // The database orders the whole result set before the page is cut out.
    let query = applyFilters(
      context.supabase.from("fc_players").select(FC_PLAYER_COLUMNS, { count: "exact" }),
    );
    for (const key of MARKET_SORT_KEYS[data.sort ?? "overall"]) {
      query = query.order(key.column, { ascending: key.ascending, nullsFirst: false });
    }

    const page = data.page ?? 0;
    const from = page * PAGE_SIZE;
    const { data: rows, error, count } = await query.range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);

    return {
      players: rows ?? [],
      total: count ?? 0,
      page,
      pageSize: PAGE_SIZE,
    };
  });

export type MarketPlayer = Awaited<
  ReturnType<typeof searchMarketPlayers>
>["players"][number];

export const listLeagues = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // A grouped lookup in the database instead of scanning every player row.
    const { data, error } = await context.supabase.rpc("fc_leagues");
    if (error) throw new Error(error.message);
    return (data ?? [])
      .map((row) => ({ name: row.league_name, country: row.country ?? null, level: row.league_level ?? 99 }))
      .sort(
        (a, b) =>
          a.level - b.level || a.name.localeCompare(b.name) || (a.country ?? "").localeCompare(b.country ?? ""),
      )
      .map(({ name, country }) => ({ name, country }));
  });

export const listTransferTargets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ careerId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("transfer_targets")
      .select(`id, priority, expected_price, note, created_at, fc_players(${FC_PLAYER_COLUMNS})`)
      .eq("career_id", data.careerId)
      .order("priority", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export type TransferTarget = Awaited<ReturnType<typeof listTransferTargets>>[number];

export const addTransferTarget = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        careerId: z.string().uuid(),
        fcPlayerId: z.string().uuid(),
        priority: z.number().int().min(1).max(3).optional(),
        expectedPrice: z.number().nullable().optional(),
        note: z.string().max(400).nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("transfer_targets").upsert(
      {
        user_id: context.userId,
        career_id: data.careerId,
        fc_player_id: data.fcPlayerId,
        priority: data.priority ?? 2,
        expected_price: data.expectedPrice ?? null,
        note: data.note ?? null,
      },
      { onConflict: "career_id,fc_player_id" },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const updateTransferTarget = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        targetId: z.string().uuid(),
        priority: z.number().int().min(1).max(3).optional(),
        expectedPrice: z.number().nullable().optional(),
        note: z.string().max(400).nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const patch: { priority?: number; expected_price?: number | null; note?: string | null } = {};
    if (data.priority !== undefined) patch["priority"] = data.priority;
    if (data.expectedPrice !== undefined) patch["expected_price"] = data.expectedPrice;
    if (data.note !== undefined) patch["note"] = data.note;
    if (Object.keys(patch).length === 0) return { ok: true };
    const { error } = await context.supabase
      .from("transfer_targets")
      .update(patch)
      .eq("id", data.targetId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const removeTransferTarget = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        careerId: z.string().uuid(),
        fcPlayerId: z.string().uuid(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("transfer_targets")
      .delete()
      .eq("career_id", data.careerId)
      .eq("fc_player_id", data.fcPlayerId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Signs a player from the FC 26 database into the user's squad: creates (or
 * updates) the career player, writes a season snapshot and deducts the fee
 * from the transfer budget.
 */
export const signMarketPlayer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        careerId: z.string().uuid(),
        seasonId: z.string().uuid(),
        fcPlayerId: z.string().uuid(),
        fee: z.number().min(0).nullable().optional(),
        shirtNumber: z.number().int().min(1).max(99).nullable().optional(),
        /** Set from "Add player": marks the player as out on loan this season. */
        onLoan: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: fc, error: fcError } = await supabase
      .from("fc_players")
      .select(FC_PLAYER_COLUMNS)
      .eq("id", data.fcPlayerId)
      .maybeSingle();
    if (fcError) throw new Error(fcError.message);
    if (!fc) throw new Error("Player not found in the FC 26 database.");

    const name = fc.short_name.trim();
    const position = normalizePosition(fc.positions?.[0] ?? null);

    const { data: existing, error: existingError } = await supabase
      .from("players")
      .select("id, name, shirt_number, fc_player_id")
      .eq("career_id", data.careerId);
    if (existingError) throw new Error(existingError.message);

    const byFc = (existing ?? []).find((row) => row.fc_player_id === data.fcPlayerId);
    // A squad player linked to someone else is a different person, and a
    // shared surname is not enough to treat an unlinked one as this signing.
    const named = (existing ?? []).filter((row) => {
      if (row.fc_player_id) return false;
      const fit = nameFit(row.name, fc);
      return fit === "full" || fit === "initial" || fit === "known-as";
    });
    // With several fitting squad players the first one is never taken.
    const byName = named.length === 1 ? named[0] : undefined;
    const match = byFc ?? byName ?? null;
    let playerId = match?.id ?? null;
    const alreadyInSquad = playerId !== null;

    if (playerId) {
      const { error } = await supabase
        .from("players")
        .update({
          fc_player_id: data.fcPlayerId,
          fc_match_source: "manual",
          primary_position: position,
          nationality: fc.nationality_name ?? null,
          preferred_foot: fc.preferred_foot ?? null,
          ...(data.shirtNumber != null ? { shirt_number: data.shirtNumber } : {}),
        })
        .eq("id", playerId);
      if (error) throw new Error(error.message);
    } else {
      const { data: inserted, error } = await supabase
        .from("players")
        .insert({
          career_id: data.careerId,
          user_id: userId,
          name,
          primary_position: position,
          preferred_foot: fc.preferred_foot ?? null,
          nationality: fc.nationality_name ?? null,
          shirt_number: data.shirtNumber ?? null,
          fc_player_id: data.fcPlayerId,
          fc_match_source: "manual",
        })
        .select("id")
        .single();
      if (error || !inserted) throw new Error(error?.message ?? "Could not create the player.");
      playerId = inserted.id;
    }

    // The loan mark is added to what the season already holds, never replacing it.
    let stats: Record<string, Json | undefined> | null = null;
    if (data.onLoan !== undefined) {
      const { data: current } = await supabase
        .from("player_snapshots")
        .select("stats")
        .eq("player_id", playerId)
        .eq("season_id", data.seasonId)
        .maybeSingle();
      const held = current?.stats;
      stats = { ...(held && typeof held === "object" && !Array.isArray(held) ? held : {}), on_loan: data.onLoan };
    }

    const { error: snapshotError } = await supabase.from("player_snapshots").upsert(
      {
        player_id: playerId,
        season_id: data.seasonId,
        career_id: data.careerId,
        user_id: userId,
        overall: fc.overall,
        potential: fc.potential,
        age: fc.age,
        position,
        market_value: fc.value_eur,
        wage: fc.wage_eur,
        contract_until: fc.contract_until != null ? String(fc.contract_until) : null,
        ...(stats ? { stats } : {}),
      },
      { onConflict: "player_id,season_id" },
    );
    if (snapshotError) throw new Error(snapshotError.message);

    // The fee leaves the transfer budget; the budget never goes negative.
    const fee = data.fee ?? 0;
    if (fee > 0) {
      const { data: career, error: careerError } = await supabase
        .from("careers")
        .select("transfer_budget")
        .eq("id", data.careerId)
        .maybeSingle();
      if (careerError) throw new Error(careerError.message);
      if (career?.transfer_budget != null) {
        const next = Math.max(0, Number(career.transfer_budget) - fee);
        await supabase.from("careers").update({ transfer_budget: next }).eq("id", data.careerId);
      }
    }

    // A signed player is no longer a target.
    await supabase
      .from("transfer_targets")
      .delete()
      .eq("career_id", data.careerId)
      .eq("fc_player_id", data.fcPlayerId);

    return { playerId, name, alreadyInSquad, fee };
  });
