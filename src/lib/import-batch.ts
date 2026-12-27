/** Pure rules for a round of uploaded squad photos; shared by the server, the import page and tests. */

export const STALE_MS = 10 * 60 * 1000;
/** How long a queued photo may wait before the open page reads it itself. */
export const CLIENT_READ_AFTER_MS = 45 * 1000;
export const STALE_MESSAGE = "Reading took longer than 10 minutes.";

export type ImportRowTimes = {
  status: string;
  started_at: string | null;
  created_at: string;
  updated_at?: string | null;
};

export const IMPORT_EXPIRED_MESSAGE = "This import has expired. Please upload the photos again.";

export type ImportExpiry = { status: string; reading_deleted_at?: string | null; photo_deleted_at?: string | null };

/** A photo that was never saved has expired once its reading or its file was deleted by the 7-day rule. */
export function photoExpired(row: ImportExpiry): boolean {
  if (row.status === "approved") return false;
  return Boolean(row.reading_deleted_at || row.photo_deleted_at);
}

/** An open import has expired as soon as one of its photos has. */
export function importExpired(rows: ImportExpiry[]): boolean {
  return rows.some(photoExpired);
}

export type PhotoState = "reading" | "read" | "failed";

/** A photo stuck in "processing" for more than 10 minutes counts as failed. */
export function isStaleImport(row: ImportRowTimes, now: number): boolean {
  if (row.status !== "processing") return false;
  const since = Date.parse(row.started_at ?? row.created_at);
  return Number.isFinite(since) && now - since > STALE_MS;
}

export function photoState(row: ImportRowTimes, now: number): PhotoState {
  if (row.status === "extracted" || row.status === "approved") return "read";
  if (row.status === "queued" || row.status === "pending") return "reading";
  if (row.status === "processing") return isStaleImport(row, now) ? "failed" : "reading";
  return "failed";
}

/** The queued photo the open page should read itself, oldest first, or null. */
export function nextClientRead<T extends ImportRowTimes & { id: string }>(
  rows: T[],
  now: number,
  direct: boolean,
): string | null {
  for (const row of rows) {
    if (row.status !== "queued") continue;
    const since = Date.parse(row.updated_at ?? row.created_at);
    if (direct || now - since > CLIENT_READ_AFTER_MS) return row.id;
  }
  return null;
}

export type PhotoCounts = { total: number; read: number; reading: number; failed: number };

export function countPhotos(states: PhotoState[]): PhotoCounts {
  return {
    total: states.length,
    read: states.filter((state) => state === "read").length,
    reading: states.filter((state) => state === "reading").length,
    failed: states.filter((state) => state === "failed").length,
  };
}

/** What Previous uploads shows for one photo. */
export function importStatusLabel(
  row: ImportRowTimes & ImportExpiry & { player_count: number | null; error_message: string | null },
  now: number,
): string {
  if (row.status === "approved") return `Saved · ${row.player_count ?? 0} players`;
  if (row.status === "discarded") return "Skipped";
  if (photoExpired(row)) return "Expired";
  const state = photoState(row, now);
  if (state === "reading") return "Reading…";
  if (state === "read") return `Read · ${row.player_count ?? 0} players`;
  if (row.status === "empty") return "Failed · no players found";
  return `Failed · ${row.status === "processing" ? STALE_MESSAGE : (row.error_message ?? "unknown error")}`;
}

/** Errors that stop the rest of the round instead of failing photo after photo. */
export function stopsQueue(message: string): boolean {
  return /^(Too many requests|AI credits are exhausted|AI is blocked|AI refused)/.test(message);
}
