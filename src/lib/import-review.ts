type ReviewPlayer = {
  name: string;
  position?: string | null | undefined;
  overall?: number | null | undefined;
  age?: number | null | undefined;
  market_value?: number | null | undefined;
  wage?: number | null | undefined;
  contract_until?: string | null | undefined;
  uncertain_fields?: string[] | undefined;
};

/** POT is not on the Status/Finance screens and is never required for review. */
export function needsImportCheck(player: ReviewPlayer, needsChoice = false): boolean {
  return needsChoice || !player.name.trim() || !player.position || player.overall == null ||
    player.age == null || player.market_value == null || player.wage == null ||
    !player.contract_until?.trim() ||
    (player.uncertain_fields ?? []).some((field) => field !== "potential");
}

/** Keep original indexes for editing and preserve photo order within each group. */
export function reviewOrder(players: readonly ReviewPlayer[], choices: readonly boolean[] = []): number[] {
  return players.map((_, index) => index).sort((a, b) =>
    Number(needsImportCheck(players[b]!, choices[b])) - Number(needsImportCheck(players[a]!, choices[a])),
  );
}
