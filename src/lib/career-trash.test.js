import { describe, expect, test } from "bun:test";
import { CAREER_RESTORE_DAYS, careerPurgeDue, deleteSummaryText, restoreDaysLeft, restoreDeadlineText } from "./career-trash";

const now = Date.parse("2026-12-27T12:00:00Z");
const daysAgo = (days) => new Date(now - days * 24 * 60 * 60 * 1000).toISOString();

describe("recently deleted careers", () => {
  test("a deleted career is kept for 7 days and then permanently deleted", () => {
    expect(CAREER_RESTORE_DAYS).toBe(7);
    expect(careerPurgeDue(daysAgo(0), now)).toBe(false);
    expect(careerPurgeDue(daysAgo(6.99), now)).toBe(false);
    expect(careerPurgeDue(daysAgo(7), now)).toBe(true);
    expect(careerPurgeDue(daysAgo(30), now)).toBe(true);
  });

  test("a career with an unreadable deletion date is never purged", () => {
    expect(careerPurgeDue("", now)).toBe(false);
  });

  test("the days left count down from 7 to 0", () => {
    expect(restoreDaysLeft(daysAgo(0), now)).toBe(7);
    expect(restoreDaysLeft(daysAgo(0.5), now)).toBe(7);
    expect(restoreDaysLeft(daysAgo(-0.01), now)).toBe(7);
    expect(restoreDaysLeft(daysAgo(6.5), now)).toBe(1);
    expect(restoreDaysLeft(daysAgo(8), now)).toBe(0);
    expect(restoreDeadlineText(daysAgo(0), now)).toBe("Permanently deleted in 7 days");
    expect(restoreDeadlineText(daysAgo(6.5), now)).toBe("Permanently deleted in 1 day");
  });

  test("the confirmation counts players and photos", () => {
    expect(deleteSummaryText({ players: 32, photos: 3 })).toBe("32 players · 3 photos");
    expect(deleteSummaryText({ players: 1, photos: 1 })).toBe("1 player · 1 photo");
    expect(deleteSummaryText({ players: 0, photos: 0 })).toBe("0 players · 0 photos");
  });
});
