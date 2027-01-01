import { useState } from "react";
import type { Fit } from "@/lib/formations";

export type PitchNode = {
  id: string;
  position: string;
  /** Percentages: x from left, y from own goal line (0) to opponent goal (100). */
  x: number;
  y: number;
  playerId: string | null;
  playerName: string | null;
  playerFullName?: string | null;
  faceUrl?: string | null;
  overall: number | null;
  roleLabel: string;
  mastery: "base" | "+" | "++";
  fit: Fit | null;
  /** Ring colour: top rated (green), weak spot (orange) or normal (grey). */
  tone?: "top" | "weak" | "normal";
  /** Depth view: up to two backups for this slot, rated for its position. */
  backups?: { id: string; name: string; rating: number | null }[];
  /** Depth view: adjusted vertical position and label width, in %. */
  depthY?: number;
  depthWidth?: number;
};

export type DropPayload = {
  playerId: string;
  sourceSlotId: string | null;
};

const toneRing = {
  top: "border-ov-text",
  weak: "border-ov-warn",
  normal: "border-ov-line",
} as const;

const LINE = "pointer-events-none absolute border-ov-line";

export function PitchView({
  nodes,
  selectedId,
  onSelect,
  onDropOnSlot,
  depth = false,
  depthHeight,
}: {
  nodes: PitchNode[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onDropOnSlot: (targetSlotId: string, payload: DropPayload) => void;
  /** Show the backups under every slot, on a taller pitch. */
  depth?: boolean;
  depthHeight?: number;
}) {
  const [dragOverSlot, setDragOverSlot] = useState<string | null>(null);

  function handleDrop(targetSlotId: string, event: React.DragEvent) {
    event.preventDefault();
    setDragOverSlot(null);
    try {
      const raw = event.dataTransfer.getData("application/json");
      if (!raw) return;
      const payload = JSON.parse(raw) as DropPayload;
      if (!payload.playerId) return;
      onDropOnSlot(targetSlotId, payload);
    } catch {
      // Ignore malformed drag payloads.
    }
  }

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl bg-ov-card ${depth ? "" : "aspect-[3/4]"}`}
      style={depth ? { height: depthHeight ?? 760 } : undefined}
    >
      <div className={`${LINE} inset-3 rounded-sm border`} />
      <div className={`${LINE} inset-x-3 top-1/2 border-t`} />
      <div className={`${LINE} left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border`} />
      <div className={`${LINE} inset-x-[22%] top-3 h-[15%] border-x border-b`} />
      <div className={`${LINE} inset-x-[36%] top-3 h-[6%] border-x border-b`} />
      <div className={`${LINE} inset-x-[22%] bottom-3 h-[15%] border-x border-t`} />
      <div className={`${LINE} inset-x-[36%] bottom-3 h-[6%] border-x border-t`} />

      <div className="absolute inset-x-[6%] bottom-[7%] top-[5%]">
      {nodes.map((node) => {
        const active = node.id === selectedId;
        const dragOver = node.id === dragOverSlot;
        const occupied = Boolean(node.playerName && node.playerId);
        const ring = occupied ? toneRing[node.tone ?? "normal"] : "border-dashed border-ov-line";
        return (
          <button
            key={node.id}
            type="button"
            onClick={() => onSelect(node.id)}
            draggable={occupied}
            onDragStart={(event) => {
              if (!occupied) return;
              event.dataTransfer.setData(
                "application/json",
                JSON.stringify({ playerId: node.playerId, sourceSlotId: node.id }),
              );
              event.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(event) => event.preventDefault()}
            onDragEnter={() => setDragOverSlot(node.id)}
            onDragLeave={() => setDragOverSlot((prev) => (prev === node.id ? null : prev))}
            onDrop={(event) => handleDrop(node.id, event)}
            title={node.playerFullName ? `${node.playerFullName} · ${node.position} · ${node.roleLabel}` : node.position}
            style={
              depth
                ? { left: `${node.x}%`, bottom: `${node.depthY ?? node.y}%`, width: `${node.depthWidth ?? 24}%` }
                : { left: `${node.x}%`, bottom: `${node.y}%` }
            }
            className={`absolute flex -translate-x-1/2 translate-y-1/2 flex-col items-center gap-1 focus:outline-none ${
              occupied ? "cursor-grab active:cursor-grabbing" : ""
            }`}
          >
            <span
              className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 bg-ov-bg text-sm font-medium text-ov-text transition ${ring} ${
                active ? "ring-2 ring-ov-text ring-offset-2 ring-offset-ov-card" : ""
              } ${dragOver ? "ring-2 ring-ov-accent" : ""}`}
            >
              {occupied ? (node.overall ?? "–") : <span className="text-[10px] text-ov-muted">{node.position}</span>}
              {node.mastery !== "base" && (
                <span className="absolute -right-1.5 -top-1.5 rounded-full border border-ov-control bg-ov-bg px-1 text-[9px] font-bold text-ov-muted">
                  {node.mastery}
                </span>
              )}
            </span>
            <span className={`${depth ? "max-w-full" : "max-w-[90px]"} truncate text-xs leading-tight ${occupied ? "text-ov-text" : "text-ov-muted"}`}>
              {node.playerName ?? "Empty"}
            </span>
            {depth && (
              <span className="-mt-0.5 flex w-full flex-col items-center text-[12px] leading-4" data-testid="slot-backups">
                {(node.backups ?? []).map((backup) => (
                  <span key={backup.id} className="flex max-w-full justify-center gap-1 text-ov-muted">
                    <span className="min-w-0 truncate">{backup.name}</span>
                    <span className="shrink-0 tabular-nums">{backup.rating ?? "–"}</span>
                  </span>
                ))}
                {(node.backups ?? []).length === 0 && <span className="whitespace-nowrap text-ov-warn">No backup</span>}
              </span>
            )}
          </button>
        );
      })}
      </div>
    </div>
  );
}
