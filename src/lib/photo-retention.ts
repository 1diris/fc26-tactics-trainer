/** Rules for how long uploaded photos are kept. Shared by the server and the tests. */

/** Photos from unsaved, skipped or failed imports are deleted after this many days. */
export const PHOTO_RETENTION_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * A photo from a saved import is deleted straight away; any other photo is
 * deleted once it is 7 days old.
 */
export function photoDeleteDue(photo: { saved: boolean; uploadedAt: string }, now: number): boolean {
  if (photo.saved) return true;
  const uploaded = Date.parse(photo.uploadedAt);
  if (Number.isNaN(uploaded)) return false;
  return now - uploaded >= PHOTO_RETENTION_DAYS * DAY_MS;
}

/**
 * A challenge screenshot counts as finished once it was read with a clear
 * result; it is then deleted like the photos of a saved import. The reading
 * and the result stay in the verification history.
 */
export function challengePhotoRead(status: string): boolean {
  return status === "approved" || status === "not_met";
}

/** Longest edge of a photo after it is redrawn without its metadata. */
export const CLEAN_PHOTO_MAX_EDGE = 4096;

/** The size a photo is redrawn at: unchanged unless an edge is longer than the limit. */
export function cleanPhotoSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, CLEAN_PHOTO_MAX_EDGE / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
