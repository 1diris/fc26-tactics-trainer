import { normalizePosition } from "../football";
import { isOnLoan } from "../import-photos";
import { compare, type Verify } from "./catalogue";

export type LivePlayer = { name: string; position: string | null; overall: number | null; wage: number | null; stats: unknown; age?: number | null };
export type LiveGoal = { label: string; reached: boolean; value: number | null };
function wageText(value: number) { return `€${(value / 1_000_000).toFixed(1)}m`; }
/** Read only. A missing value never becomes zero or a completed goal. */
export function liveCareerGoal(verify: Verify, squad: LivePlayer[]): LiveGoal {
  let value: number | null = null;
  let name = "Squad";
  const target = typeof verify.value === "number" ? verify.value : 0;
  if (verify.metric === "best_rb_ovr") {
    name = "Best RB";
    const ratings = squad.filter(p => normalizePosition(p.position) === "RB" && !isOnLoan(p.stats)).map(p => p.overall).filter((v): v is number => v !== null);
    if (ratings.length) value = Math.max(...ratings);
  } else if (verify.metric === "player_ovr") {
    name = verify.playerName ?? "Player";
    const players = squad.filter(p => p.name.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase());
    if (players.length === 1) value = players[0]?.overall ?? null;
  } else if (verify.metric === "total_weekly_wages") {
    name = "Wages";
    // The full season squad, including loaned-out players. Unknown wages block suggestions.
    if (squad.length && squad.every(p => p.wage !== null)) value = squad.reduce((sum, p) => sum + (p.wage ?? 0), 0);
  } else if (verify.metric === "average_squad_age") {
    name = "Average age";
    // Players at the club this season; loaned-out players are left out. Unknown ages block suggestions.
    const ages = squad.filter(p => !isOnLoan(p.stats)).map(p => p.age ?? null);
    if (ages.length && ages.every((age): age is number => age !== null)) value = Math.round(ages.reduce((sum, age) => sum + age, 0) / ages.length * 10) / 10;
  }
  const label = verify.metric === "total_weekly_wages"
    ? `${name}: ${value === null ? "–" : wageText(value)} / ${wageText(target)}`
    : verify.metric === "average_squad_age" ? `${name}: ${value === null ? "–" : value.toFixed(1)} / ${target}`
    : `${name}: ${value ?? "–"} / ${target}`;
  return { label, value, reached: value !== null && compare(value, verify.operator, verify.value) };
}