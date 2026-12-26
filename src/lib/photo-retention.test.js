import { describe, expect, test } from "bun:test";
import { PHOTO_RETENTION_DAYS, challengePhotoRead, cleanPhotoSize, photoDeleteDue } from "./photo-retention";

const now = Date.parse("2026-12-26T12:00:00Z");
const daysAgo = (days) => new Date(now - days * 24 * 60 * 60 * 1000).toISOString();

describe("photo retention", () => {
  test("a photo from a saved import is deleted straight away", () => {
    expect(photoDeleteDue({ saved: true, uploadedAt: daysAgo(0) }, now)).toBe(true);
  });

  test("an unsaved, skipped or failed photo is kept for 7 days and then deleted", () => {
    expect(PHOTO_RETENTION_DAYS).toBe(7);
    expect(photoDeleteDue({ saved: false, uploadedAt: daysAgo(0) }, now)).toBe(false);
    expect(photoDeleteDue({ saved: false, uploadedAt: daysAgo(6.99) }, now)).toBe(false);
    expect(photoDeleteDue({ saved: false, uploadedAt: daysAgo(7) }, now)).toBe(true);
    expect(photoDeleteDue({ saved: false, uploadedAt: daysAgo(30) }, now)).toBe(true);
  });

  test("a photo with an unreadable date is not deleted early", () => {
    expect(photoDeleteDue({ saved: false, uploadedAt: "" }, now)).toBe(false);
  });

  test("a cleaned photo keeps its size unless an edge is over the limit", () => {
    expect(cleanPhotoSize(4032, 3024)).toEqual({ width: 4032, height: 3024 });
    expect(cleanPhotoSize(8064, 6048)).toEqual({ width: 4096, height: 3072 });
  });

  test("a challenge screenshot is deleted once read with a clear result, otherwise after 7 days", () => {
    expect(challengePhotoRead("approved")).toBe(true);
    expect(challengePhotoRead("not_met")).toBe(true);
    for (const status of ["pending", "error", "denied"]) {
      expect(challengePhotoRead(status)).toBe(false);
      expect(photoDeleteDue({ saved: challengePhotoRead(status), uploadedAt: daysAgo(6) }, now)).toBe(false);
      expect(photoDeleteDue({ saved: challengePhotoRead(status), uploadedAt: daysAgo(7) }, now)).toBe(true);
    }
  });
});
