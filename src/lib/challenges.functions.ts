import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { evaluate, matchesChallengeSeason } from "./challenges/catalogue";
import { liveCareerGoal, type LiveGoal } from "./challenges/live-goals";
import { parseExtras, publicChallenge, secretBadges } from "./challenges/extras";
import { isValidScreenshot } from "./screenshot-rules";
import { challengePhotoRead } from "./photo-retention";
import type { Json } from "@/integrations/supabase/types";

const idSchema = z.object({ challengeId: z.string() });
export const listChallenges = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { accessibleChallenges } = await import("./challenges/private.server");
  return (await accessibleChallenges(context.supabase)).map((challenge) => publicChallenge(challenge));
});
export const getChallengeProgress = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).inputValidator((input: unknown) => idSchema.parse(input)).handler(async ({ data, context }) => {
  const { accessibleChallenge } = await import("./challenges/private.server");
  const challenge = await accessibleChallenge(context.supabase, data.challengeId);
  const [progress, history] = await Promise.all([
    context.supabase.from("challenge_progress").select("*").eq("user_id", context.userId).eq("challenge_id", data.challengeId).maybeSingle(),
    context.supabase.from("challenge_verifications").select("*").eq("user_id", context.userId).eq("challenge_id", data.challengeId).order("created_at", { ascending: false }),
  ]);
  if (progress.error || history.error) throw new Error(progress.error?.message ?? history.error?.message);
  const rows = await Promise.all((history.data ?? []).map(async (row) => {
    // Screenshots are deleted once read; the reading and result stay in the history.
    if (row.photos_deleted_at || row.storage_paths.length === 0) return { ...row, imageUrls: [] as string[] };
    const urls = await context.supabase.storage.from("challenge-screenshots").createSignedUrls(row.storage_paths, 3600);
    return { ...row, imageUrls: (urls.data ?? []).map((file) => file.signedUrl).filter((url): url is string => Boolean(url)) };
  }));
  let career: { id: string; name: string; club: string; seasonLabel: string | null } | null = null;
  if (progress.data?.career_id) {
    const c = await context.supabase.from("careers").select("id, name, club, current_season_id").eq("id", progress.data.career_id).maybeSingle();
    if (c.error) throw new Error(c.error.message);
    if (c.data) {
      const season = c.data.current_season_id ? await context.supabase.from("seasons").select("label").eq("id", c.data.current_season_id).maybeSingle() : null;
      if (season?.error) throw new Error(season.error.message);
      career = { id: c.data.id, name: c.data.name, club: c.data.club, seasonLabel: season?.data?.label ?? null };
    }
  }
  const liveGoals: Record<string, LiveGoal> = {};
  if (career && challenge.seasonGoals.some(s => s.goals.some(g => g.verify.method === "career"))) {
    const [seasons, players, snapshots] = await Promise.all([
      context.supabase.from("seasons").select("id, label").eq("career_id", career.id),
      context.supabase.from("players").select("id, name").eq("career_id", career.id),
      (await import("./challenges/private.server")).careerSnapshots(context.supabase, career.id),
    ]);
    if (seasons.error || players.error || snapshots.error) throw new Error("Could not read the linked season squad.");
    const names = new Map((players.data ?? []).map(p => [p.id, p.name]));
    for (const season of challenge.seasonGoals) {
      const seasonIds = new Set((seasons.data ?? []).filter(s => matchesChallengeSeason(challenge, s.label, season.season)).map(s => s.id));
      const squad = (snapshots.data ?? []).filter(s => seasonIds.has(s.season_id)).map(s => ({ name: names.get(s.player_id) ?? "", position: s.position, overall: s.overall, wage: s.wage, stats: s.stats, age: s.age }));
      for (const goal of season.goals) if (goal.verify.method === "career") liveGoals[goal.id] = liveCareerGoal(goal.verify, squad);
    }
  }
  // Secret badges stay on the server until earned, and only drawn cards are sent.
  const extras = parseExtras(progress.data?.extras);
  const found = secretBadges(challenge, extras).map(({ id, title, text }) => ({ id, title, text }));
  return { challenge: publicChallenge(challenge, extras), progress: progress.data, history: rows, career, liveGoals, extras, secret: { total: challenge.secretBadges?.length ?? 0, found }, cardsLeft: (challenge.eventCards?.length ?? 0) - Object.keys(extras.cards).length };
});
export const startChallenge = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input: unknown) => idSchema.extend({ careerId: z.string().uuid().optional() }).parse(input)).handler(async ({ data, context }) => {
  const { accessibleChallenge } = await import("./challenges/private.server");
  await accessibleChallenge(context.supabase, data.challengeId);
  const existing = await context.supabase.from("challenge_progress").select("career_id").eq("user_id", context.userId).eq("challenge_id", data.challengeId).maybeSingle();
  if (existing.error) throw new Error(existing.error.message);
  if (!existing.data) {
    const { error } = await context.supabase.from("challenge_progress").insert({ challenge_id: data.challengeId, user_id: context.userId, career_id: data.careerId ?? null });
    if (error) throw new Error(error.message);
    return { ok: true };
  }
  if (data.careerId && existing.data.career_id !== data.careerId) {
    if (existing.data.career_id) throw new Error("This challenge is already running on another career. Unlink it first.");
    const { error } = await context.supabase.from("challenge_progress").update({ career_id: data.careerId }).eq("user_id", context.userId).eq("challenge_id", data.challengeId);
    if (error) throw new Error(error.message);
  }
  return { ok: true };
});
export const getCareerChallenges = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).inputValidator((input: unknown) => z.object({ careerId: z.string().uuid() }).parse(input)).handler(async ({ data, context }) => {
  const { accessibleChallenges } = await import("./challenges/private.server");
  const definitions = await accessibleChallenges(context.supabase);
  const { data: rows, error } = await context.supabase.from("challenge_progress").select("challenge_id, completions, penalty_count").eq("user_id", context.userId).eq("career_id", data.careerId);
  if (error) throw new Error(error.message);
  return { runs: rows ?? [], challenges: definitions.map((challenge) => publicChallenge(challenge)) };
});
export const unlinkChallenge = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input: unknown) => idSchema.parse(input)).handler(async ({ data, context }) => {
  const { accessibleChallenge } = await import("./challenges/private.server");
  await accessibleChallenge(context.supabase, data.challengeId);
  const { error } = await context.supabase.from("challenge_progress").update({ career_id: null }).eq("user_id", context.userId).eq("challenge_id", data.challengeId);
  if (error) throw new Error(error.message);
  return { ok: true };
});
export const updateChallenge = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input: unknown) => idSchema.extend({ action: z.enum(["goal", "penalty", "reset"]), goalId: z.string().optional(), completed: z.boolean().optional(), delta: z.number().int().min(-1).max(1).optional() }).parse(input)).handler(async ({ data, context }) => {
  const { accessibleChallenge } = await import("./challenges/private.server");
  const challenge = await accessibleChallenge(context.supabase, data.challengeId);
  const ids = [...challenge.rules, ...challenge.seasonGoals.flatMap((season) => season.goals), ...(challenge.badges ?? []), ...(challenge.wildcard ? [challenge.wildcard] : [])];
  if (data.action === "goal" && !ids.some((goal) => goal.id === data.goalId)) throw new Error("Unknown goal.");
  const { error } = await context.supabase.rpc("change_challenge_progress", { p_challenge_id: data.challengeId, p_action: data.action, ...(data.goalId ? { p_goal_id: data.goalId } : {}), p_completed: data.completed ?? false, p_delta: data.delta ?? 1, p_source: "manual" });
  if (error) throw new Error(error.message);
  return { ok: true };
});
const extrasSchema = idSchema.extend({
  action: z.enum(["draw", "card_result", "spend", "story", "season"]),
  season: z.number().int().min(1).max(20).optional(), period: z.string().max(40).optional(), key: z.string().max(60).optional(),
  result: z.enum(["success", "failed", "skipped"]).nullable().optional(), optionId: z.string().max(60).optional(),
  storyId: z.string().max(60).optional(), done: z.number().int().min(0).max(20).optional(),
  bestMoment: z.string().max(500).optional(), trophies: z.array(z.string().max(60)).max(10).optional(),
  unbeaten: z.boolean().optional(), profit: z.boolean().optional(), cityWins: z.number().int().min(0).max(20).optional(),
});
/** Cards, tokens, stories and season summaries. The database validates each change against the definition and saves it in one step. */
export const changeChallengeExtras = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input: unknown) => extrasSchema.parse(input)).handler(async ({ data, context }) => {
  const { accessibleChallenge } = await import("./challenges/private.server");
  const challenge = await accessibleChallenge(context.supabase, data.challengeId);
  const before = await context.supabase.from("challenge_progress").select("extras").eq("user_id", context.userId).eq("challenge_id", data.challengeId).maybeSingle();
  if (before.error) throw new Error(before.error.message);
  const { challengeId, action, ...payload } = data;
  const { data: saved, error } = await context.supabase.rpc("change_challenge_extras", { p_challenge_id: challengeId, p_action: action, p_payload: payload as Json });
  if (error) throw new Error(error.message);
  const had = new Set(secretBadges(challenge, parseExtras(before.data?.extras)).map((badge) => badge.id));
  return { newBadges: secretBadges(challenge, parseExtras(saved)).filter((badge) => !had.has(badge.id)).map((badge) => badge.title) };
});
export const verifyChallengeGoal = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input: unknown) => idSchema.extend({ goalId: z.string(), paths: z.array(z.string()).min(1).max(3) }).parse(input)).handler(async ({ data, context }) => {
  const { accessibleChallenge } = await import("./challenges/private.server");
  const challenge = await accessibleChallenge(context.supabase, data.challengeId);
  const goal = [...challenge.rules, ...challenge.seasonGoals.flatMap((season) => season.goals)].find((item) => item.id === data.goalId);
  const metric = goal?.verify.metric ? challenge.metrics[goal.verify.metric] : undefined;
  if (!goal || goal.verify.method !== "auto" || !metric) throw new Error("This goal is not automatically verified.");
  const { data: blocked } = await context.supabase.from("challenge_verifications").select("details").eq("user_id", context.userId).eq("status", "denied").limit(1);
  if (blocked?.length) throw new Error(blocked[0]?.details ?? "AI access is blocked.");
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) throw new Error("AI is not configured.");
  const { data: verificationId, error: reserveError } = await context.supabase.rpc("reserve_challenge_verification", { p_challenge_id: data.challengeId, p_goal_id: data.goalId, p_paths: data.paths });
  if (reserveError || !verificationId) throw new Error(reserveError?.message ?? "Could not reserve verification.");
  // Privileged writes are limited to the evidence reserved above as this authenticated user.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  try {
    const images = await Promise.all(data.paths.map(async (path) => {
      const { data: blob, error } = await context.supabase.storage.from("challenge-screenshots").download(path);
      if (error || !blob) throw new Error(error?.message ?? "Could not read image.");
      if (!isValidScreenshot(blob.type, blob.size, 10 * 1024 * 1024)) throw new Error("Use PNG, JPG or WebP images under 10 MB.");
      const bytes = new Uint8Array(await blob.arrayBuffer()); let binary = "";
      for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
      return `data:${blob.type};base64,${btoa(binary)}`;
    }));
    const { extractChallengeMetric } = await import("./challenges/extract.server");
    const reading = await extractChallengeMetric(getRequest(), apiKey, challenge.club, challenge.game, metric.extract, images);
    const status = evaluate(reading, goal.verify);
    const { error } = await supabaseAdmin.from("challenge_verifications").update({ ai_response: reading as unknown as Json, extracted_value: reading.value, status, details: reading.details }).eq("id", verificationId).eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    const { error: updateError } = await context.supabase.rpc("change_challenge_progress", { p_challenge_id: data.challengeId, p_action: "goal", p_goal_id: data.goalId, p_completed: status === "approved", p_source: "auto" });
    if (updateError) throw new Error(updateError.message);
    if (challengePhotoRead(status)) {
      // Read with a clear result: the screenshots are no longer needed. A
      // failure here is not passed on; the daily clean-up tries again.
      try {
        const { CHALLENGE_PHOTOS, removePhotos } = await import("./photo-storage.server");
        await removePhotos(context.supabase, CHALLENGE_PHOTOS, data.paths);
        const { error: markError } = await supabaseAdmin.from("challenge_verifications").update({ photos_deleted_at: new Date().toISOString() }).eq("id", verificationId).eq("user_id", context.userId);
        if (markError) throw new Error(markError.message);
      } catch (cause) {
        console.error("[photos] challenge screenshots not deleted yet", verificationId, cause instanceof Error ? cause.message : cause);
      }
    }
    return { status, reading };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Screenshot verification failed.";
    const denied = typeof error === "object" && error !== null && "statusCode" in error && (error.statusCode === 403 || error.statusCode === 402);
    await supabaseAdmin.from("challenge_verifications").update({ status: denied ? "denied" : "error", details: message }).eq("id", verificationId).eq("user_id", context.userId);
    throw new Error(message);
  }
});