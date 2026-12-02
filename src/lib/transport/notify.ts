import "server-only";
import { triggerAutomation } from "@/lib/automations/trigger";
import type { MissionDetail } from "@/lib/data/transport";
import type { MissionStatus } from "@/lib/status";

/**
 * Automatisations liées à un changement de statut de mission
 * (suivi client, feuille de route, facturation à la livraison).
 * Partagé entre l'espace exploitant et l'espace chauffeur.
 */
export async function notifyMissionStatus(
  mission: MissionDetail,
  to: MissionStatus,
  companyId: string,
  extra: Record<string, unknown> = {},
) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "";
  const payload = {
    mission_id: mission.id,
    number: mission.number,
    from: mission.status,
    to,
    pickup: mission.pickup_address,
    delivery: mission.delivery_address,
    planned_pickup_at: mission.planned_pickup_at,
    planned_delivery_at: mission.planned_delivery_at,
    client: mission.client,
    driver: mission.driver,
    tracking_url: `${appUrl}/suivi/${mission.tracking_token}`,
    ...extra,
  };
  const opts = { companyId, entity: { type: "mission", id: mission.id } };
  await triggerAutomation("mission_status_changed", payload, opts);
  if (to === "confirmee") await triggerAutomation("mission_confirmed", payload, opts);
  if (to === "livree") await triggerAutomation("mission_delivered", payload, opts);
}
