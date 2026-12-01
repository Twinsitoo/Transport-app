"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import Link from "next/link";
import { useId, useOptimistic, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import type { MissionRow } from "@/lib/data/transport";
import { formatEuro } from "@/lib/format";
import { MISSION_STATUS, type MissionStatus } from "@/lib/status";
import { updateMissionStatus } from "@/lib/transport/actions";
import { cn } from "@/lib/utils";
import { MissionCard } from "./mission-card";

export const BOARD_COLUMNS: MissionStatus[] = [
  "devis",
  "confirmee",
  "planifiee",
  "enlevee",
  "en_transit",
  "livree",
  "facturee",
];

const DOT: Record<MissionStatus, string> = {
  devis: "bg-slate-400",
  confirmee: "bg-blue-400",
  planifiee: "bg-violet-400",
  enlevee: "bg-amber-400",
  en_transit: "bg-cyan-400",
  livree: "bg-emerald-400",
  facturee: "bg-pink-400",
  annulee: "bg-rose-400",
};

function DraggableCard({ m, lastDragEnd }: { m: MissionRow; lastDragEnd: React.RefObject<number> }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: m.id, data: { status: m.status } });
  return (
    <Link
      ref={setNodeRef}
      href={`/transport/missions/${m.id}`}
      {...attributes}
      {...listeners}
      onClick={(e) => {
        // Un lâcher de carte ne doit pas ouvrir la mission
        if (Date.now() - lastDragEnd.current < 300) e.preventDefault();
      }}
      aria-label={`Mission ${m.number}, ${m.pickup_city} vers ${m.delivery_city}. Glisser pour changer de statut.`}
      className={cn(
        "block touch-manipulation rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring",
        isDragging && "opacity-30",
      )}
    >
      <MissionCard m={m} />
    </Link>
  );
}

function Column({
  status,
  missions,
  lastDragEnd,
}: {
  status: MissionStatus;
  missions: MissionRow[];
  lastDragEnd: React.RefObject<number>;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const total = missions.reduce((s, m) => s + (m.price_ht ?? 0), 0);
  return (
    <section
      ref={setNodeRef}
      aria-label={MISSION_STATUS[status].label}
      className={cn(
        "flex w-[272px] shrink-0 flex-col rounded-2xl bg-foreground/[0.025] p-2 ring-1 ring-border/60 transition-colors",
        isOver && "bg-transport/[0.07] ring-transport/40",
      )}
    >
      <header className="flex items-center justify-between px-2 pt-1 pb-2.5">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <span className={cn("size-2 rounded-full", DOT[status])} />
          {MISSION_STATUS[status].label}
          <span className="rounded-full bg-foreground/[0.07] px-1.5 text-xs font-medium text-muted-foreground tabular-nums">
            {missions.length}
          </span>
        </h3>
        <span className="text-xs text-muted-foreground tabular-nums">{formatEuro(total)}</span>
      </header>
      <div className="flex min-h-24 flex-1 flex-col gap-2">
        {missions.map((m) => (
          <DraggableCard key={m.id} m={m} lastDragEnd={lastDragEnd} />
        ))}
        {!missions.length && (
          <p className="grid flex-1 place-items-center rounded-xl border border-dashed border-border py-6 text-xs text-muted-foreground">
            Déposer ici
          </p>
        )}
      </div>
    </section>
  );
}

/** Kanban des missions : glisser une carte vers une colonne change son statut. */
export function MissionBoard({ missions }: { missions: MissionRow[] }) {
  const [optimistic, applyMove] = useOptimistic(missions, (state, move: { id: string; status: MissionStatus }) =>
    state.map((m) => (m.id === move.id ? { ...m, status: move.status } : m)),
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const lastDragEnd = useRef(0);
  // Identifiant stable : évite un écart d’hydratation (compteur interne de dnd-kit)
  const dndId = useId();
  const [, startTransition] = useTransition();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  );

  function onDragEnd(e: DragEndEvent) {
    setActiveId(null);
    lastDragEnd.current = Date.now();
    const id = String(e.active.id);
    const to = e.over?.id as MissionStatus | undefined;
    const from = e.active.data.current?.status as MissionStatus | undefined;
    if (!to || to === from) return;
    const m = optimistic.find((x) => x.id === id);
    startTransition(async () => {
      applyMove({ id, status: to });
      const res = await updateMissionStatus(id, to);
      if (res.ok) toast.success(`Mission #${m?.number} → ${MISSION_STATUS[to].label}`);
      else toast.error("Déplacement refusé", { description: res.error });
    });
  }

  const active = activeId ? optimistic.find((m) => m.id === activeId) : null;

  return (
    <DndContext
      id={dndId}
      sensors={sensors}
      onDragStart={(e) => setActiveId(String(e.active.id))}
      onDragCancel={() => setActiveId(null)}
      onDragEnd={onDragEnd}
    >
      <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-3">
        {BOARD_COLUMNS.map((s) => (
          <Column key={s} status={s} missions={optimistic.filter((m) => m.status === s)} lastDragEnd={lastDragEnd} />
        ))}
      </div>
      <DragOverlay dropAnimation={{ duration: 180 }}>{active ? <MissionCard m={active} dragging /> : null}</DragOverlay>
    </DndContext>
  );
}
