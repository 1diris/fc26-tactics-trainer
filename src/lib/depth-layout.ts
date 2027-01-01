/** Pitch height in Depth, in px, before any extra room a formation needs. */
export const DEPTH_MIN_HEIGHT = 760;
/** Share of the pitch height the slots are laid out in (matches PitchView's insets). */
const INNER_SHARE = 0.88;
/** Room one slot needs in Depth: circle, name and two backup lines. */
export const DEPTH_BOX_HEIGHT = 100;
/** Slots closer than this horizontally (in % of the width) are stacked, never side by side. */
export const DEPTH_MIN_GAP_X = 18;
const MAX_WIDTH = 30;
const BOTTOM = 6;
const TOP = 90;

export type DepthLayout = {
  /** Pitch height in px. */
  height: number;
  /** Per slot: vertical position and label width, both in %. */
  slots: Record<string, { y: number; width: number }>;
};

/**
 * Spacing for the Depth view only: formation coordinates stay as they are,
 * slots that would overlap are moved up, and the pitch grows when needed.
 */
export function depthLayout(slots: readonly { id: string; x: number; y: number }[]): DepthLayout {
  const boxHeight = (DEPTH_BOX_HEIGHT / (DEPTH_MIN_HEIGHT * INNER_SHARE)) * 100;
  const placed: { id: string; x: number; y: number }[] = [];
  for (const slot of [...slots].sort((a, b) => a.y - b.y || a.x - b.x)) {
    let y = slot.y;
    for (const other of placed) {
      if (Math.abs(other.x - slot.x) < DEPTH_MIN_GAP_X) y = Math.max(y, other.y + boxHeight);
    }
    placed.push({ id: slot.id, x: slot.x, y });
  }
  const highest = Math.max(TOP, ...placed.map((slot) => slot.y));
  const stretch = (highest - BOTTOM) / (TOP - BOTTOM);
  const result: DepthLayout = { height: Math.round(DEPTH_MIN_HEIGHT * stretch), slots: {} };
  for (const slot of placed) {
    let width = MAX_WIDTH;
    for (const other of placed) {
      if (other.id === slot.id || Math.abs(other.y - slot.y) >= boxHeight - 0.001) continue;
      width = Math.min(width, Math.abs(other.x - slot.x) - 1);
    }
    result.slots[slot.id] = { y: BOTTOM + (slot.y - BOTTOM) / stretch, width };
  }
  return result;
}
