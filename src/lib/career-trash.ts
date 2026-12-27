/** Rules for "Recently deleted" careers. Shared by the app, the daily clean-up and the tests. */

/** A deleted career can be restored for this many days; after that it is deleted for good. */
export const CAREER_RESTORE_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/** True once a deleted career has passed its 7 days and must be permanently deleted. */
export function careerPurgeDue(deletedAt: string, now: number): boolean {
  const deleted = Date.parse(deletedAt);
  if (Number.isNaN(deleted)) return false;
  return now - deleted >= CAREER_RESTORE_DAYS * DAY_MS;
}

/** Whole days left before a deleted career is permanently deleted, never below 0. */
export function restoreDaysLeft(deletedAt: string, now: number): number {
  const deleted = Date.parse(deletedAt);
  if (Number.isNaN(deleted)) return CAREER_RESTORE_DAYS;
  // Clamped, because the device clock can be behind the time of deletion.
  return Math.min(CAREER_RESTORE_DAYS, Math.max(0, Math.ceil((deleted + CAREER_RESTORE_DAYS * DAY_MS - now) / DAY_MS)));
}

/** The grey line under a deleted career. */
export function restoreDeadlineText(deletedAt: string, now: number): string {
  const days = restoreDaysLeft(deletedAt, now);
  if (days <= 0) return "Permanently deleted at the next daily clean-up";
  return `Permanently deleted in ${days} ${days === 1 ? "day" : "days"}`;
}

/** What the delete confirmation says the career contains. */
export function deleteSummaryText(summary: { players: number; photos: number }): string {
  const players = `${summary.players} ${summary.players === 1 ? "player" : "players"}`;
  const photos = `${summary.photos} ${summary.photos === 1 ? "photo" : "photos"}`;
  return `${players} · ${photos}`;
}
