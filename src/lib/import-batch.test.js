import { describe, expect, it } from "bun:test";
import {
  IMPORT_EXPIRED_MESSAGE,
  importExpired,
  photoExpired,
  countPhotos,
  importStatusLabel,
  isStaleImport,
  nextClientRead,
  photoState,
  stopsQueue,
} from "./import-batch";
import { contractSortValue } from "./import-photos";
import { displayPotential, formatMoney, formatWage } from "./football";
import { averageOf } from "./squad";
import { emptyPositions } from "./lineup";

const NOW = Date.parse("2026-12-26T10:00:00Z");
const ago = (minutes) => new Date(NOW - minutes * 60_000).toISOString();
const row = (status, startedMinutesAgo, extra = {}) => ({
  id: status + startedMinutesAgo,
  status,
  started_at: startedMinutesAgo == null ? null : ago(startedMinutesAgo),
  created_at: ago(30),
  updated_at: ago(startedMinutesAgo ?? 30),
  player_count: null,
  error_message: null,
  ...extra,
});

describe("background photo reading", () => {
  it("a photo processing for more than 10 minutes is Failed", () => {
    expect(isStaleImport(row("processing", 11), NOW)).toBe(true);
    expect(photoState(row("processing", 11), NOW)).toBe("failed");
    expect(importStatusLabel(row("processing", 11), NOW)).toBe("Failed · Reading took longer than 10 minutes.");
  });
  it("a photo processing for less than 10 minutes is still being read", () => {
    expect(isStaleImport(row("processing", 9), NOW)).toBe(false);
    expect(photoState(row("processing", 9), NOW)).toBe("reading");
  });
  it("an old photo with no start time counts from when it was uploaded", () => {
    expect(photoState(row("processing", null), NOW)).toBe("failed");
  });
  it("queued photos are waiting, not failed, however long the phone was locked", () => {
    expect(photoState(row("queued", 25), NOW)).toBe("reading");
  });
  it("counts read, reading and failed photos", () => {
    const states = [row("extracted", 1), row("queued", 1), row("processing", 12), row("failed", 1), row("empty", 1)].map(
      (r) => photoState(r, NOW),
    );
    expect(countPhotos(states)).toEqual({ total: 5, read: 1, reading: 1, failed: 3 });
  });
  it("the open page only takes over a photo the background reader left waiting", () => {
    const fresh = [row("queued", 0.5)];
    expect(nextClientRead(fresh, NOW, false)).toBeNull();
    expect(nextClientRead([row("processing", 1), row("queued", 1)], NOW, false)).toBe("queued1");
    expect(nextClientRead(fresh, NOW, true)).toBe("queued0.5");
  });
  it("out of credits or rate limited stops the rest of the round", () => {
    expect(stopsQueue("AI credits are exhausted: top up")).toBe(true);
    expect(stopsQueue("Too many requests to the AI right now. Try again in a moment.")).toBe(true);
    expect(stopsQueue("The photo is no longer stored. Choose it again.")).toBe(false);
  });
});

describe("contract sorting", () => {
  it('"9m" sorts before "1y 9m" and "2y 9m"', () => {
    const sorted = ["2y 9m", "9m", "1y 9m", "3y 9m"].sort(
      (a, b) => contractSortValue(a, 2026) - contractSortValue(b, 2026),
    );
    expect(sorted).toEqual(["9m", "1y 9m", "2y 9m", "3y 9m"]);
  });
  it("a plain year lines up with the game's wording", () => {
    expect(contractSortValue("2027", 2026)).toBe(contractSortValue("9m", 2026));
    expect(contractSortValue("2028", 2026)).toBe(contractSortValue("1y 9m", 2026));
    expect(contractSortValue(null, 2026)).toBeNull();
  });
});

describe("amounts", () => {
  it("shows billions as bn", () => {
    expect(formatMoney(1_070_000_000)).toBe("€1.07bn");
    expect(formatMoney(2_500_000_000)).toBe("€2.5bn");
    expect(formatMoney(999_700_000)).toBe("€1bn");
  });
  it("keeps millions and thousands as before", () => {
    expect(formatMoney(68_000_000)).toBe("€68m");
    expect(formatMoney(4_100_000)).toBe("€4.1m");
    expect(formatMoney(900_000)).toBe("€900k");
    expect(formatMoney(-370_000_000)).toBe("-€370m");
  });
  it("shows weekly wages in millions when needed", () => {
    expect(formatWage(2_400_000)).toBe("€2.4m/wk");
    expect(formatWage(351_800)).toBe("€352k/wk");
    expect(formatWage(9_200)).toBe("€9k/wk");
  });
});

describe("unknown potential", () => {
  it('is unknown ("–"), not the OVR', () => {
    expect(displayPotential(82, null)).toBeNull();
    expect(displayPotential(82, undefined)).toBeNull();
    expect(displayPotential(82, 80)).toBe(82);
    expect(displayPotential(70, 85)).toBe(85);
  });
  it("is left out of Avg. POT", () => {
    const pots = [displayPotential(80, 90), displayPotential(70, null), displayPotential(60, 80)];
    expect(averageOf(pots)).toBe(85);
  });
});

describe("empty positions on Tactics", () => {
  it("lists every position without a player", () => {
    const slots = [
      { id: "gk", position: "GK" },
      { id: "lb", position: "LB" },
      { id: "st", position: "ST" },
    ];
    expect(emptyPositions(slots, { gk: "p1", lb: null })).toEqual(["LB", "ST"]);
    expect(emptyPositions(slots, { gk: "p1", lb: "p2", st: "p3" })).toEqual([]);
  });
});

describe("expired imports", () => {
  const label = importStatusLabel;
  const at = "2026-12-20T10:00:00Z";
  const row = (extra) => ({ status: "extracted", started_at: null, created_at: at, player_count: 12, error_message: null, ...extra });

  it("an unsaved import expires once a reading or a photo was deleted by the 7-day rule", () => {
    expect(importExpired([row({}), row({ status: "failed" })])).toBe(false);
    expect(importExpired([row({}), row({ reading_deleted_at: at })])).toBe(true);
    expect(importExpired([row({ status: "failed", photo_deleted_at: at })])).toBe(true);
  });

  it("a saved import never expires, although its photo is deleted on save", () => {
    expect(photoExpired(row({ status: "approved", photo_deleted_at: at }))).toBe(false);
    expect(importExpired([row({ status: "approved", photo_deleted_at: at })])).toBe(false);
  });

  it("the message and the label for an expired photo", () => {
    expect(IMPORT_EXPIRED_MESSAGE).toBe("This import has expired. Please upload the photos again.");
    expect(label(row({ reading_deleted_at: at }), Date.parse(at))).toBe("Expired");
    expect(label(row({ status: "approved", photo_deleted_at: at }), Date.parse(at))).toBe("Saved · 12 players");
  });
});
