import { createServerFn } from "@tanstack/react-start";
import { summariseSeasons, type SnapshotStamp } from "./season-summary";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { mergeImportRows, resolveDrafts, squadForImport } from "@/lib/player-matching";
import type { FcOriginal } from "@/lib/valuation";
import { seasonStartYear } from "@/lib/squad";
import {
  matchStartingClub,
  squadMayBeIncomplete,
  startingSquadRows,
  type StartingClub,
  type StartingSquadRow,
} from "@/lib/starting-squad";
import { BADGE_ICONS, ownsBadgeImage, type BadgeOverride } from "@/lib/club-identity";

const playerInput = z.object({
  name: z.string().min(1),
  position: z.string().nullable().optional(),
  overall: z.number().nullable().optional(),
  potential: z.number().nullable().optional(),
  age: z.number().nullable().optional(),
  market_value: z.number().nullable().optional(),
  wage: z.number().nullable().optional(),
  contract_until: z.string().nullable().optional(),
  preferred_foot: z.string().nullable().optional(),
  nationality: z.string().nullable().optional(),
  shirt_number: z.number().nullable().optional(),
  form: z.number().nullable().optional(),
  stats: z.record(z.unknown()).optional(),
  /** Squad player the user picked for this row in the approval list. */
  match_player_id: z.string().uuid().nullable().optional(),
  /** The user marked this row as a new player. */
  as_new: z.boolean().optional(),
  /** Screenshots the row was read from; rows from one screenshot are never merged. */
  shots: z.array(z.string().max(300)).max(20).optional(),
});

export type PlayerInput = z.infer<typeof playerInput>;

export type SnapshotRow = {
  id: string;
  player_id: string;
  season_id: string;
  overall: number | null;
  potential: number | null;
  age: number | null;
  position: string | null;
  market_value: number | null;
  wage: number | null;
  contract_until: string | null;
  form: number | null;
  stats: Json;
};

export const listCareers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("careers")
      .select("id, name, club, league, transfer_budget, current_season_id, created_at, badge")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);

    const careerIds = (data ?? []).map((career) => career.id);
    let counts: Record<string, number> = {};
    if (careerIds.length > 0) {
      const { data: players } = await context.supabase
        .from("players")
        .select("id, career_id")
        .in("career_id", careerIds);
      counts = (players ?? []).reduce<Record<string, number>>((acc, player) => {
        acc[player.career_id] = (acc[player.career_id] ?? 0) + 1;
        return acc;
      }, {});
    }

    return (data ?? []).map((career) => ({
      ...career,
      player_count: counts[career.id] ?? 0,
    }));
  });

export const listClubs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<StartingClub[]> => {
    return clubList(context.supabase);
  });

type Db = SupabaseClient<Database>;

/** Every club in the shared player database, with its league's country. */
async function clubList(supabase: Db): Promise<StartingClub[]> {
  const { data, error } = await supabase.rpc("fc_club_list");
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    club: row.club_name,
    league: row.league_name ?? null,
    country: row.country ?? null,
    players: row.players,
    goalkeepers: row.goalkeepers,
  }));
}

/** A club's squad as rows a career saves as its own copies. */
async function clubSquad(
  supabase: Db,
  club: { club: string; league?: string | null | undefined; country?: string | null | undefined },
  startYear: number | null,
): Promise<StartingSquadRow[]> {
  let query = supabase
    .from("fc_players")
    .select(
      "id, short_name, positions, overall, potential, age, value_eur, wage_eur, contract_until, preferred_foot, nationality_name",
    )
    .eq("club_name", club.club)
    .order("overall", { ascending: false, nullsFirst: false })
    .order("id")
    .limit(80);
  if (club.league) query = query.eq("league_name", club.league);
  if (club.country) query = query.eq("league_country", club.country);
  const { data: players, error } = await query;
  if (error) throw new Error(error.message);
  return startingSquadRows(players ?? [], startYear);
}

/** The starting squad a career without players can load, or null when its club has none. */
async function startingClubFor(supabase: Db, careerId: string) {
  const { data: career, error } = await supabase
    .from("careers")
    .select("id, club, league, current_season_id")
    .eq("id", careerId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!career) throw new Error("Career not found.");
  return { career, club: matchStartingClub(await clubList(supabase), career.club, career.league) };
}

export const getStartingSquadOffer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ careerId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { club } = await startingClubFor(context.supabase, data.careerId);
    if (!club) return null;
    return { club: club.club, players: club.players, incomplete: squadMayBeIncomplete(club) };
  });

/** "Use the starting squad for now": only for a career that has no players yet. */
export const loadStartingSquad = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ careerId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { career, club } = await startingClubFor(supabase, data.careerId);
    if (!club) throw new Error("No starting squad was found for this club.");
    let seasonId = career.current_season_id;
    let label: string | null = null;
    const { data: seasons, error: seasonError } = await supabase
      .from("seasons")
      .select("id, label, sort_order")
      .eq("career_id", career.id)
      .order("sort_order", { ascending: true });
    if (seasonError) throw new Error(seasonError.message);
    const season = (seasons ?? []).find((entry) => entry.id === seasonId) ?? (seasons ?? [])[0];
    if (!season) throw new Error("This career has no season yet.");
    seasonId = season.id;
    label = season.label;
    const squad = await clubSquad(supabase, club, seasonStartYear(label));
    if (squad.length === 0) throw new Error("No starting squad was found for this club.");
    // The database refuses when the career already has players, so nothing is ever added twice.
    const { data: added, error } = await supabase.rpc("add_starting_squad", {
      p_career_id: career.id,
      p_season_id: seasonId,
      p_players: squad as unknown as Json,
    });
    if (error) throw new Error(error.message);
    return { playerCount: added ?? squad.length };
  });

export const createCareer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        name: z.string().trim().min(1).max(80),
        club: z.string().trim().min(1).max(120),
        league: z.string().trim().max(120).optional(),
        country: z.string().trim().max(80).optional(),
        seasonLabel: z.string().trim().min(1).max(40),
        /** "Just starting": the club's full squad is copied into the new career. */
        startingSquad: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    let squad: StartingSquadRow[] = [];
    if (data.startingSquad) {
      squad = await clubSquad(supabase, data, seasonStartYear(data.seasonLabel));
      if (squad.length === 0) throw new Error("No starting squad was found for this club.");
    }

    // One database step creates the career, its season and its own copy of the
    // squad, always as a new career next to any existing one.
    const { data: created, error } = await supabase.rpc("create_career_with_squad", {
      p_name: data.name,
      p_club: data.club,
      p_league: data.league ?? "",
      p_season_label: data.seasonLabel,
      p_players: squad as unknown as Json,
    });
    const row = created?.[0];
    if (error || !row) throw new Error(error?.message ?? "Could not create career.");
    return { careerId: row.career_id, seasonId: row.season_id, playerCount: squad.length };
  });

const careerIdInput = (input: unknown) => z.object({ careerId: z.string().uuid() }).parse(input);

/** What the delete confirmation shows: players, stored photos and linked challenges. */
export const getCareerDeleteSummary = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(careerIdInput)
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc("career_delete_summary", { p_career_id: data.careerId });
    if (error) throw new Error(error.message);
    const row = rows?.[0];
    if (!row) throw new Error("Career not found.");
    let challenges: string[] = [];
    if (row.challenge_ids.length > 0) {
      const { accessibleChallenges } = await import("./challenges/private.server");
      const titles = new Map((await accessibleChallenges(context.supabase)).map((challenge) => [challenge.id, challenge.title]));
      challenges = row.challenge_ids.map((id) => titles.get(id) ?? "Challenge");
    }
    return { players: row.players, photos: row.photos, challenges };
  });

/** Moves a career to "Recently deleted"; nothing is removed until 7 days pass or "Delete now". */
export const deleteCareer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(careerIdInput)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("soft_delete_career", { p_career_id: data.careerId });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listDeletedCareers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("deleted_careers");
    if (error) throw new Error(error.message);
    return (data ?? []).map((career) => ({
      id: career.id,
      name: career.name,
      club: career.club,
      league: career.league,
      badge: career.badge,
      deletedAt: career.deleted_at,
      playerCount: career.player_count,
    }));
  });

export const restoreCareer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(careerIdInput)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("restore_career", { p_career_id: data.careerId });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Permanently deletes a career from "Recently deleted", its stored photos first. */
export const deleteCareerNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(careerIdInput)
  .handler(async ({ data, context }) => {
    const { data: deleted, error: listError } = await context.supabase.rpc("deleted_careers");
    if (listError) throw new Error(listError.message);
    if (!(deleted ?? []).some((career) => career.id === data.careerId)) throw new Error("Career not found.");
    // The career's uploaded photos go first, so none are left behind.
    const { removeOwnPhotos } = await import("./photo-storage.server");
    await removeOwnPhotos(context.supabase, data.careerId);
    const { error } = await context.supabase.rpc("purge_career", { p_career_id: data.careerId });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const badgeInput = z
  .object({
    shortName: z.string().trim().min(1).max(24).optional(),
    code: z.string().regex(/^[A-Z0-9]{3}$/).optional(),
    primary: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    secondary: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    icon: z.enum(["code", ...BADGE_ICONS]).optional(),
    imagePath: z.string().max(200).optional(),
  })
  .strict();

/**
 * Saves the owner's badge edits for one career, or clears them with null
 * ("Reset to club default"). Display only: club, league and everything else on
 * the career stay as they are. Badge images no longer in use are deleted.
 */
export const saveCareerBadge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ careerId: z.string().uuid(), badge: badgeInput.nullable() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: career, error: findError } = await supabase
      .from("careers")
      .select("id")
      .eq("id", data.careerId)
      .maybeSingle();
    if (findError) throw new Error(findError.message);
    if (!career) throw new Error("Career not found.");

    const { badgeImageExists, removeUnusedBadgeImages } = await import("./photo-storage.server");
    let badge: BadgeOverride | null = null;
    if (data.badge) {
      const { shortName, code, primary, secondary, icon, imagePath } = data.badge;
      const next: BadgeOverride = {};
      if (shortName !== undefined) next.shortName = shortName;
      if (code !== undefined) next.code = code;
      if (primary !== undefined) next.primary = primary.toUpperCase();
      if (secondary !== undefined) next.secondary = secondary.toUpperCase();
      if (icon !== undefined) next.icon = icon;
      if (imagePath !== undefined) {
        if (!ownsBadgeImage(imagePath, userId, career.id) || !(await badgeImageExists(supabase, imagePath))) {
          throw new Error("The image could not be saved. Try again.");
        }
        next.imagePath = imagePath;
      }
      if (Object.keys(next).length > 0) badge = next;
    }

    const { error } = await supabase.from("careers").update({ badge }).eq("id", career.id);
    if (error) throw new Error(error.message);
    // Removed and replaced images go straight away; only the one in use stays.
    await removeUnusedBadgeImages(supabase, userId, career.id, badge?.imagePath ?? null);
    return { ok: true };
  });

export const getCareerData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ careerId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: career, error } = await supabase
      .from("careers")
      .select("id, name, club, league, transfer_budget, current_season_id, badge, starting_squad_at")
      .eq("id", data.careerId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!career) throw new Error("Career not found.");

    const [seasonsRes, playersRes] = await Promise.all([
      supabase
        .from("seasons")
        .select("id, label, sort_order, notes")
        .eq("career_id", career.id)
        .order("sort_order", { ascending: true }),
      supabase
        .from("players")
        .select(
          "id, name, primary_position, preferred_foot, nationality, shirt_number, fc_player_id, fc_match_source",
        )
        .eq("career_id", career.id)
        .order("name", { ascending: true }),
    ]);

    if (seasonsRes.error) throw new Error(seasonsRes.error.message);
    if (playersRes.error) throw new Error(playersRes.error.message);

    // Only the active season (and the one before it, for growth deltas) is
    // needed to render the app; the full history is fetched per player.
    const seasons = seasonsRes.data ?? [];
    const activeIndex = Math.max(
      0,
      seasons.findIndex((season) => season.id === career.current_season_id),
    );
    const relevantSeasonIds = [seasons[activeIndex]?.id, seasons[activeIndex - 1]?.id].filter(
      (value): value is string => !!value,
    );

    let snapshotsRes: {
      data: SnapshotRow[] | null;
      error: { message: string } | null;
    } = { data: [], error: null };
    if (relevantSeasonIds.length > 0) {
      snapshotsRes = await supabase
        .from("player_snapshots")
        .select(
          "id, player_id, season_id, overall, potential, age, position, market_value, wage, contract_until, form, stats",
        )
        .eq("career_id", career.id)
        .in("season_id", relevantSeasonIds);
    }

    if (snapshotsRes.error) throw new Error(snapshotsRes.error.message);

    const fcIds = [
      ...new Set(
        (playersRes.data ?? [])
          .map((player) => player.fc_player_id)
          .filter((value): value is string => !!value),
      ),
    ];
    let fcPlayers: FcOriginal[] = [];
    if (fcIds.length > 0) {
      const { data: fcRows } = await supabase
        .from("fc_players")
        .select(
          "id, external_id, short_name, long_name, positions, overall, potential, value_eur, wage_eur, age, club_name, league_name, face_url, position_ratings",
        )
        .in("id", fcIds);
      fcPlayers = (fcRows ?? []) as FcOriginal[];
    }

    return {
      career,
      seasons: seasonsRes.data ?? [],
      players: playersRes.data ?? [],
      snapshots: snapshotsRes.data ?? [],
      fcPlayers,
    };
  });

/** Full season-by-season history for a single player (used on the profile page). */
export const getPlayerHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ careerId: z.string().uuid(), playerId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("player_snapshots")
      .select(
        "id, player_id, season_id, overall, potential, age, position, market_value, wage, contract_until, form, stats",
      )
      .eq("career_id", data.careerId)
      .eq("player_id", data.playerId);
    if (error) throw new Error(error.message);
    return (rows ?? []) as SnapshotRow[];
  });

export const createSeason = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        careerId: z.string().uuid(),
        label: z.string().min(1),
        copyFromSeasonId: z.string().uuid().nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: existing } = await supabase
      .from("seasons")
      .select("sort_order")
      .eq("career_id", data.careerId)
      .order("sort_order", { ascending: false })
      .limit(1);
    const nextOrder = (existing?.[0]?.sort_order ?? -1) + 1;

    const { data: season, error } = await supabase
      .from("seasons")
      .insert({
        career_id: data.careerId,
        user_id: userId,
        label: data.label,
        sort_order: nextOrder,
      })
      .select("id")
      .single();
    if (error || !season) throw new Error(error?.message ?? "Could not create season.");

    if (data.copyFromSeasonId) {
      const { data: previous } = await supabase
        .from("player_snapshots")
        .select(
          "player_id, overall, potential, age, position, market_value, wage, contract_until, form, stats",
        )
        .eq("season_id", data.copyFromSeasonId);
      if (previous && previous.length > 0) {
        await supabase.from("player_snapshots").insert(
          previous.map((snapshot) => ({
            ...snapshot,
            age: snapshot.age === null ? null : snapshot.age + 1,
            career_id: data.careerId,
            season_id: season.id,
            user_id: userId,
          })),
        );
      }
    }

    await supabase
      .from("careers")
      .update({ current_season_id: season.id })
      .eq("id", data.careerId);

    return { seasonId: season.id };
  });

export const setCurrentSeason = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ careerId: z.string().uuid(), seasonId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("careers")
      .update({ current_season_id: data.seasonId })
      .eq("id", data.careerId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const updateCareerSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        careerId: z.string().uuid(),
        name: z.string().min(1).optional(),
        club: z.string().min(1).optional(),
        league: z.string().nullable().optional(),
        transferBudget: z.number().nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const patch: {
      name?: string;
      club?: string;
      league?: string | null;
      transfer_budget?: number | null;
    } = {};
    if (data.name !== undefined) patch["name"] = data.name;
    if (data.club !== undefined) patch["club"] = data.club;
    if (data.league !== undefined) patch["league"] = data.league;
    if (data.transferBudget !== undefined) patch["transfer_budget"] = data.transferBudget;
    if (Object.keys(patch).length === 0) return { ok: true };
    const { error } = await context.supabase
      .from("careers")
      .update(patch)
      .eq("id", data.careerId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Saves approved players for a season. Existing players are matched on name
 * (case-insensitive) so a new upload updates instead of duplicating.
 */
export const savePlayers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        careerId: z.string().uuid(),
        seasonId: z.string().uuid(),
        importId: z.string().uuid().nullable().optional(),
        players: z.array(playerInput).min(1),
        removePlayerIds: z.array(z.string().uuid()).max(100).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: existing, error: existingError } = await supabase
      .from("players")
      .select("id, name, shirt_number, primary_position")
      .eq("career_id", data.careerId);
    if (existingError) throw new Error(existingError.message);

    // Nuværende øjebliksbilleder for sæsonen, så felter AI ikke kunne læse
    // beholder deres gamle værdi i stedet for at blive nulstillet.
    const { data: currentSnapshots } = await supabase
      .from("player_snapshots")
      .select(
        "player_id, overall, potential, age, position, market_value, wage, contract_until, form, stats",
      )
      .eq("career_id", data.careerId)
      .eq("season_id", data.seasonId);
    const snapshotByPlayer = new Map(
      (currentSnapshots ?? []).map((snapshot) => [snapshot.player_id, snapshot]),
    );


    // Collapse duplicates within the submitted batch so the same player is
    // never inserted twice; later rows patch earlier ones.
    const deduped = mergeImportRows([], data.players);

    // Every row is settled before anything is written. A row that could be
    // several squad players is never guessed: the user chooses in the list.
    const [{ data: seasonRows }, { data: ageRows }] = await Promise.all([
      supabase.from("seasons").select("id, sort_order").eq("career_id", data.careerId),
      supabase
        .from("player_snapshots")
        .select("player_id, season_id, age, position")
        .eq("career_id", data.careerId),
    ]);
    const resolutions = resolveDrafts(
      squadForImport(existing ?? [], ageRows ?? [], seasonRows ?? [], data.seasonId),
      deduped,
    );
    const undecided = deduped.filter((_, index) => resolutions[index]?.status === "choose");
    if (undecided.length > 0) {
      throw new Error(
        `Choose which player ${undecided.map((input) => `"${input.name.trim()}"`).join(", ")} is before saving.`,
      );
    }

    let created = 0;
    let updated = 0;

    for (const [inputIndex, input] of deduped.entries()) {
      const resolution = resolutions[inputIndex];
      let playerId = resolution?.status === "match" ? resolution.playerId : undefined;

      if (!playerId) {
        const { data: inserted, error } = await supabase
          .from("players")
          .insert({
            career_id: data.careerId,
            user_id: userId,
            name: input.name.trim(),
            primary_position: input.position ?? null,
            preferred_foot: input.preferred_foot ?? null,
            nationality: input.nationality ?? null,
            shirt_number: input.shirt_number ?? null,
          })
          .select("id")
          .single();
        if (error || !inserted) throw new Error(error?.message ?? "Could not save player.");
        playerId = inserted.id;
        created += 1;
      } else {
        const patch: {
          primary_position?: string;
          preferred_foot?: string;
          nationality?: string;
          shirt_number?: number;
        } = {};
        if (input.position) patch["primary_position"] = input.position;
        if (input.preferred_foot) patch["preferred_foot"] = input.preferred_foot;
        if (input.nationality) patch["nationality"] = input.nationality;
        if (input.shirt_number !== null && input.shirt_number !== undefined) {
          patch["shirt_number"] = input.shirt_number;
        }
        if (Object.keys(patch).length > 0) {
          await supabase.from("players").update(patch).eq("id", playerId);
        }
        updated += 1;
      }

      const previous = snapshotByPlayer.get(playerId);
      const previousStats =
        previous?.stats && typeof previous.stats === "object" && !Array.isArray(previous.stats)
          ? (previous.stats as Record<string, unknown>)
          : {};
      const keep = <T,>(next: T | null | undefined, old: T | null | undefined): T | null =>
        next === null || next === undefined ? (old ?? null) : next;

      const { error: snapshotError } = await supabase.from("player_snapshots").upsert(
        {
          player_id: playerId,
          season_id: data.seasonId,
          career_id: data.careerId,
          user_id: userId,
          overall: keep(input.overall, previous?.overall),
          potential: keep(input.potential, previous?.potential),
          age: keep(input.age, previous?.age),
          position: keep(input.position, previous?.position),
          market_value: keep(input.market_value, previous?.market_value),
          wage: keep(input.wage, previous?.wage),
          contract_until: keep(input.contract_until, previous?.contract_until),
          form: keep(input.form, previous?.form),
          stats: { ...previousStats, ...(input.stats ?? {}) } as NonNullable<Json>,
        },
        { onConflict: "player_id,season_id" },
      );
      if (snapshotError) throw new Error(snapshotError.message);

    }

    let removed = 0;
    const removeIds = (data.removePlayerIds ?? []).filter((pid) =>
      (existing ?? []).some((player) => player.id === pid),
    );
    if (removeIds.length > 0) {
      const { data: tactics } = await supabase
        .from("tactics")
        .select("id, lineup")
        .eq("career_id", data.careerId);
      for (const tactic of tactics ?? []) {
        const lineup = tactic.lineup;
        if (!lineup || typeof lineup !== "object" || Array.isArray(lineup)) continue;
        const entries = Object.entries(lineup as Record<string, unknown>);
        const cleaned = entries.filter(([, value]) => !removeIds.includes(value as string));
        if (cleaned.length === entries.length) continue;
        await supabase
          .from("tactics")
          .update({ lineup: Object.fromEntries(cleaned) as NonNullable<Json> })
          .eq("id", tactic.id);
      }
      const { error: removeError } = await supabase
        .from("players")
        .delete()
        .eq("career_id", data.careerId)
        .in("id", removeIds);
      if (removeError) throw new Error(removeError.message);
      removed = removeIds.length;
    }

    if (data.importId) {
      await supabase
        .from("screenshot_imports")
        .update({ status: "approved", player_count: data.players.length })
        .eq("id", data.importId);
    }

    return { created, updated, removed };
  });

export const updatePlayer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        careerId: z.string().uuid(),
        playerId: z.string().uuid(),
        seasonId: z.string().uuid(),
        values: playerInput,
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const values = data.values;

    const { error: playerError } = await supabase
      .from("players")
      .update({
        name: values.name.trim(),
        primary_position: values.position ?? null,
        preferred_foot: values.preferred_foot ?? null,
        nationality: values.nationality ?? null,
        shirt_number: values.shirt_number ?? null,
      })
      .eq("id", data.playerId);
    if (playerError) throw new Error(playerError.message);

    const { error: snapshotError } = await supabase.from("player_snapshots").upsert(
      {
        player_id: data.playerId,
        season_id: data.seasonId,
        career_id: data.careerId,
        user_id: userId,
        overall: values.overall ?? null,
        potential: values.potential ?? null,
        age: values.age ?? null,
        position: values.position ?? null,
        market_value: values.market_value ?? null,
        wage: values.wage ?? null,
        contract_until: values.contract_until ?? null,
        form: values.form ?? null,
        // Left out when not sent, so the stored loan mark and squad role survive an edit.
        ...(values.stats ? { stats: values.stats as NonNullable<Json> } : {}),
      },
      { onConflict: "player_id,season_id" },
    );
    if (snapshotError) throw new Error(snapshotError.message);

    return { ok: true };
  });

export const deletePlayer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ playerId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("players").delete().eq("id", data.playerId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Sells a player: removes him from the squad and adds the fee to the transfer budget. */
export const sellPlayer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        careerId: z.string().uuid(),
        playerId: z.string().uuid(),
        fee: z.number().min(0),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;

    const { data: player, error: playerError } = await supabase
      .from("players")
      .select("id, name, career_id")
      .eq("id", data.playerId)
      .maybeSingle();
    if (playerError) throw new Error(playerError.message);
    if (!player || player.career_id !== data.careerId)
      throw new Error("Player not found in this career.");

    // Remove him from any saved lineups so tactics don't point at a sold player.
    const { data: tactics } = await supabase
      .from("tactics")
      .select("id, lineup")
      .eq("career_id", data.careerId);
    for (const tactic of tactics ?? []) {
      const lineup = tactic.lineup;
      if (!lineup || typeof lineup !== "object" || Array.isArray(lineup)) continue;
      const entries = Object.entries(lineup as Record<string, unknown>);
      const cleaned = entries.filter(([, value]) => value !== data.playerId);
      if (cleaned.length === entries.length) continue;
      await supabase
        .from("tactics")
        .update({ lineup: Object.fromEntries(cleaned) as NonNullable<Json> })
        .eq("id", tactic.id);
    }

    const { error: deleteError } = await supabase
      .from("players")
      .delete()
      .eq("id", data.playerId);
    if (deleteError) throw new Error(deleteError.message);

    const { data: career } = await supabase
      .from("careers")
      .select("transfer_budget")
      .eq("id", data.careerId)
      .maybeSingle();

    let budget: number | null = null;
    if (career?.transfer_budget != null) {
      budget = Number(career.transfer_budget) + data.fee;
      await supabase.from("careers").update({ transfer_budget: budget }).eq("id", data.careerId);
    }

    return { ok: true, name: player.name, fee: data.fee, budget };
  });

/** Per-season snapshot counts and first import date, for the Import page's snapshot list. */
export const listSeasonSummaries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ careerId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("player_snapshots")
      .select("season_id, player_id, created_at, updated_at")
      .eq("career_id", data.careerId);
    if (error) throw new Error(error.message);
    return summariseSeasons((rows ?? []) as SnapshotStamp[]);
  });

