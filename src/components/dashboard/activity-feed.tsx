"use client";

import { AnimatePresence, motion } from "framer-motion";
import { BadgeEuro, CarFront, CircleCheck, FileText, Route } from "lucide-react";
import { useEffect, useState } from "react";
import type { ActivityItem } from "@/lib/data/types";
import { formatEuro } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const TONE: Record<ActivityItem["tone"], string> = {
  transport: "bg-transport/15 text-transport ring-transport/30",
  vo: "bg-vo/15 text-vo ring-vo/30",
  success: "bg-success/15 text-success ring-success/30",
  danger: "bg-danger/15 text-danger ring-danger/30",
  neutral: "bg-foreground/10 text-muted-foreground ring-foreground/15",
};

function iconFor(item: ActivityItem) {
  if (item.type === "invoice_paid") return BadgeEuro;
  if (item.type === "vehicle_status") return item.tone === "success" ? CircleCheck : CarFront;
  if (item.type === "mission_status") return Route;
  return FileText;
}

/** « il y a 5 min » — recalculé chaque minute. */
function useRelativeTime() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const first = setTimeout(() => setNow(Date.now()), 0);
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  return (iso: string) => {
    if (now === null) return "";
    const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
    if (min < 1) return "à l'instant";
    if (min < 60) return `il y a ${min} min`;
    const h = Math.round(min / 60);
    if (h < 24) return `il y a ${h} h`;
    const d = Math.round(h / 24);
    return `il y a ${d} j`;
  };
}

// Événements simulés en mode démo pour montrer le temps réel
const DEMO_EVENTS: Omit<ActivityItem, "id" | "created_at">[] = [
  { type: "mission_status", entity_type: "mission", entity_id: null, title: "Mission #108 en transit", amount: null, tone: "transport" },
  { type: "vehicle_status", entity_type: "vehicle", entity_id: null, title: "Peugeot 3008 réservée", amount: null, tone: "vo" },
  { type: "invoice_paid", entity_type: "invoice", entity_id: null, title: "Facture réglée par LocAuto Nord", amount: 1_284, tone: "success" },
  { type: "mission_status", entity_type: "mission", entity_id: null, title: "Mission #105 livrée", amount: 685, tone: "success" },
  { type: "vehicle_status", entity_type: "vehicle", entity_id: null, title: "Toyota Yaris vendue", amount: 2_140, tone: "success" },
];

/**
 * Fil d'activité en temps réel.
 * Supabase : abonnement Realtime aux insertions de activity_feed.
 * Mode démo : un événement simulé toutes les 25 secondes.
 */
export function ActivityFeed({ initial, demo }: { initial: ActivityItem[]; demo: boolean }) {
  const [items, setItems] = useState(initial);
  const rel = useRelativeTime();

  useEffect(() => {
    if (demo) {
      let i = 0;
      const t = setInterval(() => {
        const ev = DEMO_EVENTS[i++ % DEMO_EVENTS.length];
        setItems((prev) => [{ ...ev, id: `demo-${Date.now()}`, created_at: new Date().toISOString() }, ...prev].slice(0, 12));
      }, 25_000);
      return () => clearInterval(t);
    }
    const supabase = createClient();
    const channel = supabase
      .channel("activity_feed")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "activity_feed" }, (payload) => {
        const row = payload.new as ActivityItem;
        setItems((prev) => [{ ...row, amount: row.amount === null ? null : Number(row.amount) }, ...prev].slice(0, 12));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [demo]);

  if (!items.length) return <p className="py-10 text-center text-sm text-muted-foreground">Aucune activité récente.</p>;

  return (
    <ul className="relative space-y-1">
      <AnimatePresence initial={false}>
        {items.map((item) => {
          const Icon = iconFor(item);
          return (
            <motion.li
              key={item.id}
              layout
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
              className="flex items-start gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-foreground/[0.04]"
            >
              <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg ring-1", TONE[item.tone])}>
                <Icon className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm leading-snug">
                  {item.title}
                  {item.amount !== null && item.amount !== 0 && (
                    <span className={cn("ml-1.5 font-semibold tabular-nums", item.amount > 0 ? "text-success" : "text-danger")}>
                      {item.tone === "success" && item.type === "vehicle_status" ? (item.amount > 0 ? "+" : "") : ""}
                      {formatEuro(item.amount)}
                      {item.type === "vehicle_status" ? " de marge" : ""}
                    </span>
                  )}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground" suppressHydrationWarning>
                  {rel(item.created_at)}
                </p>
              </div>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}
