import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type Client = SupabaseClient<Database>;

export const CAREER_PHOTOS = "career-screenshots";
export const CHALLENGE_PHOTOS = "challenge-screenshots";
export const CLUB_BADGES = "club-badges";
const CHUNK = 100;

/** Deletes stored photos and returns how many were asked for. Throws when storage refuses. */
export async function removePhotos(client: Client, bucket: string, paths: string[]): Promise<number> {
  for (let offset = 0; offset < paths.length; offset += CHUNK) {
    const { error } = await client.storage.from(bucket).remove(paths.slice(offset, offset + CHUNK));
    if (error) throw new Error("Stored photos could not be deleted. Try again.");
  }
  return paths.length;
}

/**
 * Deletes every stored photo of the signed-in user, or only those of one
 * career. Runs as the user, so it can never reach another user's photos.
 */
export async function removeOwnPhotos(client: Client, careerId?: string): Promise<number> {
  let removed = 0;
  for (let round = 0; round < 50; round += 1) {
    const { data, error } = await client.rpc("own_photo_paths", careerId ? { p_career_id: careerId } : {});
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    if (rows.length === 0) return removed;
    const byBucket = new Map<string, string[]>();
    for (const row of rows) byBucket.set(row.bucket, [...(byBucket.get(row.bucket) ?? []), row.path]);
    for (const [bucket, paths] of byBucket) removed += await removePhotos(client, bucket, paths);
  }
  throw new Error("Stored photos could not be deleted. Try again.");
}

/**
 * Deletes the original photos of a saved import; the player data read from
 * them stays. A failure is not passed on: the daily clean-up tries again.
 */
export async function deleteSavedPhotos(client: Client, careerId: string, batchId: string): Promise<number> {
  try {
    const { data, error } = await client
      .from("screenshot_imports")
      .select("storage_path")
      .eq("career_id", careerId)
      .eq("batch_id", batchId)
      .eq("status", "approved")
      .is("photo_deleted_at", null)
      .limit(200);
    if (error) throw new Error(error.message);
    const paths = (data ?? []).map((row) => row.storage_path);
    if (paths.length === 0) return 0;
    await removePhotos(client, CAREER_PHOTOS, paths);
    await markPhotosDeleted(client, paths);
    return paths.length;
  } catch (error) {
    console.error("[photos] saved originals not deleted yet", batchId, error instanceof Error ? error.message : error);
    return 0;
  }
}

export async function markPhotosDeleted(client: Client, paths: string[]): Promise<void> {
  for (let offset = 0; offset < paths.length; offset += CHUNK) {
    const { error } = await client
      .from("screenshot_imports")
      .update({ photo_deleted_at: new Date().toISOString() })
      .in("storage_path", paths.slice(offset, offset + CHUNK))
      .is("photo_deleted_at", null);
    if (error) throw new Error(error.message);
  }
}

/** Records that challenge screenshots were deleted; the reading and result stay. */
export async function markChallengePhotosDeleted(client: Client, paths: string[]): Promise<void> {
  for (let offset = 0; offset < paths.length; offset += CHUNK) {
    const { error } = await client
      .from("challenge_verifications")
      .update({ photos_deleted_at: new Date().toISOString() })
      .overlaps("storage_paths", paths.slice(offset, offset + CHUNK))
      .is("photos_deleted_at", null);
    if (error) throw new Error(error.message);
  }
}

/** True when the badge image is in the signed-in user's private storage. */
export async function badgeImageExists(client: Client, path: string): Promise<boolean> {
  const cut = path.lastIndexOf("/");
  const { data, error } = await client.storage.from(CLUB_BADGES).list(path.slice(0, cut), { search: path.slice(cut + 1) });
  if (error) return false;
  return (data ?? []).some((file) => file.name === path.slice(cut + 1));
}

/**
 * Deletes a career's badge images except the one in use, as the user. Called
 * when an image is removed or replaced; a failure is logged, and the image
 * still goes when the career or the account is deleted.
 */
export async function removeUnusedBadgeImages(client: Client, userId: string, careerId: string, keep: string | null): Promise<number> {
  try {
    const folder = `${userId}/${careerId}`;
    const { data, error } = await client.storage.from(CLUB_BADGES).list(folder, { limit: 200 });
    if (error) throw new Error(error.message);
    const paths = (data ?? []).map((file) => `${folder}/${file.name}`).filter((path) => path !== keep);
    if (paths.length === 0) return 0;
    return await removePhotos(client, CLUB_BADGES, paths);
  } catch (error) {
    console.error("[badges] unused images not deleted yet", careerId, error instanceof Error ? error.message : error);
    return 0;
  }
}
