import { expect, test } from "bun:test";
import { backupCandidates, coverAt, coverLabel, coveringPlayers, ratingAt, slotBackups } from "./position-cover";
import { depthLayout, DEPTH_BOX_HEIGHT, DEPTH_MIN_HEIGHT } from "./depth-layout";
import { FORMATIONS } from "./formations";

let n = 0;
function player(name, position, overall, fc, extra = {}) {
  n += 1;
  return { player: { id: `p${n}`, name }, position, current: overall === null ? null : { overall }, fc: fc ?? null, ...extra };
}
const fc = (positions, ratings) => ({ positions, position_ratings: ratings });
const names = (list) => list.map((entry) => entry.row.player.name);

test("career position is rated at the current OVR", () => {
  const row = player("A", "RB", 82, fc(["RB", "CB"], { RB: 78, CB: 76 }));
  expect(coverAt(row, "RB")).toEqual({ kind: "natural", rating: 82, drop: 0 });
  expect(coverLabel(row, "RB")).toBe("RB · Natural");
});

test("an alternative position loses the FC 26 drop", () => {
  const row = player("A", "RB", 82, fc(["RB", "CB"], { RB: 78, CB: 76 }));
  expect(coverAt(row, "CB")).toEqual({ kind: "alternative", rating: 80, drop: 2 });
  expect(coverLabel(row, "CB")).toBe("RB · 82 OVR, −2 at CB");
});

test("zero drop keeps the current OVR", () => {
  const row = player("A", "RB", 80, fc(["RB", "LB"], { RB: 77, LB: 77 }));
  expect(coverAt(row, "LB")).toEqual({ kind: "alternative", rating: 80, drop: 0 });
  expect(coverLabel(row, "LB")).toBe("RB · Alternative");
});

test("a better alternative rating gives no bonus", () => {
  const row = player("A", "RB", 80, fc(["RB", "CB"], { RB: 76, CB: 79 }));
  expect(coverAt(row, "CB")?.rating).toBe(80);
  expect(coverAt(row, "CB")?.drop).toBe(0);
});

test("a grown player keeps his growth: 83 with RB 78 and CB 76 is 81 at CB", () => {
  const row = player("A", "RB", 83, fc(["RB", "CB"], { RB: 78, CB: 76 }));
  expect(ratingAt(row, "CB")).toBe(81);
});

test("FC 26 position codes are normalised", () => {
  const row = player("A", "RB", 80, fc([" rb ", "rcb"], { RB: 78, CB: 77 }));
  expect(coverAt(row, "CB")?.rating).toBe(79);
});

test("no FC link: only the career position is covered", () => {
  const row = player("A", "RB", 80, null);
  expect(coverAt(row, "RB")?.rating).toBe(80);
  expect(coverAt(row, "CB")).toBeNull();
  expect(ratingAt(row, "CB")).toBe(80);
  expect(coverLabel(row, "CB")).toBe("RB · Out of position");
});

test("missing ratings: only the career position is covered, never a guessed drop", () => {
  expect(coverAt(player("A", "RB", 80, fc(["RB", "CB"], null)), "CB")).toBeNull();
  expect(coverAt(player("A", "RB", 80, fc(["RB", "CB"])), "CB")).toBeNull();
  expect(coverAt(player("A", "RB", 80, fc(["RB", "CB"], { RB: 78 })), "CB")).toBeNull();
  expect(coverAt(player("A", "RB", 80, fc(["RB", "CB"], { CB: 78 })), "CB")).toBeNull();
  expect(coverAt(player("A", "RB", 80, fc(["RB", "CB"], { RB: "78", CB: 76 })), "CB")).toBeNull();
  expect(coverAt(player("A", "RB", 80, fc(["RB", "CB"], null)), "RB")?.rating).toBe(80);
});

test("a position not listed on the link is not covered", () => {
  expect(coverAt(player("A", "RB", 80, fc(["RB"], { RB: 78, CB: 78 })), "CB")).toBeNull();
});

test("no current OVR shows no rating and sorts last", () => {
  const list = coveringPlayers([player("No rating", "CB", null), player("Low", "CB", 60)], "CB");
  expect(names(list)).toEqual(["Low", "No rating"]);
  expect(list[1].cover.rating).toBeNull();
});

test("backups leave out the lineup and loaned players", () => {
  const starter = player("Starter", "CB", 85);
  const loaned = player("Loaned", "CB", 84, null, { onLoan: true });
  const bench = player("Bench", "CB", 70);
  const list = backupCandidates([starter, loaned, bench], { lcb: starter.player.id }, "CB");
  expect(names(list)).toEqual(["Bench"]);
});

test("tie order: rating, then the natural player, then name", () => {
  const rows = [
    player("Zed", "CB", 80),
    player("Alt", "RB", 80, fc(["RB", "CB"], { RB: 78, CB: 78 })),
    player("Abe", "CB", 80),
    player("Top", "RB", 84, fc(["RB", "CB"], { RB: 78, CB: 76 })),
  ];
  expect(names(backupCandidates(rows, {}, "CB"))).toEqual(["Top", "Abe", "Zed", "Alt"]);
});

test("twin CB slots share the list in turn and never repeat a name", () => {
  const rows = ["A", "B", "C", "D", "E"].map((name, index) => player(name, "CB", 80 - index));
  const slots = [{ id: "lcb", position: "CB" }, { id: "rcb", position: "CB" }, { id: "rb", position: "RB" }];
  const result = slotBackups(slots, {}, rows);
  expect(names(result.lcb.shown)).toEqual(["A", "C"]);
  expect(names(result.rcb.shown)).toEqual(["B", "D"]);
  expect(result.lcb.total).toBe(5);
  expect(result.rcb.total).toBe(5);
});

test("the same player may back up different positions", () => {
  const both = player("Both", "RB", 80, fc(["RB", "CB"], { RB: 78, CB: 77 }));
  const result = slotBackups([{ id: "cb", position: "CB" }, { id: "rb", position: "RB" }], {}, [both]);
  expect(result.cb.shown[0].cover.rating).toBe(79);
  expect(result.rb.shown[0].cover.rating).toBe(80);
});

test("no backup", () => {
  const starter = player("Starter", "LB", 80);
  const result = slotBackups([{ id: "lb", position: "LB" }], { lb: starter.player.id }, [starter, player("X", "ST", 70)]);
  expect(result.lb).toEqual({ shown: [], total: 0 });
});

test("Depth spacing: no two slots overlap in any formation at a 360px phone", () => {
  const innerWidth = 328 * 0.88;
  for (const formation of FORMATIONS) {
    const layout = depthLayout(formation.slots);
    expect(layout.height).toBeGreaterThanOrEqual(DEPTH_MIN_HEIGHT);
    const innerHeight = layout.height * 0.88;
    const boxes = formation.slots.map((slot) => {
      const spot = layout.slots[slot.id];
      return { x: (slot.x / 100) * innerWidth, y: (spot.y / 100) * innerHeight, w: (spot.width / 100) * innerWidth };
    });
    for (let i = 0; i < boxes.length; i += 1) {
      expect(boxes[i].w).toBeGreaterThanOrEqual(50);
      for (let j = i + 1; j < boxes.length; j += 1) {
        const apartX = Math.abs(boxes[i].x - boxes[j].x) >= (boxes[i].w + boxes[j].w) / 2;
        const apartY = Math.abs(boxes[i].y - boxes[j].y) >= DEPTH_BOX_HEIGHT - 0.5;
        expect(apartX || apartY).toBe(true);
      }
    }
  }
});
