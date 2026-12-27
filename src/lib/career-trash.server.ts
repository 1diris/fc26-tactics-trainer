import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { careerPurgeDue } from "./career-trash";
import { removePhotos } from "./photo-storage.server";

/**
 * Deletes stored squad photos and badge images whose career no longer exists,
 * so a permanently deleted career can never leave files behind. A recently
 * deleted career still exists and keeps its files. Returns how many were deleted.
 */
export async function removeOrphanPhotos(admin: SupabaseClient<Database>): Promise<number> {
  let removed = 0;
  for (let round = 0; round < 20; round += 1) {
    const { data, error } = await admin.rpc("orphan_career_photos", { p_limit: 500 });
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    if (rows.length === 0) break;
    const byBucket = new Map<string, string[]>();
    for (const row of rows) byBucket.set(row.bucket, [...(byBucket.get(row.bucket) ?? []), row.path]);
    for (const [bucket, paths] of byBucket) removed += await removePhotos(admin, bucket, paths);
  }
  return removed;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Permanently deletes careers that were deleted more than `days` ago, for the
 * daily clean-up. Their stored photos and badge images go first, through the
 * storage API; a career is only deleted once none of its files are left.
 * Returns how many careers were deleted.
 */
export async function purgeExpiredCareers(admin: SupabaseClient<Database>, days: number, now: number): Promise<number> {
  for (let round = 0; round < 20; round += 1) {
    const { data, error } = await admin.rpc("expired_career_photos", { p_days: days, p_limit: 500 });
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    if (rows.length === 0) break;
    if (round === 19) throw new Error("Too many photos for one run; the rest follow tomorrow.");
    const byBucket = new Map<string, string[]>();
    for (const row of rows) byBucket.set(row.bucket, [...(byBucket.get(row.bucket) ?? []), row.path]);
    for (const [bucket, paths] of byBucket) await removePhotos(admin, bucket, paths);
  }

  const cutoff = new Date(now - days * DAY_MS).toISOString();
  const { data: expired, error: listError } = await admin
    .from("careers")
    .select("id, deleted_at")
    .not("deleted_at", "is", null)
    .lt("deleted_at", cutoff)
    .order("id")
    .limit(500);
  if (listError) throw new Error(listError.message);
  const ids = (expired ?? []).filter((career) => career.deleted_at && careerPurgeDue(career.deleted_at, now)).map((career) => career.id);
  if (ids.length === 0) return 0;
  // The date filter is repeated so a career restored in the meantime is never deleted.
  const { data: removed, error } = await admin.from("careers").delete().in("id", ids).lt("deleted_at", cutoff).select("id");
  if (error) throw new Error(error.message);
  return (removed ?? []).length;
}
