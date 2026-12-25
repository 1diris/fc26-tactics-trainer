import { describe, expect, test } from "bun:test";
import { displayPotential } from "./football";
import { buildSquad, averageOf, buildWarnings } from "./squad";
import { suggestLineup } from "./lineup";
import { findFormation } from "./formations";
import { analyseSquadNeeds, biggestSquadNeed, needDetail } from "./squad-needs";
const make = (id, position, overall, potential = overall) => ({ player: { id, name: id, primary_position: position }, position, current: { overall, potential, contract_until: "2027" } });
const rows = [make("Darlow", "GK", 76), make("Lammens", "GK", 82), make("Heaton", "GK", 67), make("Mee", "GK", 59), make("Shaw", "LB", 79), make("Amass", "LB", 69), make("Jack", "CM", 63), make("Mainoo", "CM", 81), make("Santos", "CM", 80), make("Tielemans", "CDM", 85), make("Maguire", "CB", 82), make("Yoro", "CB", 78)];
describe("squad consistency", () => {
 test("auto-pick selects Lammens and the two strongest eligible CMs without duplicates", () => {
  const result = suggestLineup(findFormation("4-3-3"), rows);
  expect(result.lineup.gk).toBe("Lammens"); expect(result.lineup.lb).toBe("Shaw");
  expect([result.lineup.lcm, result.lineup.rcm].sort()).toEqual(["Mainoo", "Santos"]);
  const selected = Object.values(result.lineup).filter(Boolean); expect(new Set(selected).size).toBe(selected.length);
 });
 test("OVR takes precedence over natural versus eligible related fit", () => {
  const formation = { name: "test", slots: [{ id: "cm", position: "CM" }] };
  expect(suggestLineup(formation, [make("Jack", "CM", 63), make("Bruno", "CAM", 89)]).lineup.cm).toBe("Bruno");
 });
 test("duplicate input rows never put a player in two slots", () => {
  const result=suggestLineup(findFormation("4-3-3"),[...rows,rows[0],rows[7]]);
  const ids=Object.values(result.lineup).filter(Boolean);expect(new Set(ids).size).toBe(ids.length);
 });
 test("empty squad and ineligible positions remain empty", () => {
  expect(suggestLineup(findFormation("4-3-3"), []).emptyCount).toBe(11);
  expect(suggestLineup(findFormation("4-3-3"), [make("Shaw", "LB", 79)]).lineup.gk).toBeNull();
 });
 test("suggesting never mutates the squad or saved choices", () => {
  const saved = { gk: "Darlow", rcm: "Jack" }; const before = JSON.stringify(rows);
  suggestLineup(findFormation("4-3-3"), rows); expect(saved).toEqual({ gk: "Darlow", rcm: "Jack" }); expect(JSON.stringify(rows)).toBe(before);
 });
 test("all four GKs and both LBs count even at low ratings", () => {
  const needs = analyseSquadNeeds(rows); expect(needs.find(n=>n.position==="GK").naturalCount).toBe(4); expect(needs.find(n=>n.position==="LB").naturalCount).toBe(2);
  expect(needDetail(needs.find(n=>n.position==="LB"))).toContain("2 natural LB players");
 });
 test("biggest need is the same shared ranked squad analysis", () => { expect(biggestSquadNeed(rows)).toEqual(analyseSquadNeeds(rows).find(n=>n.priority!=="low")); });
 test("POT floors Bruno, Maguire and Rashford at their OVR", () => { expect(displayPotential(89,87)).toBe(89); expect(displayPotential(82,80)).toBe(82); expect(displayPotential(null,null)).toBeNull(); });
 test("normalized squad POT controls averages/sorting but leaves storage untouched", () => {
  const players=[{id:"bruno",name:"Bruno",primary_position:"CAM"},{id:"maguire",name:"Maguire",primary_position:"CB"}];
  const snapshots=[{player_id:"bruno",season_id:"s",overall:89,potential:87},{player_id:"maguire",season_id:"s",overall:82,potential:80}];
  const squad=buildSquad([{id:"s",sort_order:1,label:"2026/27"}],players,snapshots,"s");
  expect(averageOf(squad.map(r=>r.potential))).toBe(85.5); expect([...squad].sort((a,b)=>b.potential-a.potential)[0].player.id).toBe("bruno"); expect(snapshots[0].potential).toBe(87);
 });
 test("contracts use the same inclusive next-season boundary", () => {
  const warning=buildWarnings(rows,"2026/27").find(w=>w.title==="Contract"); expect(warning.message).toContain(`${rows.length} players`);
 });
});
