import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { displayPotential, formatMoney, formatWage } from "@/lib/football";
import type { MarketPlayer } from "@/lib/market.functions";

type Props = {
  players: MarketPlayer[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

type Column = {
  label: string;
  /** Raw number used to find the best player in the column. */
  raw: (player: MarketPlayer) => number | null;
  text: (player: MarketPlayer) => string;
  /** Whether the highest or the lowest number is the best one. */
  best: "high" | "low";
};

const number = (value: unknown): number | null =>
  value == null || !Number.isFinite(Number(value)) ? null : Number(value);

const COLUMNS: Column[] = [
  { label: "OVR", raw: (p) => number(p.overall), text: (p) => String(p.overall ?? "–"), best: "high" },
  {
    label: "POT",
    raw: (p) => number(displayPotential(p.overall, p.potential)),
    text: (p) => String(displayPotential(p.overall, p.potential) ?? "–"),
    best: "high",
  },
  { label: "Age", raw: (p) => number(p.age), text: (p) => String(p.age ?? "–"), best: "low" },
  { label: "Value", raw: (p) => number(p.value_eur), text: (p) => formatMoney(number(p.value_eur)), best: "low" },
  {
    label: "Wage",
    raw: (p) => number(p.wage_eur),
    text: (p) => formatWage(number(p.wage_eur)).replace(/\s*\/.*$/, ""),
    best: "low",
  },
];

const GRID =
  "grid grid-cols-5 gap-x-2 sm:grid-cols-[minmax(0,1.5fr)_repeat(5,minmax(0,1fr))] sm:items-center sm:gap-x-3";

/** Wishlist players side by side. Stacks the name above the numbers on a phone, so nothing scrolls sideways. */
export function WishlistCompare({ players, open, onOpenChange }: Props) {
  const best = COLUMNS.map((column) => {
    const values = players.map(column.raw).filter((value): value is number => value != null);
    if (values.length < 2) return null;
    const top = column.best === "high" ? Math.max(...values) : Math.min(...values);
    // Nothing stands out when every player has the same number.
    return values.every((value) => value === top) ? null : top;
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Compare wishlist</DialogTitle>
          <DialogDescription>
            The best number in each column is highlighted. Wage is per week.
          </DialogDescription>
        </DialogHeader>
        <div role="table" aria-label="Wishlist comparison" className="min-w-0">
          <div role="row" className={`${GRID} border-b border-ov-line pb-2 text-[13px] text-ov-muted`}>
            <span role="columnheader" className="hidden sm:block">Player</span>
            {COLUMNS.map((column) => (
              <span key={column.label} role="columnheader" className="text-right">
                {column.label}
              </span>
            ))}
          </div>
          {players.map((player) => (
            <div key={player.id} role="row" className={`${GRID} border-b border-ov-line py-3`}>
              <span role="rowheader" className="col-span-5 min-w-0 pb-1 sm:col-span-1 sm:pb-0">
                <span className="block truncate text-[15px] font-medium">{player.short_name}</span>
                <span className="block truncate text-[13px] text-ov-muted">
                  {player.positions.slice(0, 3).join(" · ") || "–"}
                </span>
              </span>
              {COLUMNS.map((column, index) => {
                const raw = column.raw(player);
                const isBest = raw != null && raw === best[index];
                return (
                  <span
                    key={column.label}
                    role="cell"
                    className={`min-w-0 truncate text-right text-[15px] tabular-nums ${
                      isBest ? "font-semibold text-ov-text" : "text-ov-muted"
                    }`}
                  >
                    {column.text(player)}
                    {isBest && <span className="sr-only"> (best)</span>}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
